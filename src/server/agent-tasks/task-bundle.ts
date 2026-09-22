import {ZipFile} from 'yazl'

import type {AgentTaskEnvelope} from './types'

const FIXED_ZIP_TIME = new Date('2000-01-01T00:00:00.000Z')

export function createTaskBundle(task: AgentTaskEnvelope) {
  const zip = new ZipFile()
  const chunks: Buffer[] = []
  const complete = new Promise<Buffer>((resolve, reject) => {
    zip.outputStream.on('data', (chunk: Buffer) => chunks.push(chunk))
    zip.outputStream.once('error', reject)
    zip.outputStream.once('end', () => resolve(Buffer.concat(chunks)))
  })
  zip.addBuffer(Buffer.from(`${JSON.stringify(task, null, 2)}\n`), 'task.json', {
    mtime: FIXED_ZIP_TIME,
    mode: 0o100600,
  })
  zip.end()
  return complete
}
