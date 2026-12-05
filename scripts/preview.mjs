import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const action = process.argv[2]
if (!['up', 'down'].includes(action)) throw new Error('Use preview.mjs up or down.')
function git(args) {
  const result = spawnSync('git', args, {cwd: root, encoding: 'utf8', windowsHide: true})
  if (result.status !== 0) throw new Error('Preview packaging requires a Git checkout.')
  return result.stdout.trim()
}
const sha = git(['rev-parse', 'HEAD'])
if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('A full Git commit SHA is required.')
if (action === 'up' && git(['status', '--porcelain'])) {
  throw new Error('Commit local changes first so the preview image identifies its exact source.')
}
if (action === 'up') {
  const engine = spawnSync('docker', ['version', '--format', '{{.Server.Version}}'], {
    cwd: root, encoding: 'utf8', windowsHide: true,
  })
  const major = Number.parseInt(engine.stdout, 10)
  if (engine.status !== 0 || !Number.isInteger(major) || major < 28) {
    throw new Error('A running Docker Engine 28 or newer is required for safe loopback port publishing.')
  }
}
const result = spawnSync('docker', ['compose', '--project-name', 'review-stack-preview',
  '--file', 'ops/single-host/compose.preview.yaml', ...(
    action === 'up' ? ['up', '--build', '--detach', '--wait'] : ['down']
  )], {cwd: root, stdio: 'inherit', env: {...process.env, RELEASE_SHA: sha}, windowsHide: true})
if (result.error) throw new Error('Docker with the Compose plugin is required.', {cause: result.error})
process.exitCode = result.status ?? 1
