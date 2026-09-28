import {createHash} from 'node:crypto'

import {ZipFile} from 'yazl'

import type {AgentTaskEnvelope} from '@/server/agent-tasks/types'
import {validateBundleContract} from '@/server/reviewstack/bundle-validator'
import {REVIEWSTACK_LIMITS, type ReviewStackAgentResult} from '@/server/reviewstack/contract'
import {HostedGenerationError} from './errors'
import type {HostedSourceContext} from './source-context'
import type {HostedStackPlan} from './types'

const FIXED_ZIP_TIME = new Date('2000-01-01T00:00:00.000Z')

function sha256(body: Buffer) {
  return createHash('sha256').update(body).digest('hex')
}

function archiveBuffer(zip: ZipFile) {
  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = []
    zip.outputStream.on('data', (chunk: Buffer) => chunks.push(chunk))
    zip.outputStream.once('error', reject)
    zip.outputStream.once('end', () => resolve(Buffer.concat(chunks)))
  })
}

export async function buildHostedReviewStackBundle(input: {
  readonly task: AgentTaskEnvelope
  readonly model: string
  readonly plan: HostedStackPlan
  readonly source: HostedSourceContext
}) {
  const patches = input.plan.commits.map((commit, index) => {
    const path = `commits/${String(index + 1).padStart(3, '0')}.patch`
    const body = input.source.createPatch(commit.segments)
    if (body.byteLength === 0 || body.byteLength > REVIEWSTACK_LIMITS.memberBytes) {
      throw new HostedGenerationError({
        code: 'BUNDLE_BUILD_FAILED',
        message: `Rephrased Commit ${index + 1} produced an empty or oversized patch.`,
      })
    }
    return {path, body, sha256: sha256(body)}
  })

  const result: ReviewStackAgentResult & {
    target: {
      repository: AgentTaskEnvelope['repository']
      pullRequestNumber: number
      reviewRoundId: string
      baseSha: string
      originalHeadSha: string
    }
  } = {
    protocolVersion: '1.0',
    taskId: input.task.taskId,
    target: {
      repository: input.task.repository,
      pullRequestNumber: input.task.pullRequestNumber,
      reviewRoundId: input.task.reviewRoundId,
      baseSha: input.task.baseSha,
      originalHeadSha: input.task.originalHeadSha,
    },
    generator: {name: 'Gemini Hosted Agent', version: input.model},
    stack: {
      title: input.plan.title,
      summary: input.plan.summary,
      commits: input.plan.commits.map((commit, index) => ({
        id: commit.id,
        sequence: index + 1,
        title: commit.title,
        purpose: commit.purpose,
        orderingReason: commit.orderingReason,
        reviewLevel: commit.reviewLevel,
        classificationReason: commit.classificationReason,
        risk: commit.risk,
        dependencies: [...commit.dependencies],
        patchPath: patches[index].path,
        patchSha256: patches[index].sha256,
        reviewQuestions: [...commit.reviewQuestions],
        readerGuide: {
          ...commit.readerGuide,
          concepts: commit.readerGuide.concepts.map((concept) => ({...concept})),
        },
        fileGuides: commit.fileGuides.map((guide) => ({
          ...guide,
          implementationDetails: guide.implementationDetails.map((detail) => ({...detail})),
          reviewFocus: [...guide.reviewFocus],
        })),
        confidence: commit.confidence,
        assumptions: [...commit.assumptions],
      })),
    },
  }
  const resultBody = Buffer.from(`${JSON.stringify(result, null, 2)}\n`)
  const members = [
    {path: 'agent-result.json', body: resultBody, sha256: sha256(resultBody)},
    ...patches,
  ]
  const manifest = {
    protocolVersion: '1.0',
    kind: 'review-stack',
    repository: input.task.repository,
    pullRequestNumber: input.task.pullRequestNumber,
    reviewRoundId: input.task.reviewRoundId,
    baseSha: input.task.baseSha,
    originalHeadSha: input.task.originalHeadSha,
    resultPath: 'agent-result.json',
    members: members.map((member) => ({
      path: member.path,
      sha256: member.sha256,
      byteLength: member.body.byteLength,
    })),
  } as const

  const zip = new ZipFile()
  const complete = archiveBuffer(zip)
  zip.addBuffer(Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`), 'manifest.json', {
    mtime: FIXED_ZIP_TIME,
    mode: 0o100644,
  })
  for (const member of members) {
    zip.addBuffer(member.body, member.path, {mtime: FIXED_ZIP_TIME, mode: 0o100644})
  }
  zip.end()
  const bundle = await complete
  if (bundle.byteLength > REVIEWSTACK_LIMITS.compressedBytes) {
    throw new HostedGenerationError({
      code: 'BUNDLE_BUILD_FAILED',
      message: 'The generated Review Stack exceeds the compressed upload limit.',
    })
  }

  try {
    await validateBundleContract(bundle, {
      owner: input.task.repository.owner,
      repository: input.task.repository.name,
      pullRequestNumber: input.task.pullRequestNumber,
      baseSha: input.task.baseSha,
      originalHeadSha: input.task.originalHeadSha,
    }, input.task.taskId)
  } catch {
    throw new HostedGenerationError({
      code: 'BUNDLE_BUILD_FAILED',
      message: 'The generated Review Stack did not pass the local bundle contract.',
    })
  }
  return bundle
}
