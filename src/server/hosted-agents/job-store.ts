import {mkdir, readFile, rename, writeFile} from 'node:fs/promises'
import path from 'node:path'

import {HostedGenerationError} from './errors'
import type {HostedGenerationJob, HostedGenerationStage} from './types'
import type {AgentReviewEvidence} from '@/server/reviewstack/agent-review-evidence'

const taskIdPattern = /^[A-Za-z0-9_.:-]{1,128}$/

function jobsRoot() {
  return path.resolve(process.env.REVIEW_STACK_DATA_ROOT ?? '.data', 'hosted-agent', 'jobs')
}

function jobDirectory(taskId: string) {
  if (!taskIdPattern.test(taskId)) throw new Error('Invalid hosted task ID.')
  return path.join(jobsRoot(), taskId)
}

function jobPath(taskId: string) {
  return path.join(jobDirectory(taskId), 'job.json')
}

function outputPath(taskId: string) {
  return path.join(jobDirectory(taskId), 'result.reviewstack')
}

async function writeJsonAtomic(filePath: string, value: unknown) {
  const temporary = `${filePath}.${process.pid}.tmp`
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, {flag: 'wx', mode: 0o600})
  await rename(temporary, filePath)
}

export async function createHostedGenerationJob(
  task: HostedGenerationJob['task'],
  model: string,
): Promise<HostedGenerationJob> {
  const directory = jobDirectory(task.taskId)
  await mkdir(directory, {recursive: true, mode: 0o700})
  const existing = await readHostedGenerationJob(task.taskId)
  if (existing) return existing
  const now = new Date().toISOString()
  const job: HostedGenerationJob = {
    protocolVersion: '1.0',
    task,
    provider: 'gemini',
    model,
    createdAt: now,
    updatedAt: now,
    stage: 'queued',
  }
  await writeJsonAtomic(jobPath(task.taskId), job)
  return job
}

export async function readHostedGenerationJob(taskId: string): Promise<HostedGenerationJob | null> {
  try {
    return JSON.parse(await readFile(jobPath(taskId), 'utf8')) as HostedGenerationJob
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

export async function updateHostedGenerationJob(
  taskId: string,
  stage: HostedGenerationStage,
  diagnostic?: HostedGenerationJob['diagnostic'],
) {
  const current = await readHostedGenerationJob(taskId)
  if (!current) throw new Error('Hosted generation job not found.')
  const updated: HostedGenerationJob = {
    ...current,
    stage,
    updatedAt: new Date().toISOString(),
    ...(diagnostic ? {diagnostic} : {}),
  }
  await writeJsonAtomic(jobPath(taskId), updated)
  return updated
}

export async function writeHostedGenerationOutput(taskId: string, bundle: Buffer) {
  if (bundle.byteLength === 0) {
    throw new HostedGenerationError({
      code: 'BUNDLE_BUILD_FAILED',
      message: 'Hosted generation produced an empty result bundle.',
    })
  }
  await writeFile(outputPath(taskId), bundle, {flag: 'wx', mode: 0o600})
}

export async function readHostedGenerationOutput(taskId: string) {
  return readFile(outputPath(taskId))
}

export async function writeHostedAgentReview(taskId: string, evidence: AgentReviewEvidence) {
  await writeFile(path.join(jobDirectory(taskId), 'agent-review.json'), JSON.stringify(evidence),
    {flag: 'wx', mode: 0o600})
}

export async function readHostedAgentReview(taskId: string): Promise<AgentReviewEvidence | null> {
  try {
    return JSON.parse(await readFile(path.join(jobDirectory(taskId), 'agent-review.json'), 'utf8')) as AgentReviewEvidence
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}
