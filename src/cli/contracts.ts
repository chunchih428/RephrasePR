import type {ValidatedBundle} from '@/server/reviewstack/contract'

export const CLI_PROTOCOL_VERSION = '1.0' as const

export interface AgentTaskEnvelope {
  protocolVersion: typeof CLI_PROTOCOL_VERSION
  taskId: string
  capability: 'generate_stack'
  repository: {owner: string; name: string}
  pullRequestNumber: number
  reviewRoundId: string
  baseSha: string
  originalHeadSha: string
  classificationPolicyRef: string
  schemaReferences: {
    task: string
    result: string
    manifest: string
  }
  resultArchive?: {
    mediaType: 'application/zip'
    format: 'zip'
    fileExtension: '.reviewstack'
  }
  expiresAt: string
}

export interface CredentialStore {
  load(): Promise<string | null>
  save(token: string): Promise<void>
}

export interface CliFileEntry {
  path: string
  kind: 'file' | 'directory' | 'symbolic-link' | 'other'
}

export interface CliFileSystem {
  readFile(path: string): Promise<Buffer>
  writeFile(path: string, body: Buffer, options?: {mode?: number}): Promise<void>
  listTree(path: string): Promise<CliFileEntry[]>
}

export interface ExactTreeValidator {
  validate(bundle: ValidatedBundle): Promise<{finalTreeSha: string}>
}

export type HttpTransport = (url: string, init: RequestInit) => Promise<Response>

export interface CliIo {
  readStdin(): Promise<string>
  stdout(value: string): void
  stderr(value: string): void
}

export type CliCommand =
  | {kind: 'auth.login'; tokenStdin: true; json: boolean}
  | {kind: 'task.pull'; taskId: string; output?: string; json: boolean}
  | {kind: 'task.status'; taskId: string; json: boolean}
  | {kind: 'stack.pack'; directory: string; taskPath: string; output: string; json: boolean}
  | {
      kind: 'stack.validate'
      bundlePath: string
      taskPath: string
      repositoryPath: string
      json: boolean
    }
  | {kind: 'stack.push'; bundlePath: string; taskId: string; idempotencyKey?: string; json: boolean}
