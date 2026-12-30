import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { parseArgs } from 'node:util'
import { withPreview } from './inspect.mjs'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    direction: { type: 'string', default: 'both' },
    from: { type: 'string' },
    viewport: { type: 'string', default: '1440x900' },
    video: { type: 'boolean' },
  },
})
if (
  positionals.length > 1 ||
  !['forward', 'backward', 'both'].includes(values.direction) ||
  !/^[1-9]\d*x[1-9]\d*$/.test(values.viewport) ||
  (values.from !== undefined && !/^\d+$/.test(values.from))
)
  throw Error(
    'Expected [project] [--from 0] [--direction forward|backward|both] [--viewport 1440x900] [--video]',
  )

const project = resolve(positionals[0] || '.')
const dir = join(project, 'preview/transitions', values.viewport)
mkdirSync(dir, { recursive: true })
const [width, height] = values.viewport.split('x').map(Number)
const recordVideo = values.video ? { dir } : undefined
const pad = (n) => String(n).padStart(3, '0')
const report = { viewport: values.viewport, runs: [] }

async function play(page, from, to) {
  const start = await page.evaluate(
    async ({ from, to }) => {
      const p = window.presentation
      p.pause()
      p.resume()
      await p.goTo(from)
      const start = performance.now()
      await (to > from ? p.next() : p.back())
      return start
    },
    { from, to },
  )
  await page.waitForFunction((i) => window.presentation.ready && window.presentation.step.index === i, to, {
    timeout: 60000,
  })
  return Math.round((await page.evaluate(() => performance.now())) - start)
}

try {
  await withPreview({ project, viewport: { width, height }, recordVideo }, async (page) => {
    const { slides, exact } = await page.evaluate(() => ({
      slides: window.presentation.steps.map((step) => step.slide.id),
      exact: typeof window.presentation.sampleTransition === 'function',
    }))
    report.sampling = exact ? 'timeline' : 'approximate (legacy SDK, real-time screenshots)'
    const edges = slides.flatMap((id, i) => (i && id !== slides[i - 1] ? [i - 1] : []))
    if (values.from !== undefined) {
      const lower = Number(values.from)
      if (lower >= slides.length - 1) throw Error('No adjacent step after ' + lower)
      edges.splice(0, edges.length, lower)
    }
    if (recordVideo) report.video = await page.video().path()
    if (!edges.length) console.log('No chapter boundaries. Use --from for adjacent beats.')
    for (const lower of edges) {
      for (const direction of ['forward', 'backward']) {
        if (values.direction !== 'both' && values.direction !== direction) continue
        const from = direction === 'forward' ? lower : lower + 1
        const to = from === lower ? lower + 1 : lower
        const folder = join(pad(lower) + '-' + pad(lower + 1), direction)
        const durationMs = await play(page, from, to)
        const run = { from, to, direction, durationMs, frames: [] }
        report.runs.push(run)
        for (const percent of [0, 25, 50, 75, 100]) {
          await page.evaluate(
            async ({ from, to, progress, durationMs, exact }) => {
              const p = window.presentation
              if (exact) await p.sampleTransition({ from, to, progress })
              else {
                await p.goTo(from)
                if (progress) {
                  await (to > from ? p.next() : p.back())
                  await new Promise((resolve) => setTimeout(resolve, durationMs * progress))
                }
              }
              await document.fonts.ready
            },
            { from, to, progress: percent / 100, durationMs, exact },
          )
          const file = join(folder, pad(percent) + '.png')
          await page.screenshot({ path: join(dir, file) })
          run.frames.push(file)
        }
        console.log(from, '→', to, durationMs + 'ms', folder)
      }
    }
  })
} catch (err) {
  report.error = String(err)
  throw err
} finally {
  writeFileSync(join(dir, 'report.json'), JSON.stringify(report, null, 2) + '\n')
}
