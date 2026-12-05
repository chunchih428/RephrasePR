import {spawnSync} from 'node:child_process'
import {access, copyFile, chmod} from 'node:fs/promises'
import {constants} from 'node:fs'
import {fileURLToPath} from 'node:url'
import path from 'node:path'

const root = fileURLToPath(new URL('../', import.meta.url))
if (Number(process.versions.node.split('.')[0]) !== 22) throw new Error('Use Node.js 22 to match the verified local runtime.')
const npmCli = process.env.npm_execpath
if (!npmCli) throw new Error('Run npm run local:setup.')
const installOnly = process.argv.slice(2)
if (installOnly.some((argument) => argument !== '--install-only')) throw new Error('Unsupported local setup option.')
if (spawnSync('git', ['--version'], {stdio: 'ignore', windowsHide: true}).status !== 0) throw new Error('Git is required on PATH.')
let hasConfiguration = false
for (const name of ['.env.local', '.env']) {
  try {await access(path.join(root, name)); hasConfiguration = true} catch {}
}
if (!hasConfiguration) {
  const target = path.join(root, '.env.local')
  await copyFile(path.join(root, '.env.example'), target, constants.COPYFILE_EXCL)
  await chmod(target, 0o600)
  console.log('Created private local fixture configuration.')
} else {
  console.log('Kept existing environment configuration.')
}
for (const args of [['ci', '--legacy-peer-deps'], ...(installOnly.length ? [] : [['run', 'build']])]) {
  const result = spawnSync(process.execPath, [npmCli, ...args], {cwd: root, stdio: 'inherit', windowsHide: true})
  if (result.status !== 0) process.exit(result.status ?? 1)
}
console.log(installOnly.length ? 'Local dependencies ready.' : 'Local setup complete. Run npm run local.')
