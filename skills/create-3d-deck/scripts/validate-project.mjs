import { execFileSync } from 'node:child_process'
import { inspect } from './inspect.mjs'
const project = process.argv.slice(2).find((arg) => !arg.startsWith('--')) || '.'
const offline = process.argv.includes('--offline')
if (!offline) execFileSync('pnpm', ['build'], { cwd: project, stdio: 'inherit' })
await inspect({ project, offline, audio: process.argv.includes('--audio') })
