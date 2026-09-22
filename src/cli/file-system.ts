import {lstat, readdir, readFile, writeFile} from 'node:fs/promises'
import path from 'node:path'

import type {CliFileEntry, CliFileSystem} from './contracts'
import {CliError} from './errors'

function normalizeRelative(root: string, value: string) {
  return path.relative(root, value).split(path.sep).join('/')
}
async function walk(root: string, current: string, entries: CliFileEntry[]) {
  const children = await readdir(current, {withFileTypes: true})
  children.sort((left, right) => left.name.localeCompare(right.name, 'en'))
  for (const child of children) {
    const absolute = path.join(current, child.name)
    const relative = normalizeRelative(root, absolute)
    const metadata = await lstat(absolute)
    const kind: CliFileEntry['kind'] = metadata.isSymbolicLink()
      ? 'symbolic-link'
      : metadata.isDirectory()
        ? 'directory'
        : metadata.isFile()
          ? 'file'
          : 'other'
    entries.push({path: relative, kind})
    if (kind === 'directory') await walk(root, absolute, entries)
  }
}

export class NodeCliFileSystem implements CliFileSystem {
  async readFile(filePath: string) {
    try {
      return await readFile(filePath)
    } catch {
      throw new CliError('IO_ERROR', 'A required file could not be read.', {path: filePath})
    }
  }

  async writeFile(filePath: string, body: Buffer, options?: {mode?: number}) {
    try {
      await writeFile(filePath, body, {flag: 'wx', mode: options?.mode ?? 0o600})
    } catch {
      throw new CliError('IO_ERROR', 'The output file could not be created.', {path: filePath})
    }
  }

  async listTree(root: string) {
    try {
      const entries: CliFileEntry[] = []
      await walk(path.resolve(root), path.resolve(root), entries)
      return entries
    } catch (error) {
      if (error instanceof CliError) throw error
      throw new CliError('IO_ERROR', 'The stack directory could not be inspected.', {path: root})
    }
  }
}
