import {mkdtemp, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {afterEach, describe, expect, it} from 'vitest'

import {LocalObjectStore} from './local-object-store'

const temporaryDirectories: string[] = []

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map((directory) => rm(directory, {recursive: true, force: true})),
  )
})

describe('LocalObjectStore', () => {
  it('stores immutable content by repository scope and checksum', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'review-stack-object-store-'))
    temporaryDirectories.push(directory)
    const store = new LocalObjectStore(directory)

    const stored = await store.put({
      repositoryScope: 'repo_fixture',
      body: new TextEncoder().encode('verified fixture artifact'),
      mediaType: 'text/plain',
    })

    expect(stored.key).toMatch(/^repo_fixture\/[a-f0-9]{64}$/)
    const loaded = await store.get(stored.key)
    expect(loaded).not.toBeNull()
    expect(new TextDecoder().decode(loaded!)).toBe('verified fixture artifact')
  })

  it('rejects an unsafe repository scope', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'review-stack-object-store-'))
    temporaryDirectories.push(directory)
    const store = new LocalObjectStore(directory)

    await expect(
      store.put({
        repositoryScope: '../another-repository',
        body: new Uint8Array(),
        mediaType: 'application/octet-stream',
      }),
    ).rejects.toThrow('unsafe characters')
  })
})
