import {createHash} from 'node:crypto'
import {access, mkdir, readFile, readdir, rename, writeFile} from 'node:fs/promises'
import path from 'node:path'

import type {ChangedFile, PullRequestWorkspace} from '@/domain/review-stack'
import type {ReviewStackAgentResult} from './contract'
import type {SafeDiagnostic} from './errors'
import {isBoundAgentReviewEvidence, type AgentReviewEvidence} from './agent-review-evidence'

export type ValidationAttemptState = 'quarantined' | 'validating' | 'verified' | 'invalid'

export interface ValidationAttempt {
  id: string
  state: ValidationAttemptState
  originalName: string
  bundleSha256: string
  byteLength: number
  createdAt: string
  updatedAt: string
  target?: {
    repository: string
    pullRequestNumber: number
    baseSha: string
    originalHeadSha: string
  }
  finalTreeSha?: string
  activatedAt?: string
  taskId?: string
  diagnostic?: SafeDiagnostic
}

export interface CreateValidationAttemptOptions {
  readonly scope?: string
  readonly taskId?: string
  readonly target?: NonNullable<ValidationAttempt['target']>
}

function attemptsRoot() {
  return path.resolve(process.env.REVIEW_STACK_DATA_ROOT ?? '.data', 'reviewstack', 'attempts')
}

function assertAttemptId(attemptId: string) {
  if (!/^[a-f0-9]{32}$/.test(attemptId)) throw new Error('Invalid validation attempt ID.')
  return attemptId
}

function attemptDirectory(attemptId: string) {
  return path.join(attemptsRoot(), assertAttemptId(attemptId))
}

async function writeJsonAtomic(destination: string, value: unknown) {
  const temporary = `${destination}.${process.pid}.${Date.now()}.tmp`
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, {flag: 'wx', mode: 0o600})
  await rename(temporary, destination)
}

export async function createValidationAttempt(
  body: Buffer,
  originalName: string,
  options: CreateValidationAttemptOptions = {},
) {
  const bundleSha256 = createHash('sha256').update(body).digest('hex')
  const id = createHash('sha256')
    .update(options.scope ?? '')
    .update('\0')
    .update(body)
    .digest('hex')
    .slice(0, 32)
  const directory = attemptDirectory(id)
  await mkdir(attemptsRoot(), {recursive: true})
  try {
    await mkdir(directory)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
    for (let attemptNumber = 0; attemptNumber < 50; attemptNumber += 1) {
      const existing = await readValidationAttempt(id)
      if (existing) return {attempt: existing, created: false}
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    throw new Error('An identical bundle upload is still being initialized.')
  }

  const now = new Date().toISOString()
  const attempt: ValidationAttempt = {
    id,
    state: 'quarantined',
    originalName: originalName.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 160),
    bundleSha256,
    byteLength: body.byteLength,
    createdAt: now,
    updatedAt: now,
    ...(options.taskId ? {taskId: options.taskId} : {}),
    ...(options.target ? {target: options.target} : {}),
  }
  await writeFile(path.join(directory, 'bundle.reviewstack'), body, {flag: 'wx', mode: 0o600})
  await writeJsonAtomic(path.join(directory, 'attempt.json'), attempt)
  return {attempt, created: true}
}

export async function readValidationAttempt(attemptId: string): Promise<ValidationAttempt | null> {
  try {
    const body = await readFile(path.join(attemptDirectory(attemptId), 'attempt.json'), 'utf8')
    return JSON.parse(body) as ValidationAttempt
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

export interface ClearedValidationAttemptSnapshot {
  readonly attempt: ValidationAttempt
}

async function mapWithConcurrency<T, R>(
  values: readonly T[],
  concurrency: number,
  mapper: (value: T) => Promise<R>,
) {
  const results = new Array<R>(values.length)
  let nextIndex = 0
  async function worker() {
    while (nextIndex < values.length) {
      const index = nextIndex
      nextIndex += 1
      results[index] = await mapper(values[index])
    }
  }
  await Promise.all(
    Array.from({length: Math.min(concurrency, values.length)}, () => worker()),
  )
  return results
}

export async function clearValidationAttemptsForPullRequest(target: {
  repository: string
  pullRequestNumber: number
}) {
  let entries
  try {
    entries = await readdir(attemptsRoot(), {withFileTypes: true})
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }

  const snapshots: ClearedValidationAttemptSnapshot[] = []
  try {
    const attemptIds = entries
      .filter((entry) => entry.isDirectory() && /^[a-f0-9]{32}$/.test(entry.name))
      .map((entry) => entry.name)
    const attempts = await mapWithConcurrency(attemptIds, 8, readValidationAttempt)
    for (const attempt of attempts) {
      if (
        !attempt?.target ||
        attempt.state === 'invalid' ||
        attempt.target.repository.toLowerCase() !== target.repository.toLowerCase() ||
        attempt.target.pullRequestNumber !== target.pullRequestNumber
      ) continue
      snapshots.push({attempt})
      await updateValidationAttempt(attempt.id, {
        state: 'invalid',
        activatedAt: undefined,
        diagnostic: undefined,
      })
    }
    return snapshots
  } catch (error) {
    await restoreClearedValidationAttempts(snapshots)
    throw error
  }
}

export async function restoreClearedValidationAttempts(
  snapshots: readonly ClearedValidationAttemptSnapshot[],
) {
  for (const {attempt} of snapshots) {
    await writeJsonAtomic(path.join(attemptDirectory(attempt.id), 'attempt.json'), attempt)
  }
}

export async function updateValidationAttempt(
  attemptId: string,
  update: Partial<Omit<ValidationAttempt, 'id' | 'createdAt' | 'bundleSha256' | 'byteLength'>>,
) {
  const current = await readValidationAttempt(attemptId)
  if (!current) throw new Error('Validation attempt does not exist.')
  const next: ValidationAttempt = {...current, ...update, updatedAt: new Date().toISOString()}
  await writeJsonAtomic(path.join(attemptDirectory(attemptId), 'attempt.json'), next)
  return next
}

export async function readQuarantinedBundle(attemptId: string) {
  return readFile(path.join(attemptDirectory(attemptId), 'bundle.reviewstack'))
}

export async function publishVerifiedAttempt(
  attemptId: string,
  workspace: PullRequestWorkspace,
  originalFiles: ChangedFile[],
  finalTreeSha: string,
  agentResult?: ReviewStackAgentResult,
) {
  const directory = attemptDirectory(attemptId)
  await writeJsonAtomic(path.join(directory, 'workspace.json'), workspace)
  await writeJsonAtomic(path.join(directory, 'original-diff.json'), originalFiles)
  if (agentResult) {
    await writeJsonAtomic(path.join(directory, 'agent-result.json'), agentResult)
  }
  return updateValidationAttempt(attemptId, {state: 'verified', finalTreeSha, diagnostic: undefined})
}

export async function readVerifiedAgentResult(attemptId: string) {
  const attempt = await readValidationAttempt(attemptId)
  if (!attempt || attempt.state !== 'verified') return null
  try {
    const body = await readFile(path.join(attemptDirectory(attemptId), 'agent-result.json'), 'utf8')
    return JSON.parse(body) as ReviewStackAgentResult
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

export async function readVerifiedWorkspace(attemptId: string) {
  const attempt = await readValidationAttempt(attemptId)
  if (!attempt || attempt.state !== 'verified') return null
  const body = await readFile(path.join(attemptDirectory(attemptId), 'workspace.json'), 'utf8')
  const workspace = JSON.parse(body) as PullRequestWorkspace
  for (const commit of workspace.activeStack.commits) delete commit.agentReview
  const evidence = await readVerifiedAgentReviewEvidence(attemptId)
  if (evidence) {
    for (const commit of workspace.activeStack.commits) {
      const review = evidence.commits.find((entry) => entry.id === commit.id)
      if (review && commit.risk !== 'high') {
        commit.agentReview = {verdict: review.verdict, summary: review.summary,
          model: evidence.model, reviewedAt: evidence.reviewedAt}
      }
    }
  }
  return workspace
}

export async function readVerifiedAgentReviewEvidence(attemptId: string) {
  const attempt = await readValidationAttempt(attemptId)
  if (!attempt || attempt.state !== 'verified') return null
  try {
    const value: unknown = JSON.parse(await readFile(path.join(attemptDirectory(attemptId), 'agent-review.json'), 'utf8'))
    const result = await readVerifiedAgentResult(attemptId)
    return result && isBoundAgentReviewEvidence(value, attempt, result) ? value : null
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT' || error instanceof SyntaxError) return null
    throw error
  }
}

export async function publishVerifiedAgentReviewEvidence(attemptId: string, evidence: AgentReviewEvidence) {
  const attempt = await readValidationAttempt(attemptId)
  const result = await readVerifiedAgentResult(attemptId)
  if (!attempt || !result || !isBoundAgentReviewEvidence(evidence, attempt, result)) {
    throw new Error('Agent review evidence does not match the verified artifact.')
  }
  try {
    await writeFile(path.join(attemptDirectory(attemptId), 'agent-review.json'), JSON.stringify(evidence),
      {flag: 'wx', mode: 0o600})
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
    const existing = await readVerifiedAgentReviewEvidence(attemptId)
    if (JSON.stringify(existing) !== JSON.stringify(evidence)) throw new Error('Agent review evidence is immutable.')
  }
}

export async function readVerifiedOriginalDiff(attemptId: string) {
  const attempt = await readValidationAttempt(attemptId)
  if (!attempt || attempt.state !== 'verified') return null
  const body = await readFile(path.join(attemptDirectory(attemptId), 'original-diff.json'), 'utf8')
  return JSON.parse(body) as ChangedFile[]
}

export async function findLatestVerifiedAttemptForTarget(target: {
  repository: string
  pullRequestNumber: number
  baseSha: string
  originalHeadSha: string
}) {
  let entries
  try {
    entries = await readdir(attemptsRoot(), {withFileTypes: true})
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
  const candidates = await Promise.all(entries
    .filter((entry) => entry.isDirectory() && /^[a-f0-9]{32}$/.test(entry.name))
    .map(async (entry) => {
      const attempt = await readValidationAttempt(entry.name)
      if (
        !attempt ||
        attempt.state !== 'verified' ||
        attempt.target?.repository.toLowerCase() !== target.repository.toLowerCase() ||
        attempt.target.pullRequestNumber !== target.pullRequestNumber ||
        attempt.target.baseSha !== target.baseSha ||
        attempt.target.originalHeadSha !== target.originalHeadSha
      ) return null
      try {
        await access(path.join(attemptDirectory(attempt.id), 'workspace.json'))
      } catch {
        return null
      }
      return attempt
    }))
  return candidates
    .filter((attempt): attempt is ValidationAttempt => attempt !== null)
    .sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt))[0] ?? null
}

export async function activateVerifiedAttempt(attemptId: string) {
  const attempt = await readValidationAttempt(attemptId)
  if (!attempt || attempt.state !== 'verified') return null
  const workspace = JSON.parse(await readFile(path.join(attemptDirectory(attemptId), 'workspace.json'), 'utf8')) as PullRequestWorkspace
  if (workspace.activeStack.lifecycle !== 'active') {
    workspace.activeStack.lifecycle = 'active'
    await writeJsonAtomic(path.join(attemptDirectory(attemptId), 'workspace.json'), workspace)
  }
  const activatedAt = attempt.activatedAt ?? new Date().toISOString()
  await updateValidationAttempt(attemptId, {activatedAt})
  return {activatedAt}
}
