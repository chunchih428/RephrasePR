import {spawn} from 'node:child_process'
import {access} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import path from 'node:path'

const root = fileURLToPath(new URL('../', import.meta.url))
const load = createRequire(import.meta.url)
const dev = process.argv[2] === 'dev'
if (process.argv[2] && !dev) throw new Error('Unsupported local launch mode.')
if (Number(process.versions.node.split('.')[0]) !== 22) throw new Error('Use Node.js 22 to match the verified local runtime.')
process.env.NODE_ENV = dev ? 'development' : 'production'
try {load('@next/env').loadEnvConfig(root, dev)} catch {throw new Error('Run npm run local:setup first.')}
if (process.env.REVIEW_STACK_DEPLOYMENT_TIER && process.env.REVIEW_STACK_DEPLOYMENT_TIER !== 'local') {
  throw new Error('The local launcher requires deployment tier local; staging/production gates cannot be overridden.')
}
const port = Number(process.env.PORT ?? 3000)
if (!Number.isSafeInteger(port) || port < 1024 || port > 65535) throw new Error('Choose a local PORT between 1024 and 65535.')
const parsed = new URL(process.env.REVIEW_STACK_APP_ORIGIN ?? `http://localhost:${port}`)
if (parsed.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(parsed.hostname) ||
  parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash ||
  Number(parsed.port || 80) !== port) throw new Error('Configure a loopback REVIEW_STACK_APP_ORIGIN matching PORT.')
const origin = parsed.origin
if (!dev) {
  try {await access(path.join(root, '.next', 'BUILD_ID'))} catch {throw new Error('Run npm run local:setup or npm run build first.')}
}
const child = spawn(process.execPath, ['node_modules/next/dist/bin/next', dev ? 'dev' : 'start',
  ...(dev ? ['--webpack'] : []), '--hostname', '127.0.0.1', '--port', String(port)], {
  cwd: root, stdio: 'inherit', windowsHide: true,
  env: {...process.env, NODE_ENV: dev ? 'development' : 'production', REVIEW_STACK_DEPLOYMENT_TIER: 'local',
    REVIEW_STACK_LOCAL_ONLY: '1', REVIEW_STACK_APP_ORIGIN: origin},
})
console.log(`Local Review Stack: ${origin} (loopback only; Ctrl+C to stop)`)
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => child.kill(signal))
child.on('error', () => {console.error('Local server failed to start.'); process.exitCode = 1})
child.on('exit', (code, signal) => {process.exitCode = code ?? (signal === 'SIGINT' ? 130 : signal ? 1 : 0)})
