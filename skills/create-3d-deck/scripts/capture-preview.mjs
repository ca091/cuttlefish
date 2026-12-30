import { inspect } from './inspect.mjs'
await inspect({ project: process.argv[2] || '.', capture: true })
