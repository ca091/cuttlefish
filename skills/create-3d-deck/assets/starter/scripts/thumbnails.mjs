import { createRequire } from 'node:module'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { launchBrowser, prepareFrame, watchErrors } from './frame.mjs'

// Resolve against the consuming app, including when invoked from the demo workspace.
const fromApp = createRequire(resolve('package.json'))
const { createServer } = await import(pathToFileURL(fromApp.resolve('vite')).href)
const { values } = parseArgs({ options: { decks: { type: 'string' } } })
const decks = values.decks ? JSON.parse(readFileSync(values.decks, 'utf8')) : ['']
const { chromium } = fromApp(values.decks ? '@playwright/test' : 'playwright')
const server = await createServer({ server: { host: '127.0.0.1', open: false, hmr: false } })
let browser
try {
  await server.listen()
  browser = await launchBrowser(chromium)
  for (const deck of decks) {
    const page = await browser.newPage({ viewport: { width: 1152, height: 648 }, deviceScaleFactor: 0.5 })
    const errors = watchErrors(page)
    await page.goto(server.resolvedUrls.local[0] + (deck ? deck + '/' : ''))
    await page.waitForFunction(() => window.presentation?.ready)
    const starts = await page.evaluate(() =>
      window.presentation.steps.filter((step) => step.beat === step.slide.beats[0]).map((step) => step.index),
    )
    const frames = []
    for (const index of starts) {
      await prepareFrame(page, index)
      frames.push(await page.screenshot({ type: 'jpeg', quality: 88, animations: 'disabled' }))
    }
    await page.close()
    if (errors.length) throw Error(errors.join('\n'))
    const dir = join(deck || 'src', 'thumbnails')
    mkdirSync(dir, { recursive: true })
    frames.forEach((frame, index) => writeFileSync(join(dir, index + '.jpg'), frame))
    console.log('Saved', frames.length, 'chapter previews in', dir)
  }
} finally {
  await browser?.close()
  await server.close()
}
