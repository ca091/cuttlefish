import { existsSync, mkdirSync, mkdtempSync, statSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { selectBlender } from './blender-runtime.mjs'

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    'allow-download': { type: 'boolean' },
    'from-blend': { type: 'boolean' },
    replace: { type: 'boolean' },
    part: { type: 'string', multiple: true, default: [] },
  },
})
const [task, name] = positionals
if (task === 'doctor') {
  selectBlender(values['allow-download'])
} else {
  if (!['build', 'check'].includes(task) || positionals.length !== 2 || !/^[a-zA-Z0-9_-]+$/.test(name)) {
    throw Error('Expected model:build or model:check and a simple model name, e.g. pavilion')
  }
  const blend = resolve('modeling', name + '.blend')
  const glb = resolve('src/assets', name + '.glb')
  const preview = resolve('preview/models', name)
  const input = values['from-blend'] ? blend : resolve('modeling', name + '.py')
  const outputs = task === 'check' ? [] : values['from-blend'] ? [glb] : [blend, glb]
  const existing = outputs.filter((file) => existsSync(file))
  if (existing.length && !values.replace) {
    throw Error(
      'Existing asset: ' + existing.join(', ') + '. Use a new name or --replace to back up and update it.',
    )
  }
  const source = task === 'check' ? glb : input
  if (!existsSync(source)) throw Error('Missing model source: ' + source)

  // Validate staged files before changing any working asset.
  const { inspectModel } = await import('./inspect-model.mjs')
  const stage = mkdtempSync(resolve('.deck-model-'))
  try {
    if (task === 'build') selectBlender(values['allow-download'])(input, stage)
    for (const path of outputs) {
      const artifact = join(stage, path === blend ? 'model.blend' : 'model.glb')
      if (!statSync(artifact).size) throw Error('Empty model output: ' + artifact)
    }
    const model = task === 'check' ? glb : join(stage, 'model.glb')
    const report = await inspectModel(model, stage, values.part)
    const stats = { model: name, bytes: statSync(model).size, ...report }
    if (existing.length) {
      const dir = resolve('modeling/backups')
      mkdirSync(dir, { recursive: true })
      const backup = mkdtempSync(join(dir, name + '-'))
      for (const file of existing) renameSync(file, join(backup, name + (file === blend ? '.blend' : '.glb')))
      console.log('Previous files saved in', backup)
    }
    if (outputs.length) {
      mkdirSync('src/assets', { recursive: true })
      if (outputs.includes(blend)) renameSync(join(stage, 'model.blend'), blend)
      renameSync(model, glb)
    }
    mkdirSync(preview, { recursive: true })
    for (const view of report.views) renameSync(join(stage, view), join(preview, view))
    writeFileSync(join(preview, 'report.json'), JSON.stringify(stats, null, 2) + '\n')
    console.log(glb, report.meshes, 'meshes,', report.triangles, 'triangles')
    console.log('Views and checks:', preview)
    for (const warning of report.warnings) console.warn(warning)
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
}
