import { build } from 'vite'
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

// Reject common runtime references that Vite cannot bundle.
const sources = [
  'index.html',
  ...readdirSync('src', { recursive: true })
    .filter((file) => /\.(ts|js|css|html|tsx|jsx)$/.test(file))
    .map((file) => join('src', file)),
]
for (const file of sources) {
  const code = readFileSync(file, 'utf8')
  const bad = code.match(
    /(?:\b(?:src|href)\s*=|\b(?:fetch|loadAsync|glb|texture|url)\(\s*|@import\s+)\s*["'`]?((?:https?:)?\/\/[^"'\s)`]+|\/(?!\/)[^"'\s)`]+)/i,
  )
  if (bad) throw Error(file + ' has a non-portable URL ' + bad[1] + '. Use a local asset import.')
}
const result = await build({ mode: 'single', build: { write: false } })
const output = [result].flat().flatMap((r) => r.output)
const html = output.find((item) => item.fileName === 'index.html')
const extra = output.filter((item) => item !== html)
if (!html || extra.length) throw Error('Unbundled files: ' + extra.map((i) => i.fileName).join(', '))
const source = String(html.source)
const markup = source.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, (tag) =>
  tag.slice(0, tag.indexOf('>') + 1),
)
const ref =
  markup.match(/\b(?:src|href)=["'](?!data:|#)([^"']+)/i) ||
  markup.match(/url\(\s*["']?(?!["']?data:)([^)"']+)/i)
if (ref) throw Error('Unbundled URL in index.html: ' + ref[1])
mkdirSync('export', { recursive: true })
writeFileSync('export/index.html', source)
console.log('Saved export/index.html')
