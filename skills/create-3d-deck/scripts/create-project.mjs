import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { resolve, join, basename, dirname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const { values, positionals } = parseArgs({
  options: { name: { type: 'string' }, 'print-path': { type: 'boolean' } },
  allowPositionals: true,
})
if (positionals.length > 1 || (positionals.length && values.name !== undefined) || positionals[0] === '') {
  throw Error('Usage: node create-project.mjs [--name <topic> | <directory>] [--print-path]')
}

function slug(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'presentation'
}

// Claim the directory atomically so parallel creations never share a project.
function reserveDirectory(base) {
  mkdirSync(dirname(base), { recursive: true })
  for (let i = 1; ; i++) {
    const path = i === 1 ? base : base + '-' + i
    try {
      mkdirSync(path)
      return path
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
    }
  }
}

const [directory] = positionals
const base = directory
  ? resolve(directory.replace(/^~(?=\/|$)/, () => homedir()))
  : join(homedir(), 'decks', slug(values.name ?? 'presentation'))
const template = fileURLToPath(new URL('../assets/starter', import.meta.url))
if (!existsSync(join(template, 'pnpm-lock.yaml')))
  throw Error(
    'Run pnpm pack:presentation-3d in the repository and use dist/create-3d-deck/scripts/create-project.mjs',
  )
if (base === template || base.startsWith(template + sep)) throw Error('Choose a destination outside the starter.')
if (base === dirname(base)) throw Error('Choose a project directory below the filesystem root.')
const dest = reserveDirectory(base)
cpSync(template, dest, { recursive: true, errorOnExist: true, force: false })
const file = join(dest, 'package.json')
const pkg = JSON.parse(readFileSync(file, 'utf8'))
pkg.name = slug(basename(dest))
writeFileSync(file, JSON.stringify(pkg, null, 2) + '\n')
if (values['print-path']) console.log(dest)
else console.log('Created', dest, '\nRun pnpm install --ignore-workspace --frozen-lockfile and pnpm dev in this directory.')
