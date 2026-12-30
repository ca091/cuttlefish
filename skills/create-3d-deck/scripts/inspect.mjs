import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { launchBrowser, prepareFrame, watchErrors } from '../assets/starter/scripts/frame.mjs'

export async function withPreview(
  { project, offline = false, viewport = { width: 1440, height: 900 }, recordVideo },
  check,
) {
  const root = resolve(project)
  const fromApp = createRequire(join(root, 'package.json'))
  const { chromium } = fromApp('playwright')
  const { preview } = await import(pathToFileURL(fromApp.resolve('vite')).href)
  const browser = await launchBrowser(chromium)
  let server
  try {
    const page = await browser.newPage({ viewport, offline, recordVideo })
    page.setDefaultTimeout(15000)
    const issues = watchErrors(page)
    let url
    if (offline) {
      url = pathToFileURL(join(root, 'export/index.html')).href
      page.on('request', (r) => {
        if (r.url() !== url && !/^(data|blob):/.test(r.url())) issues.push('External asset: ' + r.url())
      })
    } else {
      server = await preview({ root, preview: { host: '127.0.0.1', port: 4173, open: false } })
      url = server.resolvedUrls.local[0]
    }
    await page.goto(url)
    await page.waitForFunction(() => window.presentation?.ready, null, { timeout: 15000 })
    await check(page, root)
    await page.close()
    if (issues.length) throw Error(issues.join('\n'))
  } finally {
    // A delayed Chrome shutdown must not keep the preview server listening.
    const cleanup = Promise.all([server?.close(), browser.close()])
    let timer
    try {
      await Promise.race([
        cleanup,
        new Promise((_, reject) => {
          timer = setTimeout(
            () =>
              reject(Error('Preview shutdown timed out. Try Playwright Chromium or set PW_EXECUTABLE_PATH.')),
            15000,
          )
        }),
      ])
    } finally {
      clearTimeout(timer)
    }
  }
}

export async function inspect({ project, offline = false, capture = false, audio = false }) {
  await withPreview({ project, offline }, async (page, root) => {
    const count = await page.evaluate(() => window.presentation.steps.length)
    if (audio) await inspectAudio(page, count)
    if (capture) mkdirSync(join(root, 'preview'), { recursive: true })
    for (let i = 0; i < count; i++) {
      await prepareFrame(page, i)
      if (capture) await page.screenshot({ path: join(root, 'preview', String(i).padStart(3, '0') + '.png') })
    }
    console.log('Verified', count, 'steps', offline ? 'offline' : 'in the production build')
  })
}

// Sampling/freeze deliberately suppresses audio. Exercise the live player first.
async function inspectAudio(page, count) {
  const issues = []
  page.on('console', (message) => {
    if (message.type() === 'warning' && message.text().includes('Cannot load audio'))
      issues.push(message.text())
  })
  await page.evaluate(async () => {
    const p = window.presentation
    if (!p.audio?.muted || p.audio.enabled) throw Error('Expected SDK 0.3+ with a muted initial state')
    await p.goTo(0)
  })
  const button = page.locator('[data-audio]')
  if (await button.count()) await button.click()
  else await page.evaluate(() => window.presentation.audio.enable())
  await page.waitForFunction(() => window.presentation.audio.active)
  const result = await page.evaluate(async (total) => {
    const p = window.presentation
    if (p.step.index !== 0) throw Error('Audio activation changed steps')
    const levels = []
    let peak = 0
    const tick = setInterval(() => {
      peak = Math.max(peak, p.audio.peak)
    }, 12)
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
    try {
      for (let index = 0; index < total; index++) {
        peak = 0
        if (index) await p.next()
        const deadline = performance.now() + 60000
        while (!p.ready && performance.now() < deadline) await wait(16)
        if (!p.ready || p.step.index !== index) throw Error('Playback stalled at step ' + index)
        await wait(index ? 400 : 1200)
        levels.push(peak)
      }
      p.audio.mute()
      await wait(250)
      if (p.audio.peak > 0.00001) throw Error('Output continued after mute')
      return levels
    } finally {
      clearInterval(tick)
      p.audio.mute()
    }
  }, count)
  console.log(
    'Observed master peaks by step',
    result.map((x) => x.toFixed(4)),
  )
  if (issues.length) throw Error(issues.join('\n'))
  if (!result.some((x) => x > 0.00001))
    throw Error('No signal during linear playback. Check interaction-only cues separately.')
  if (result.some((x) => x >= 1)) throw Error('Possible clipping at the master output')
}
