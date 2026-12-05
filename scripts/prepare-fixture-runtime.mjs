import {createHash} from 'node:crypto'
import {mkdir, readFile, readdir, copyFile, stat} from 'node:fs/promises'
import {createRequire} from 'node:module'
import path from 'node:path'

// Next already traces the web runtime. Add only the worker's missing files,
// preserving the locked node_modules layout and avoiding duplicate image layers.
const root = process.cwd()
const standalone = path.join(root, '.next', 'standalone')
const destination = path.join(root, '.fixture-runtime')
const load = createRequire(path.join(root, 'package.json'))
const visited = new Set()
let files = 0
let bytes = 0
const digest = (buffer) => createHash('sha256').update(buffer).digest('hex')
async function addFile(source) {
  const relative = path.relative(root, source)
  if (relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Runtime files must remain inside the build root.')
  const content = await readFile(source)
  try {
    if (digest(content) === digest(await readFile(path.join(standalone, relative)))) return
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  const target = path.join(destination, relative)
  await mkdir(path.dirname(target), {recursive: true})
  await copyFile(source, target)
  files += 1
  bytes += content.length
}
async function addDirectory(directory) {
  for (const entry of await readdir(directory, {withFileTypes: true})) {
    if (entry.name === 'node_modules' || entry.name === '__tests__' || entry.name.startsWith('.env') ||
      /(?:\.test\.tsx?|\.map|\.d\.[cm]?ts|\.pem|\.key)$/.test(entry.name)) continue
    const source = path.join(directory, entry.name)
    if (entry.isDirectory()) await addDirectory(source)
    else if (entry.isFile()) await addFile(source)
    else throw new Error('Unexpected link in the worker runtime input.')
  }
}
function packagePath(name, from) {
  try {
    return path.dirname(load.resolve(`${name}/package.json`, {paths: [from]}))
  } catch {
    let directory = path.dirname(load.resolve(name, {paths: [from]}))
    while (directory !== path.dirname(directory)) {
      try {
        if (load(path.join(directory, 'package.json')).name === name) return directory
      } catch {}
      directory = path.dirname(directory)
    }
    throw new Error('A locked worker dependency could not be located.')
  }
}
async function addPackage(name, from = root, optional = false) {
  let directory
  try {directory = packagePath(name, from)} catch (error) {if (optional) return; throw error}
  if (visited.has(directory)) return
  visited.add(directory)
  const metadata = JSON.parse(await readFile(path.join(directory, 'package.json'), 'utf8'))
  await addDirectory(directory)
  for (const dependency of Object.keys(metadata.dependencies ?? {})) await addPackage(dependency, directory)
  for (const dependency of Object.keys(metadata.optionalDependencies ?? {})) await addPackage(dependency, directory, true)
}

await stat(standalone)
for (const name of ['tsx', 'ajv', 'yauzl']) await addPackage(name)
// Trace the native client's JS runtime rather than copying all database WASM engines.
const {nodeFileTrace} = load('next/dist/compiled/@vercel/nft')
const prismaRuntime = load.resolve('@prisma/client/runtime/library')
const traced = await nodeFileTrace([path.relative(root, prismaRuntime)], {base: root, processCwd: root})
for (const relative of traced.fileList) await addFile(path.join(root, relative))
for (const name of ['src', 'schemas']) await addDirectory(path.join(root, name))
for (const name of ['tsconfig.json', 'scripts/validate-reviewstack-worker.ts', 'scripts/check-prisma-runtime.ts']) {
  await addFile(path.join(root, name))
}
console.log(`Fixture worker additions: ${visited.size} dependency packages, ${files} files, ${bytes} bytes.`)
