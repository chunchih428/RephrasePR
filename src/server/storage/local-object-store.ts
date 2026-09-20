import {createHash} from 'node:crypto'
import {mkdir, readFile, writeFile} from 'node:fs/promises'
import path from 'node:path'

import type {ObjectStore, PutObjectInput, StoredObject} from './object-store'

function safeScope(scope: string) {
  if (!/^[a-zA-Z0-9._-]+$/.test(scope)) {
    throw new Error('Object repository scope contains unsafe characters.')
  }
  return scope
}

export class LocalObjectStore implements ObjectStore {
  constructor(private readonly rootDirectory: string) {}

  async put(input: PutObjectInput): Promise<StoredObject> {
    const checksum = createHash('sha256').update(input.body).digest('hex')
    const repositoryScope = safeScope(input.repositoryScope)
    const directory = path.resolve(this.rootDirectory, repositoryScope)
    const root = path.resolve(this.rootDirectory)

    if (directory !== root && !directory.startsWith(`${root}${path.sep}`)) {
      throw new Error('Object path escaped the configured root.')
    }

    await mkdir(directory, {recursive: true})
    const key = `${repositoryScope}/${checksum}`
    await writeFile(path.join(directory, checksum), input.body, {flag: 'wx'}).catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code !== 'EEXIST') throw error
      },
    )

    return {key, checksum, byteLength: input.body.byteLength, mediaType: input.mediaType}
  }

  async get(key: string): Promise<Uint8Array | null> {
    const [scope, checksum, ...unexpected] = key.split('/')
    if (!scope || !checksum || unexpected.length > 0 || !/^[a-f0-9]{64}$/.test(checksum)) {
      return null
    }

    const filePath = path.resolve(this.rootDirectory, safeScope(scope), checksum)
    const root = path.resolve(this.rootDirectory)
    if (!filePath.startsWith(`${root}${path.sep}`)) return null

    try {
      return await readFile(filePath)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw error
    }
  }
}
