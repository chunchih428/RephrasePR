import yauzl, {type Entry, type ZipFile} from 'yauzl'

import {REVIEWSTACK_LIMITS} from './contract'
import {BundleValidationError} from './errors'

const ALLOWED_MEMBER = /^(manifest\.json|agent-result\.json|commits\/[0-9]{3}\.patch)$/
const NESTED_ARCHIVE = /\.(?:zip|tar|tgz|gz|bz2|xz|7z|rar|reviewstack)$/i

function openArchive(body: Buffer): Promise<ZipFile> {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(
      body,
      {
        lazyEntries: true,
        decodeStrings: true,
        validateEntrySizes: true,
        strictFileNames: true,
      },
      (error, archive) => {
        if (error || !archive) reject(error ?? new Error('ZIP archive could not be opened.'))
        else resolve(archive)
      },
    )
  })
}

function modeFor(entry: Entry) {
  const origin = entry.versionMadeBy >>> 8
  return origin === 3 ? entry.externalFileAttributes >>> 16 : 0
}

function assertSafeEntry(entry: Entry) {
  const name = entry.fileName
  const mode = modeFor(entry)
  const fileType = mode & 0o170000
  const encrypted = (entry.generalPurposeBitFlag & 0x1) !== 0

  if (
    !name ||
    name.length > REVIEWSTACK_LIMITS.pathLength ||
    name.includes('\\') ||
    name.startsWith('/') ||
    /^[A-Za-z]:/.test(name) ||
    name.split('/').some((part) => part === '' || part === '.' || part === '..') ||
    !ALLOWED_MEMBER.test(name) ||
    NESTED_ARCHIVE.test(name) ||
    encrypted ||
    (fileType !== 0 && fileType !== 0o100000) ||
    (mode & 0o111) !== 0
  ) {
    throw new BundleValidationError(
      'ARCHIVE_UNSAFE_MEMBER',
      'The archive contains a member that is unsafe or not permitted.',
      {member: name || '(empty)'},
    )
  }

  if (entry.compressionMethod !== 0 && entry.compressionMethod !== 8) {
    throw new BundleValidationError(
      'ARCHIVE_UNSAFE_MEMBER',
      'The archive uses an unsupported compression method.',
      {member: name, compressionMethod: entry.compressionMethod},
    )
  }
}

function nextArchiveEntry(archive: ZipFile): Promise<Entry | null> {
  return new Promise((resolve, reject) => {
    const onEntry = (entry: Entry) => {
      cleanup()
      resolve(entry)
    }
    const onEnd = () => {
      cleanup()
      resolve(null)
    }
    const onError = (error: Error) => {
      cleanup()
      reject(error)
    }
    const cleanup = () => {
      archive.off('entry', onEntry)
      archive.off('end', onEnd)
      archive.off('error', onError)
    }
    archive.once('entry', onEntry)
    archive.once('end', onEnd)
    archive.once('error', onError)
    archive.readEntry()
  })
}

function readEntryBody(archive: ZipFile, entry: Entry): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    archive.openReadStream(entry, (error, stream) => {
      if (error || !stream) {
        reject(error ?? new Error('ZIP member could not be read.'))
        return
      }
      const chunks: Buffer[] = []
      let byteLength = 0
      stream.on('data', (chunk: Buffer) => {
        byteLength += chunk.byteLength
        if (byteLength > REVIEWSTACK_LIMITS.memberBytes) {
          stream.destroy(
            new BundleValidationError(
              'ARCHIVE_LIMIT_EXCEEDED',
              'An archive member exceeds the expanded-size limit.',
              {member: entry.fileName, limit: REVIEWSTACK_LIMITS.memberBytes},
            ),
          )
          return
        }
        chunks.push(chunk)
      })
      stream.once('error', reject)
      stream.once('end', () => resolve(Buffer.concat(chunks)))
    })
  })
}

export async function inspectReviewStackArchive(body: Buffer): Promise<Map<string, Buffer>> {
  if (body.byteLength > REVIEWSTACK_LIMITS.compressedBytes) {
    throw new BundleValidationError('BUNDLE_TOO_LARGE', 'The bundle exceeds the upload limit.', {
      limit: REVIEWSTACK_LIMITS.compressedBytes,
    })
  }

  let archive: ZipFile
  try {
    archive = await openArchive(body)
  } catch {
    throw new BundleValidationError('ARCHIVE_INVALID', 'The upload is not a valid ZIP archive.')
  }

  const members = new Map<string, Buffer>()
  let expandedBytes = 0
  try {
    while (true) {
      const entry = await nextArchiveEntry(archive)
      if (!entry) break
      if (members.size >= REVIEWSTACK_LIMITS.members) {
        throw new BundleValidationError(
          'ARCHIVE_LIMIT_EXCEEDED',
          'The archive contains too many members.',
          {limit: REVIEWSTACK_LIMITS.members},
        )
      }
      assertSafeEntry(entry)
      if (members.has(entry.fileName)) {
        throw new BundleValidationError(
          'ARCHIVE_UNSAFE_MEMBER',
          'The archive contains duplicate member names.',
          {member: entry.fileName},
        )
      }
      if (entry.uncompressedSize > REVIEWSTACK_LIMITS.memberBytes) {
        throw new BundleValidationError(
          'ARCHIVE_LIMIT_EXCEEDED',
          'An archive member exceeds the expanded-size limit.',
          {member: entry.fileName, limit: REVIEWSTACK_LIMITS.memberBytes},
        )
      }
      expandedBytes += entry.uncompressedSize
      if (expandedBytes > REVIEWSTACK_LIMITS.expandedBytes) {
        throw new BundleValidationError(
          'ARCHIVE_LIMIT_EXCEEDED',
          'The archive exceeds the total expanded-size limit.',
          {limit: REVIEWSTACK_LIMITS.expandedBytes},
        )
      }
      members.set(entry.fileName, await readEntryBody(archive, entry))
    }
  } catch (error) {
    if (error instanceof BundleValidationError) throw error
    throw new BundleValidationError('ARCHIVE_INVALID', 'The ZIP archive is malformed.')
  } finally {
    archive.close()
  }

  if (!members.has('manifest.json')) {
    throw new BundleValidationError('ARCHIVE_UNEXPECTED_MEMBER', 'manifest.json is required.')
  }
  return members
}
