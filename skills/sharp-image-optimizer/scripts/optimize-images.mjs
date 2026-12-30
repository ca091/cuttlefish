#!/usr/bin/env node

import { constants as fsConstants } from 'node:fs'
import { copyFile, link, lstat, mkdir, readdir, realpath, rename, stat, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'

const SUPPORTED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif'])
const SKIPPED_DIRECTORIES = new Set([
    '.git',
    '.nuxt',
    'dist',
    'node_modules',
])
const OUTPUT_FORMATS = new Set(['keep', 'jpeg', 'png', 'webp', 'avif'])

function printHelp() {
    console.log(`Usage:
  node optimize-images.mjs <path...> [options]

Modes (default: dry-run):
  --apply                 Create new files under --output-dir, preserving sources
  --replace               Replace same-format sources after backing them up

Options:
  --format=<format>       keep, jpeg, png, webp, avif (default: keep)
  --quality=<1-100>       Encoder quality; format-specific defaults otherwise
  --max-width=<pixels>    Resize down to this maximum width
  --max-height=<pixels>   Resize down to this maximum height
  --output-dir=<path>     Separate output directory (default: .optimized-images)
  --backup-dir=<path>     Backup directory for --replace (default: .sharp-originals)
  --report=<path>         Create a new JSON report, including in dry-run mode
  --palette               Enable quantized palette output for PNG
  --allow-larger          Keep output even when it is not smaller
  --help                  Show this help

Examples:
  node optimize-images.mjs public/images/hero.jpg --format=webp --quality=78
  node optimize-images.mjs public/images --format=webp --apply
  node optimize-images.mjs public/images --format=keep --replace
`)
}

function parsePositiveInteger(value, name, { max } = {}) {
    const parsed = Number(value)
    if (!Number.isInteger(parsed) || parsed <= 0 || (max && parsed > max)) {
        throw new Error(`${name} must be a positive integer${max ? ` <= ${max}` : ''}`)
    }
    return parsed
}

function parseArgs(argv) {
    const options = {
        mode: 'dry-run',
        format: 'keep',
        quality: undefined,
        maxWidth: undefined,
        maxHeight: undefined,
        outputDir: '.optimized-images',
        backupDir: '.sharp-originals',
        report: undefined,
        palette: false,
        allowLarger: false,
        inputs: [],
    }

    for (const arg of argv) {
        if (arg === '--help') {
            printHelp()
            process.exit(0)
        }
        if (arg === '--apply') {
            if (options.mode !== 'dry-run') throw new Error('Choose only one write mode')
            options.mode = 'apply'
            continue
        }
        if (arg === '--replace') {
            if (options.mode !== 'dry-run') throw new Error('Choose only one write mode')
            options.mode = 'replace'
            continue
        }
        if (arg === '--palette') {
            options.palette = true
            continue
        }
        if (arg === '--allow-larger') {
            options.allowLarger = true
            continue
        }
        if (arg.startsWith('--format=')) {
            options.format = arg.slice('--format='.length).toLowerCase()
            continue
        }
        if (arg.startsWith('--quality=')) {
            options.quality = parsePositiveInteger(arg.slice('--quality='.length), 'quality', { max: 100 })
            continue
        }
        if (arg.startsWith('--max-width=')) {
            options.maxWidth = parsePositiveInteger(arg.slice('--max-width='.length), 'max-width')
            continue
        }
        if (arg.startsWith('--max-height=')) {
            options.maxHeight = parsePositiveInteger(arg.slice('--max-height='.length), 'max-height')
            continue
        }
        if (arg.startsWith('--output-dir=')) {
            options.outputDir = arg.slice('--output-dir='.length)
            continue
        }
        if (arg.startsWith('--backup-dir=')) {
            options.backupDir = arg.slice('--backup-dir='.length)
            continue
        }
        if (arg.startsWith('--report=')) {
            options.report = arg.slice('--report='.length)
            continue
        }
        if (arg.startsWith('--')) throw new Error(`Unknown option: ${arg}`)
        options.inputs.push(arg)
    }

    if (!OUTPUT_FORMATS.has(options.format)) {
        throw new Error(`Unsupported output format: ${options.format}`)
    }
    if (options.inputs.length === 0) {
        throw new Error('At least one explicit input path is required')
    }
    if (options.mode === 'replace' && options.format !== 'keep') {
        throw new Error('--replace only supports --format=keep; generate converted formats separately')
    }
    if (options.palette && !['keep', 'png'].includes(options.format)) {
        throw new Error('--palette is only valid for PNG output')
    }

    return options
}

function isInside(parent, candidate) {
    const relative = path.relative(parent, candidate)
    return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative))
}

async function resolveWorkspacePath(input, workspaceRoot) {
    const resolved = await realpath(path.resolve(workspaceRoot, input))
    if (!isInside(workspaceRoot, resolved)) {
        throw new Error(`Input must stay inside the current workspace: ${input}`)
    }
    return resolved
}

async function collectFiles(inputPaths, workspaceRoot, excludedRoots) {
    const files = new Set()

    async function walk(candidate) {
        if (excludedRoots.some(root => isInside(root, candidate))) return
        const candidateStat = await lstat(candidate)
        if (candidateStat.isSymbolicLink()) return
        if (candidateStat.isFile()) {
            if (SUPPORTED_EXTENSIONS.has(path.extname(candidate).toLowerCase())) files.add(candidate)
            return
        }
        if (!candidateStat.isDirectory()) return

        const baseName = path.basename(candidate)
        if (SKIPPED_DIRECTORIES.has(baseName)) return

        const entries = await readdir(candidate, { withFileTypes: true })
        for (const entry of entries) {
            if (entry.isSymbolicLink()) continue
            await walk(path.join(candidate, entry.name))
        }
    }

    for (const inputPath of inputPaths) {
        const resolved = await resolveWorkspacePath(inputPath, workspaceRoot)
        if (excludedRoots.some(root => isInside(root, resolved))) {
            throw new Error(`Input is inside an output or backup directory: ${inputPath}`)
        }
        await walk(resolved)
    }
    return [...files].sort()
}

// Check existing parents before mkdir so a directory symlink cannot redirect writes.
async function checkNewFile(root, target) {
    let current = root
    for (const part of path.relative(root, target).split(path.sep)) {
        current = path.join(current, part)
        let entry
        try {
            entry = await lstat(current)
        } catch (error) {
            if (error.code === 'ENOENT') return
            throw error
        }
        if (entry.isSymbolicLink()) throw new Error(`Refusing to write through a symbolic link: ${current}`)
        if (current === target) throw new Error(`Refusing to overwrite an existing file: ${target}`)
        if (!entry.isDirectory()) throw new Error(`Expected a directory: ${current}`)
    }
}

function outputExtension(format, inputExtension) {
    if (format === 'keep') return inputExtension
    return format === 'jpeg' ? '.jpg' : `.${format}`
}

async function planWrites(options, workspaceRoot) {
    const outputRoot = path.resolve(workspaceRoot, options.outputDir)
    const backupRoot = path.resolve(workspaceRoot, options.backupDir)
    const excludedRoots = [outputRoot, backupRoot]
    if (excludedRoots.some(root => root === workspaceRoot || !isInside(workspaceRoot, root))) {
        throw new Error('Output and backup directories must be subdirectories of the workspace')
    }

    const files = await collectFiles(options.inputs, workspaceRoot, excludedRoots)
    const targets = new Map()
    function reserve(target, source) {
        const key = target.normalize('NFC').toLowerCase()
        if (targets.has(key)) {
            throw new Error(`Conflicting destinations for ${targets.get(key)} and ${source}: ${target}`)
        }
        targets.set(key, source)
    }

    const jobs = []
    for (const file of files) {
        const relativePath = path.relative(workspaceRoot, file)
        const inputExtension = path.extname(file).toLowerCase()
        const extension = outputExtension(options.format, inputExtension)
        const outputPath = options.mode === 'replace'
            ? file
            : path.join(outputRoot, relativePath.slice(0, -inputExtension.length) + extension)
        const backupPath = path.join(backupRoot, relativePath)
        const target = options.mode === 'replace' ? backupPath : outputPath
        reserve(target, relativePath)
        if (options.mode !== 'dry-run') await checkNewFile(workspaceRoot, target)
        jobs.push({ file, relativePath, inputExtension, outputPath, backupPath })
    }

    let reportPath
    if (options.report) {
        reportPath = path.resolve(workspaceRoot, options.report)
        let root = workspaceRoot
        if (!isInside(root, reportPath)) {
            if (!isInside('/tmp', reportPath)) throw new Error('Report path must stay inside the workspace or /tmp')
            // On macOS /tmp is itself a symlink. Compare its real path with planned outputs.
            root = await realpath('/tmp')
            reportPath = path.join(root, path.relative('/tmp', reportPath))
        }
        reserve(reportPath, '--report')
        await checkNewFile(root, reportPath)
    }

    // No planned file can also be the parent directory of another destination.
    for (const target of targets.keys()) {
        for (let dir = path.dirname(target); dir !== path.dirname(dir); dir = path.dirname(dir)) {
            if (targets.has(dir)) throw new Error(`Conflicting file and directory destinations: ${dir}`)
        }
    }
    return { jobs, reportPath }
}

function encoderFor(pipeline, format, inputExtension, options) {
    const resolvedFormat = format === 'keep'
        ? inputExtension.replace('.', '').replace('jpg', 'jpeg')
        : format
    const quality = options.quality

    if (resolvedFormat === 'jpeg') {
        return pipeline.jpeg({ quality: quality ?? 80, mozjpeg: true, progressive: true })
    }
    if (resolvedFormat === 'png') {
        return pipeline.png({
            compressionLevel: 9,
            adaptiveFiltering: true,
            ...(options.palette ? { palette: true, quality: quality ?? 90 } : {}),
        })
    }
    if (resolvedFormat === 'webp') {
        return pipeline.webp({ quality: quality ?? 78, effort: 5 })
    }
    if (resolvedFormat === 'avif') {
        return pipeline.avif({ quality: quality ?? 50, effort: 5 })
    }
    throw new Error(`No encoder configured for ${resolvedFormat}`)
}

function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return '-'
    const units = ['B', 'KB', 'MB', 'GB']
    let value = bytes
    let unit = 0
    while (value >= 1024 && unit < units.length - 1) {
        value /= 1024
        unit++
    }
    return `${value.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`
}

function markdownCell(value) {
    return String(value).replaceAll('|', '\\|').replaceAll('\n', ' ')
}

async function writeAtomically(target, buffer, replace) {
    await mkdir(path.dirname(target), { recursive: true })
    const tempPath = `${target}.sharp-tmp-${process.pid}`
    await writeFile(tempPath, buffer, { flag: 'wx' })
    if (replace) {
        await rename(tempPath, target)
        return
    }
    // Publish the complete file without replacing a target created after preflight.
    try {
        await link(tempPath, target)
    } finally {
        await unlink(tempPath)
    }
}

async function main() {
    const options = parseArgs(process.argv.slice(2))
    const workspaceRoot = await realpath(process.cwd())
    const { jobs, reportPath } = await planWrites(options, workspaceRoot)

    let sharp
    try {
        sharp = (await import('sharp')).default
    }
    catch {
        throw new Error('The sharp package is required. After approval, install it with: pnpm add -D sharp')
    }

    const results = []

    for (const { file, relativePath, inputExtension, outputPath, backupPath } of jobs) {
        const originalSize = (await stat(file)).size

        try {
            const source = sharp(file, { failOn: 'warning', limitInputPixels: 268402689 })
            const metadata = await source.metadata()
            if ((metadata.pages ?? 1) > 1) {
                results.push({ file: relativePath, status: 'skipped-animation', originalSize })
                continue
            }

            // Calling rotate without an angle applies the EXIF orientation and
            // remains compatible with Sharp versions that predate autoOrient().
            let pipeline = source.clone().rotate()
            if (options.maxWidth || options.maxHeight) {
                pipeline = pipeline.resize({
                    width: options.maxWidth,
                    height: options.maxHeight,
                    fit: 'inside',
                    withoutEnlargement: true,
                })
            }
            const { data, info } = await encoderFor(pipeline, options.format, inputExtension, options)
                .toBuffer({ resolveWithObject: true })
            const savedBytes = originalSize - data.length
            const larger = savedBytes <= 0

            if (larger && !options.allowLarger) {
                results.push({
                    file: relativePath,
                    status: 'skipped-larger',
                    originalSize,
                    newSize: data.length,
                    width: info.width,
                    height: info.height,
                })
                continue
            }

            if (options.mode === 'apply') {
                await writeAtomically(outputPath, data, false)
            }
            else if (options.mode === 'replace') {
                await mkdir(path.dirname(backupPath), { recursive: true })
                await copyFile(file, backupPath, fsConstants.COPYFILE_EXCL)
                await writeAtomically(file, data, true)
            }

            results.push({
                file: relativePath,
                status: options.mode === 'dry-run' ? 'projected' : 'optimized',
                originalSize,
                newSize: data.length,
                savedBytes,
                savedPercent: originalSize ? savedBytes / originalSize * 100 : 0,
                width: info.width,
                height: info.height,
                output: options.mode === 'dry-run' ? undefined : path.relative(workspaceRoot, outputPath),
            })
        }
        catch (error) {
            results.push({
                file: relativePath,
                status: 'failed',
                originalSize,
                error: error instanceof Error ? error.message : String(error),
            })
        }
    }

    const successful = results.filter(result => ['projected', 'optimized'].includes(result.status))
    const measured = results.filter(result => result.status !== 'failed')
    const originalTotal = measured.reduce((sum, result) => sum + result.originalSize, 0)
    const newTotal = measured.reduce((sum, result) => (
        sum + (['projected', 'optimized'].includes(result.status) ? result.newSize : result.originalSize)
    ), 0)
    const savedTotal = originalTotal - newTotal

    console.log('| File | Status | Before | After | Saved | Dimensions | Notes |')
    console.log('|---|---:|---:|---:|---:|---:|---|')
    for (const result of results) {
        const saved = typeof result.savedPercent === 'number' ? `${result.savedPercent.toFixed(1)}%` : '-'
        const dimensions = result.width && result.height ? `${result.width}×${result.height}` : '-'
        const notes = result.error || result.output || ''
        console.log(`| ${markdownCell(result.file)} | ${result.status} | ${formatBytes(result.originalSize)} | ${formatBytes(result.newSize)} | ${saved} | ${dimensions} | ${markdownCell(notes)} |`)
    }
    console.log('')
    console.log(`Mode: ${options.mode}`)
    console.log(`Files: ${results.length}; optimized/projected: ${successful.length}; failed: ${results.filter(result => result.status === 'failed').length}`)
    console.log(`Size: ${formatBytes(originalTotal)} -> ${formatBytes(newTotal)} (${savedTotal > 0 && originalTotal ? (savedTotal / originalTotal * 100).toFixed(1) : '0.0'}% saved)`)

    if (reportPath) {
        await mkdir(path.dirname(reportPath), { recursive: true })
        const report = { options, results, summary: { originalTotal, newTotal, savedTotal } }
        await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' })
    }

    if (results.some(result => result.status === 'failed')) process.exitCode = 1
}

main().catch(error => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
})
