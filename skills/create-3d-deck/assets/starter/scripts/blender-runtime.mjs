import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const worker = fileURLToPath(new URL('blender.py', import.meta.url))

function candidates(allowDownload) {
  const cli = [
    '--background',
    '--factory-startup',
    '--disable-autoexec',
    '--python-exit-code',
    '1',
    '--python',
  ]
  if (process.env.BLENDER_BIN) return [[process.env.BLENDER_BIN, ...cli]]
  if (process.env.BPY_PYTHON) return [[process.env.BPY_PYTHON]]
  const commands = [['blender', ...cli]]
  if (process.platform === 'darwin') {
    commands.push(['/Applications/Blender.app/Contents/MacOS/Blender', ...cli])
  }
  if (process.platform === 'win32' && process.env.ProgramFiles) {
    commands.push([join(process.env.ProgramFiles, 'Blender Foundation/Blender 4.3/blender.exe'), ...cli])
  }
  commands.push(
    ['python3'],
    ['python'],
    [
      'uv',
      'run',
      ...(allowDownload ? [] : ['--offline']),
      '--no-project',
      '--python',
      '3.11',
      '--with',
      'bpy==4.3.0',
      '--with',
      'numpy<2',
      'python',
    ],
  )
  return commands
}

export function selectBlender(allowDownload = false) {
  const failures = []
  for (const [cmd, ...args] of candidates(allowDownload)) {
    const prefix = [...args, worker, '--']
    const probe = spawnSync(cmd, [...prefix, 'probe'], {
      encoding: 'utf8',
      timeout: allowDownload && cmd === 'uv' ? 600000 : 60000,
    })
    const version = probe.stdout?.match(/^DECK_BLENDER=(.+)$/m)?.[1]
    if (probe.status === 0 && version) {
      console.log('Blender ' + version + ' via ' + [cmd, ...args].join(' '))
      return (input, output) => {
        const result = spawnSync(cmd, [...prefix, input, output], { stdio: 'inherit' })
        if (result.error) throw result.error
        if (result.status !== 0) throw Error('Model script failed: ' + (result.signal ?? result.status))
      }
    }
    const detail =
      probe.error?.message || probe.stderr?.trim() || probe.stdout?.trim() || 'exporter unavailable'
    failures.push(cmd + ': ' + detail.slice(-320))
  }
  throw Error(
    'No Blender runtime with GLB support. Set BLENDER_BIN or BPY_PYTHON, or run pnpm model:doctor --allow-download with uv installed.\n' +
      failures.join('\n'),
  )
}
