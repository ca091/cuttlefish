export function launchBrowser(chromium, fallbackChannel) {
  const executablePath = process.env.PW_EXECUTABLE_PATH || undefined
  return chromium.launch({
    channel: executablePath ? undefined : process.env.PW_CHANNEL || fallbackChannel,
    executablePath,
    args: ['--enable-unsafe-swiftshader'],
  })
}

export function watchErrors(page) {
  const issues = []
  page.on('pageerror', (e) => issues.push(e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') issues.push(msg.text())
  })
  return issues
}

export async function prepareFrame(page, step) {
  await page.evaluate(async (index) => {
    const p = window.presentation
    await p.goTo(index)
    p.freeze(1)
    await document.fonts.ready
    await Promise.all(
      document
        .getAnimations()
        .filter((a) => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => {})),
    )
    if (p.step.index !== index || !p.ready) throw Error('Step unavailable: ' + index)
  }, step)
}
