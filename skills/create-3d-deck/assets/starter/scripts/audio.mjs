import { spawnSync } from 'node:child_process'
import { statSync } from 'node:fs'
import { resolve } from 'node:path'

const [input, output, ...extra] = process.argv.slice(2)
if (!input || extra.length || (output && !/\.mp3$/i.test(output)))
  throw Error('Usage: pnpm audio:check <input> [new-output.mp3]')

function run(bin, args) {
  const result = spawnSync(bin, args, { encoding: 'utf8' })
  if (result.error) throw result.error
  if (result.status) throw Error(result.stderr)
  return result
}

function inspect(path) {
  const file = resolve(path)
  const bytes = statSync(file).size
  const { stdout } = run('ffprobe', [
    '-v',
    'error',
    '-select_streams',
    'a:0',
    '-show_entries',
    'stream=codec_name,channels,sample_rate:format=duration',
    '-of',
    'json',
    file,
  ])
  const { streams, format } = JSON.parse(stdout)
  if (!streams.length) throw Error('Missing audio stream')
  const { stderr } = run('ffmpeg', [
    '-nostdin',
    '-i',
    file,
    '-map',
    '0:a:0',
    '-af',
    'volumedetect',
    '-f',
    'null',
    '-',
  ])
  console.log(path, { bytes, seconds: Number(format.duration), ...streams[0] })
  console.log(stderr.match(/(?:mean|max)_volume: .+? dB/g)?.join(', '))
}

inspect(input)
if (output) {
  run('ffmpeg', [
    '-nostdin',
    '-n',
    '-i',
    resolve(input),
    '-map',
    '0:a:0',
    '-codec:a',
    'libmp3lame',
    '-q:a',
    '2',
    resolve(output),
  ])
  inspect(output)
}
