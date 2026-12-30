import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const script = fileURLToPath(new URL('../scripts/optimize-images.mjs', import.meta.url))

async function fixture(t) {
    const cwd = mkdtempSync(join(tmpdir(), 'optimizer-'))
    t.after(() => rmSync(cwd, { recursive: true, force: true }))
    const file = name => join(cwd, name)
    const image = sharp({ create: { width: 32, height: 32, channels: 3, background: 'red' } })
    const original = await image.png({ compressionLevel: 0 }).toBuffer()
    writeFileSync(file('hero.png'), original)

    function run(...args) {
        const result = spawnSync(process.execPath, [script, 'hero.png', '--allow-larger', ...args], {
            cwd, encoding: 'utf8',
        })
        if (result.error) throw result.error
        return result
    }
    function reject(...args) {
        const result = run(...args)
        assert.equal(result.status, 1, result.stdout)
        assert.deepEqual(readFileSync(file('hero.png')), original)
    }
    return { file, image, original, run, reject }
}

test('a report cannot truncate the input during a dry run', async t => {
    const { reject } = await fixture(t)
    reject('--report=hero.png')
})

test('apply cannot replace an explicit file in the workspace root', async t => {
    const { reject } = await fixture(t)
    reject('--apply', '--output-dir=.')
})

test('duplicate conversion targets fail before the first write', async t => {
    const { file, image, reject } = await fixture(t)
    await image.jpeg().toFile(file('hero.jpg'))
    reject('hero.jpg', '--format=webp')
    reject('hero.jpg', '--format=webp', '--apply')
    assert.equal(existsSync(file('.optimized-images/hero.webp')), false)
})

test('reports cannot collide with planned outputs or backups', async t => {
    const { file, reject } = await fixture(t)
    reject('--apply', '--report=.optimized-images/hero.png')
    reject('--replace', '--report=.sharp-originals/hero.png')
    assert.equal(existsSync(file('.optimized-images/hero.png')), false)
    assert.equal(existsSync(file('.sharp-originals/hero.png')), false)
})

test('file and directory conflicts fail before creating any output', async t => {
    const { file, reject } = await fixture(t)
    reject('--apply', '--report=.optimized-images')
    reject('--apply', '--report=.optimized-images/hero.png/log.json')
    assert.equal(existsSync(file('.optimized-images')), false)
})

test('a symlink cannot redirect a report, output or backup', async t => {
    const { file, reject } = await fixture(t)
    symlinkSync(file('hero.png'), file('report.json'))
    symlinkSync(file('.'), file('alias'), 'dir')
    reject('--report=report.json')
    reject('--apply', '--output-dir=alias', '--format=webp')
    reject('--replace', '--backup-dir=alias/copies')
    assert.equal(existsSync(file('hero.webp')), false)
    assert.equal(existsSync(file('copies')), false)
})

test('normal dry run, apply and backed-up replacement work without clobbering previous files', async t => {
    const { file, original, run, reject } = await fixture(t)
    const report = run('--report=logs/report.json')
    assert.equal(report.status, 0, report.stderr)
    assert.equal(JSON.parse(readFileSync(file('logs/report.json'))).results[0].status, 'projected')
    assert.equal(existsSync(file('.optimized-images')), false)
    reject('--report=logs/report.json')

    const applied = run('--apply', '--format=webp')
    assert.equal(applied.status, 0, applied.stderr)
    assert.equal((await sharp(file('.optimized-images/hero.webp')).metadata()).format, 'webp')
    reject('--apply', '--format=webp')

    const replaced = run('--replace', '--max-width=16')
    assert.equal(replaced.status, 0, replaced.stderr)
    assert.equal((await sharp(file('hero.png')).metadata()).width, 16)
    assert.deepEqual(readFileSync(file('.sharp-originals/hero.png')), original)
})
