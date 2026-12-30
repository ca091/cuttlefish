import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { launchBrowser, watchErrors } from './frame.mjs'

export async function inspectModel(file, output, parts) {
  const server = await createServer({
    configFile: false,
    publicDir: false,
    cacheDir: 'node_modules/.vite-model',
    optimizeDeps: {
      entries: ['scripts/model-view.js'],
    },
    server: { host: '127.0.0.1', hmr: false, open: false },
  })
  let browser
  try {
    await server.listen()
    const base = server.resolvedUrls.local[0]
    browser = await launchBrowser(chromium, existsSync(chromium.executablePath()) ? undefined : 'chrome')
    const page = await browser.newPage({ viewport: { width: 640, height: 640 } })
    const errors = watchErrors(page)
    await page.route(base, (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><link rel="icon" href="data:,"><body style="margin:0">',
      }),
    )
    await page.route(base + 'model.glb', (route) =>
      route.fulfill({ path: file, contentType: 'model/gltf-binary' }),
    )
    await page.goto(base)
    const report = await page.evaluate(async (names) => {
      const { review } = await import('/scripts/model-view.js')
      const { report, draw } = await review(names)
      window.drawModel = draw
      return report
    }, parts)
    for (const view of report.views) {
      await page.evaluate((name) => window.drawModel(name), view)
      await page.screenshot({ path: join(output, view) })
    }
    if (errors.length) throw Error(errors.join('\n'))
    return report
  } finally {
    await browser?.close()
    await server.close()
  }
}
