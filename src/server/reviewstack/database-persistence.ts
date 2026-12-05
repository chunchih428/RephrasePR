import {createHash} from 'node:crypto'

import {Prisma, type AgentTask as DatabaseAgentTask} from '@/generated/prisma/client'
import {prisma} from '@/server/db/prisma'
import type {
  ActiveStackSelection,
  AgentResultAttemptRecord,
  AgentTaskRecord,
  StackRevisionSummary,
} from '@/server/agent-tasks/types'
import type {InMemoryAgentTaskStore} from '@/server/agent-tasks/in-memory-store'
import {
  readValidationAttempt,
  readVerifiedAgentResult,
  readVerifiedWorkspace,
} from './attempt-store'
import type {BundleErrorCode, SafeDiagnostic} from './errors'

const backgroundJobKind = 'hosted_review_stack_generation'
const bundleErrorCodes = new Set<BundleErrorCode>([
  'BUNDLE_EXTENSION_INVALID',
  'BUNDLE_TOO_LARGE',
  'ARCHIVE_INVALID',
  'ARCHIVE_LIMIT_EXCEEDED',
  'ARCHIVE_UNSAFE_MEMBER',
  'ARCHIVE_UNEXPECTED_MEMBER',
  'SCHEMA_INVALID',
  'PROTOCOL_UNSUPPORTED',
  'SHA_BINDING_MISMATCH',
  'CHECKSUM_MISMATCH',
  'PATCH_SEQUENCE_INVALID',
  'PATCH_APPLICATION_FAILED',
  'PATCH_OUTPUT_UNSAFE',
  'FINAL_TREE_MISMATCH',
  'VALIDATION_INTERNAL_ERROR',
])

function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex')
}

function jsonInput(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue
}

export function durableReviewStackPersistenceEnabled(
  environment: Readonly<Record<string, string | undefined>> = process.env,
) {
  if (environment.NODE_ENV === 'test') return false
  return Boolean(environment.DATABASE_URL) && environment.REVIEW_STACK_GITHUB_MODE === 'database'
}

function databaseTaskState(state: AgentTaskRecord['state']) {
  return state.toUpperCase() as 'OPEN' | 'PROCESSING' | 'SUCCEEDED' | 'EXPIRED' | 'REVOKED'
}

function taskState(state: DatabaseAgentTask['state']): AgentTaskRecord['state'] {
  return state.toLowerCase() as AgentTaskRecord['state']
}

function databaseAttemptState(state: AgentResultAttemptRecord['state']) {
  return state.toUpperCase() as 'QUARANTINED' | 'VALIDATING' | 'VERIFIED' | 'INVALID'
}

function attemptState(state: 'QUARANTINED' | 'VALIDATING' | 'VERIFIED' | 'INVALID') {
  return state.toLowerCase() as AgentResultAttemptRecord['state']
}

function databaseReviewLevel(level: 'high' | 'low' | 'uncertain') {
  return level.toUpperCase() as 'HIGH' | 'LOW' | 'UNCERTAIN'
}

function restoreDiagnostic(
  code: string | null,
  message: string | null,
  details: Prisma.JsonValue | null,
): SafeDiagnostic | undefined {
  if (!code || !message || !bundleErrorCodes.has(code as BundleErrorCode)) return undefined
  const safeDetails = details && typeof details === 'object' && !Array.isArray(details)
    ? Object.fromEntries(Object.entries(details).filter((entry): entry is [string, string | number | boolean] =>
      ['string', 'number', 'boolean'].includes(typeof entry[1]),
    ))
    : undefined
  return {
    code: code as BundleErrorCode,
    message,
    ...(safeDetails && Object.keys(safeDetails).length > 0 ? {details: safeDetails} : {}),
  }
}

async function findDatabaseTarget(task: AgentTaskRecord) {
  const repository = await prisma.repository.findUnique({
    where: {
      owner_name: {
        owner: task.envelope.repository.owner,
        name: task.envelope.repository.name,
      },
    },
    include: {
      pullRequests: {
        where: {githubNumber: task.envelope.pullRequestNumber},
        take: 1,
      },
    },
  })
  const pullRequest = repository?.pullRequests[0]
  if (!repository || !pullRequest) {
    throw new Error('The durable repository and pull request target are unavailable.')
  }
  return {repository, pullRequest}
}

export async function persistIssuedAgentTask(
  task: AgentTaskRecord,
  creationIdempotencyKey: string,
  options: {required?: boolean} = {},
) {
  if (!durableReviewStackPersistenceEnabled()) return null
  let target: Awaited<ReturnType<typeof findDatabaseTarget>>
  try {
    target = await findDatabaseTarget(task)
  } catch (error) {
    if (options.required) throw error
    return null
  }
  const {repository, pullRequest} = target
  const reviewRound = await prisma.reviewRound.upsert({
    where: {
      pullRequestId_baseSha_originalHeadSha: {
        pullRequestId: pullRequest.id,
        baseSha: task.envelope.baseSha,
        originalHeadSha: task.envelope.originalHeadSha,
      },
    },
    update: {},
    create: {
      id: task.envelope.reviewRoundId,
      pullRequestId: pullRequest.id,
      baseSha: task.envelope.baseSha,
      originalHeadSha: task.envelope.originalHeadSha,
    },
  })
  const requestSha256 = sha256(JSON.stringify({
    capability: task.envelope.capability,
    repository: task.envelope.repository,
    pullRequestNumber: task.envelope.pullRequestNumber,
    reviewRoundId: reviewRound.id,
    baseSha: task.envelope.baseSha,
    originalHeadSha: task.envelope.originalHeadSha,
    expiresAt: task.envelope.expiresAt,
  }))

  await prisma.$transaction([
    prisma.agentTask.upsert({
      where: {id: task.envelope.taskId},
      update: {
        state: databaseTaskState(task.state),
        expiresAt: new Date(task.envelope.expiresAt),
      },
      create: {
        id: task.envelope.taskId,
        repositoryId: repository.id,
        pullRequestId: pullRequest.id,
        reviewRoundId: reviewRound.id,
        capability: 'GENERATE_STACK',
        protocolVersion: task.envelope.protocolVersion,
        baseSha: task.envelope.baseSha,
        originalHeadSha: task.envelope.originalHeadSha,
        classificationPolicyRef: task.envelope.classificationPolicyRef,
        taskSchemaRef: task.envelope.schemaReferences.task,
        resultSchemaRef: task.envelope.schemaReferences.result,
        manifestSchemaRef: task.envelope.schemaReferences.manifest,
        tokenDigest: task.tokenDigest,
        creationIdempotencyKey,
        creationRequestSha256: requestSha256,
        state: databaseTaskState(task.state),
        createdBy: task.createdBy,
        expiresAt: new Date(task.envelope.expiresAt),
        createdAt: new Date(task.createdAt),
      },
    }),
    prisma.backgroundJob.upsert({
      where: {
        kind_idempotencyKey: {
          kind: backgroundJobKind,
          idempotencyKey: task.envelope.taskId,
        },
      },
      update: {},
      create: {
        repositoryId: repository.id,
        kind: backgroundJobKind,
        state: 'QUEUED',
        payload: {
          protocolVersion: task.envelope.protocolVersion,
          taskId: task.envelope.taskId,
          reviewRoundId: reviewRound.id,
          baseSha: task.envelope.baseSha,
          originalHeadSha: task.envelope.originalHeadSha,
        },
        idempotencyKey: task.envelope.taskId,
        correlationId: task.envelope.taskId,
      },
    }),
  ])
  return reviewRound.id
}

async function persistAttempt(
  task: AgentTaskRecord,
  attempt: AgentResultAttemptRecord,
) {
  const databaseTask = await prisma.agentTask.findUnique({where: {id: task.envelope.taskId}})
  if (!databaseTask) throw new Error('The durable Agent Task does not exist.')
  const storedAttempt = await readValidationAttempt(attempt.attemptId)
  if (!storedAttempt) return
  const objectKey = `reviewstack/attempts/${attempt.attemptId}/bundle.reviewstack`
  const artifactId = `artifact_${attempt.attemptId}`
  const resultAttemptId = `agent_result_${attempt.attemptId}`
  const diagnosticDetails = storedAttempt.diagnostic?.details as Prisma.InputJsonValue | undefined

  await prisma.$transaction([
    prisma.artifact.upsert({
      where: {id: artifactId},
      update: {
        state: storedAttempt.state === 'verified' ? 'READY' : storedAttempt.state === 'invalid' ? 'REJECTED' : 'QUARANTINED',
      },
      create: {
        id: artifactId,
        repositoryId: databaseTask.repositoryId,
        objectKey,
        checksum: storedAttempt.bundleSha256,
        mediaType: 'application/zip',
        byteLength: BigInt(storedAttempt.byteLength),
        state: storedAttempt.state === 'verified' ? 'READY' : storedAttempt.state === 'invalid' ? 'REJECTED' : 'QUARANTINED',
      },
    }),
    prisma.reviewStackValidationAttempt.upsert({
      where: {id: attempt.attemptId},
      update: {
        state: databaseAttemptState(storedAttempt.state),
        diagnosticCode: storedAttempt.diagnostic?.code,
        diagnosticMessage: storedAttempt.diagnostic?.message,
        diagnosticDetails,
        completedAt: ['verified', 'invalid'].includes(storedAttempt.state)
          ? new Date(storedAttempt.updatedAt)
          : undefined,
      },
      create: {
        id: attempt.attemptId,
        repositoryId: databaseTask.repositoryId,
        reviewRoundId: databaseTask.reviewRoundId,
        bundleArtifactId: artifactId,
        bundleChecksum: storedAttempt.bundleSha256,
        idempotencyKey: `${task.envelope.taskId}:${attempt.attemptId}`,
        state: databaseAttemptState(storedAttempt.state),
        diagnosticCode: storedAttempt.diagnostic?.code,
        diagnosticMessage: storedAttempt.diagnostic?.message,
        diagnosticDetails,
        createdAt: new Date(storedAttempt.createdAt),
        completedAt: ['verified', 'invalid'].includes(storedAttempt.state)
          ? new Date(storedAttempt.updatedAt)
          : undefined,
      },
    }),
    prisma.agentResultAttempt.upsert({
      where: {id: resultAttemptId},
      update: {
        state: databaseAttemptState(storedAttempt.state),
        validationAttemptId: attempt.attemptId,
        diagnosticCode: storedAttempt.diagnostic?.code,
        diagnosticMessage: storedAttempt.diagnostic?.message,
        diagnosticDetails,
        completedAt: attempt.completedAt ? new Date(attempt.completedAt) : undefined,
      },
      create: {
        id: resultAttemptId,
        taskId: task.envelope.taskId,
        repositoryId: databaseTask.repositoryId,
        resultArtifactId: artifactId,
        validationAttemptId: attempt.attemptId,
        idempotencyKey: attempt.idempotencyKey,
        bundleSha256: attempt.bundleSha256,
        protocolVersion: task.envelope.protocolVersion,
        state: databaseAttemptState(storedAttempt.state),
        diagnosticCode: storedAttempt.diagnostic?.code,
        diagnosticMessage: storedAttempt.diagnostic?.message,
        diagnosticDetails,
        submittedAt: new Date(attempt.submittedAt),
        completedAt: attempt.completedAt ? new Date(attempt.completedAt) : undefined,
      },
    }),
  ])

  if (storedAttempt.state !== 'verified') return
  const [result, workspace] = await Promise.all([
    readVerifiedAgentResult(attempt.attemptId),
    readVerifiedWorkspace(attempt.attemptId),
  ])
  if (!result || !workspace || !storedAttempt.finalTreeSha) return

  const latest = await prisma.stackRevision.aggregate({
    where: {reviewRoundId: databaseTask.reviewRoundId},
    _max: {revisionNumber: true},
  })
  await prisma.$transaction([
    prisma.stackRevision.upsert({
      where: {taskId: task.envelope.taskId},
      update: {},
      create: {
        id: attempt.attemptId,
        reviewRoundId: databaseTask.reviewRoundId,
        revisionNumber: (latest._max.revisionNumber ?? 0) + 1,
        title: result.stack.title,
        summary: result.stack.summary,
        generator: result.generator.name,
        generatorVersion: result.generator.version,
        protocolVersion: result.protocolVersion,
        taskId: task.envelope.taskId,
        state: 'VERIFIED',
        finalTreeSha: storedAttempt.finalTreeSha,
        validationAttemptId: attempt.attemptId,
        publishedAt: new Date(storedAttempt.updatedAt),
        commits: {
          create: result.stack.commits.map((commit) => ({
            id: `${attempt.attemptId}:${commit.id}`,
            stableKey: commit.id,
            sequence: commit.sequence,
            title: commit.title,
            purpose: commit.purpose,
            orderingReason: commit.orderingReason,
            level: databaseReviewLevel(commit.reviewLevel),
            classificationReason: commit.classificationReason,
            risk: commit.risk,
            dependencies: commit.dependencies,
            reviewQuestions: commit.reviewQuestions,
            readerGuide: jsonInput(commit.readerGuide),
            fileGuides: jsonInput(commit.fileGuides),
            assumptions: commit.assumptions,
            confidence: commit.confidence,
            treeSha: workspace.activeStack.commits.find((item) => item.id === commit.id)?.treeSha,
          })),
        },
      },
    }),
    prisma.agentResultAttempt.update({
      where: {id: resultAttemptId},
      data: {state: 'VERIFIED', completedAt: new Date(storedAttempt.updatedAt)},
    }),
    prisma.agentTask.update({
      where: {id: task.envelope.taskId},
      data: {
        state: 'SUCCEEDED',
        completedAt: new Date(storedAttempt.updatedAt),
      },
    }),
    prisma.backgroundJob.updateMany({
      where: {kind: backgroundJobKind, idempotencyKey: task.envelope.taskId},
      data: {state: 'COMPLETED'},
    }),
  ])
}

export async function persistAgentTaskProgress(task: AgentTaskRecord) {
  if (!durableReviewStackPersistenceEnabled()) return
  const persistedTask = await prisma.agentTask.findUnique({
    where: {id: task.envelope.taskId},
    select: {
      id: true,
      state: true,
      publishedRevision: {select: {id: true}},
    },
  })
  if (!persistedTask) return
  if (persistedTask.publishedRevision && task.state === 'succeeded') {
    if (persistedTask.state !== 'SUCCEEDED') {
      await prisma.agentTask.update({
        where: {id: task.envelope.taskId},
        data: {state: 'SUCCEEDED', completedAt: new Date()},
      })
    }
    return
  }
  for (const attempt of task.attempts) await persistAttempt(task, attempt)
  await prisma.agentTask.update({
    where: {id: task.envelope.taskId},
    data: {
      state: databaseTaskState(task.state),
      completedAt: task.state === 'succeeded' ? new Date() : undefined,
    },
  })
}

function revisionSummary(
  revision: {
    id: string
    taskId: string | null
    reviewRoundId: string
    revisionNumber: number
    title: string
    generator: string
    generatorVersion: string
    publishedAt: Date | null
    createdAt: Date
    commits: Array<{level: 'HIGH' | 'LOW' | 'UNCERTAIN'}>
  } | null,
): StackRevisionSummary | undefined {
  if (!revision?.taskId) return undefined
  return {
    id: revision.id,
    taskId: revision.taskId,
    reviewRoundId: revision.reviewRoundId,
    revisionNumber: revision.revisionNumber,
    title: revision.title,
    generator: {name: revision.generator, version: revision.generatorVersion},
    unitCount: revision.commits.length,
    highCount: revision.commits.filter((commit) => commit.level === 'HIGH').length,
    lowCount: revision.commits.filter((commit) => commit.level === 'LOW').length,
    uncertainCount: revision.commits.filter((commit) => commit.level === 'UNCERTAIN').length,
    publishedAt: (revision.publishedAt ?? revision.createdAt).toISOString(),
    state: 'verified',
  }
}

export async function readPersistedAgentTask(taskId: string): Promise<{
  task: AgentTaskRecord
  revision?: StackRevisionSummary
  activeStack?: ActiveStackSelection
} | null> {
  if (!durableReviewStackPersistenceEnabled()) return null
  const stored = await prisma.agentTask.findUnique({
    where: {id: taskId},
    include: {
      repository: true,
      pullRequest: true,
      resultAttempts: {
        orderBy: {submittedAt: 'asc'},
        include: {
          validationAttempt: {include: {publishedStack: {include: {commits: true}}}},
        },
      },
      publishedRevision: {include: {commits: true}},
      reviewRound: {include: {activeStack: true}},
    },
  })
  if (!stored || stored.capability !== 'GENERATE_STACK') return null
  const revision = revisionSummary(stored.publishedRevision)
  const attempts: AgentResultAttemptRecord[] = stored.resultAttempts.flatMap((attempt) => {
    if (!attempt.validationAttemptId) return []
    const diagnostic = restoreDiagnostic(
      attempt.diagnosticCode,
      attempt.diagnosticMessage,
      attempt.diagnosticDetails,
    )
    return [{
      attemptId: attempt.validationAttemptId,
      idempotencyKey: attempt.idempotencyKey,
      bundleSha256: attempt.bundleSha256,
      submittedAt: attempt.submittedAt.toISOString(),
      state: attemptState(attempt.state),
      ...(attempt.completedAt ? {completedAt: attempt.completedAt.toISOString()} : {}),
      ...(attempt.validationAttempt?.publishedStack?.id
        ? {publishedStackRevisionId: attempt.validationAttempt.publishedStack.id}
        : {}),
      ...(diagnostic ? {diagnostic} : {}),
    }]
  })
  const task: AgentTaskRecord = {
    envelope: {
      protocolVersion: '1.0',
      taskId: stored.id,
      capability: 'generate_stack',
      repository: {owner: stored.repository.owner, name: stored.repository.name},
      pullRequestNumber: stored.pullRequest.githubNumber,
      reviewRoundId: stored.reviewRoundId,
      baseSha: stored.baseSha,
      originalHeadSha: stored.originalHeadSha,
      classificationPolicyRef: stored.classificationPolicyRef,
      schemaReferences: {
        task: stored.taskSchemaRef,
        result: stored.resultSchemaRef,
        manifest: stored.manifestSchemaRef,
      },
      resultArchive: {mediaType: 'application/zip', format: 'zip', fileExtension: '.reviewstack'},
      expiresAt: stored.expiresAt.toISOString(),
    },
    createdBy: stored.createdBy,
    createdAt: stored.createdAt.toISOString(),
    tokenDigest: stored.tokenDigest,
    state: revision ? 'succeeded' : taskState(stored.state),
    attempts,
    ...(revision ? {publishedStackRevisionId: revision.id} : {}),
  }
  const active = stored.reviewRound.activeStack
  return {
    task,
    ...(revision ? {revision} : {}),
    ...(active ? {
      activeStack: {
        reviewRoundId: active.reviewRoundId,
        stackRevisionId: active.stackRevisionId,
        version: active.version,
        selectedBy: active.selectedBy,
        selectedAt: active.selectedAt.toISOString(),
      },
    } : {}),
  }
}

export async function hydratePersistedAgentTask(
  store: InMemoryAgentTaskStore,
  taskId: string,
) {
  const persisted = await readPersistedAgentTask(taskId)
  if (!persisted) return null
  const task = store.restoreTask(persisted.task)
  if (persisted.revision) store.restoreRevision(persisted.revision)
  if (persisted.activeStack) store.restoreActiveStack(persisted.activeStack)
  return task
}

export async function hydratePersistedReviewRound(
  store: InMemoryAgentTaskStore,
  reviewRoundId: string,
) {
  if (!durableReviewStackPersistenceEnabled()) return 0
  const tasks = await prisma.agentTask.findMany({
    where: {reviewRoundId},
    select: {id: true},
    orderBy: {createdAt: 'asc'},
  })
  for (const task of tasks) await hydratePersistedAgentTask(store, task.id)
  return tasks.length
}

export async function persistActiveStackSelection(
  selection: ActiveStackSelection,
  idempotencyKey: string,
) {
  if (!durableReviewStackPersistenceEnabled()) return
  await prisma.$transaction(async (transaction) => {
    const revision = await transaction.stackRevision.findUnique({
      where: {id: selection.stackRevisionId},
    })
    if (
      !revision ||
      revision.reviewRoundId !== selection.reviewRoundId ||
      revision.state !== 'VERIFIED'
    ) {
      throw new Error('Only a verified Stack Revision from this Review Round can become active.')
    }
    const replay = await transaction.stackActivationEvent.findUnique({
      where: {
        reviewRoundId_idempotencyKey: {
          reviewRoundId: selection.reviewRoundId,
          idempotencyKey,
        },
      },
    })
    if (replay) return
    const current = await transaction.activeStack.findUnique({
      where: {reviewRoundId: selection.reviewRoundId},
    })
    const expectedVersion = current?.version ?? 0
    if (selection.version !== expectedVersion + 1) {
      throw new Error('The durable Active Stack version changed before activation completed.')
    }
    await transaction.activeStack.upsert({
      where: {reviewRoundId: selection.reviewRoundId},
      update: {
        stackRevisionId: selection.stackRevisionId,
        selectedBy: selection.selectedBy,
        selectedAt: new Date(selection.selectedAt),
        version: selection.version,
      },
      create: {
        reviewRoundId: selection.reviewRoundId,
        stackRevisionId: selection.stackRevisionId,
        selectedBy: selection.selectedBy,
        selectedAt: new Date(selection.selectedAt),
        version: selection.version,
      },
    })
    await transaction.stackActivationEvent.create({
      data: {
        reviewRoundId: selection.reviewRoundId,
        stackRevisionId: selection.stackRevisionId,
        previousStackRevisionId: current?.stackRevisionId,
        selectedBy: selection.selectedBy,
        expectedVersion,
        activatedVersion: selection.version,
        idempotencyKey,
        activatedAt: new Date(selection.selectedAt),
      },
    })
  }, {maxWait: 10_000, timeout: 20_000})
}

export async function readPersistedReviewStackWorkspace(stackRevisionId: string) {
  if (!durableReviewStackPersistenceEnabled()) return null
  const revision = await prisma.stackRevision.findUnique({
    where: {id: stackRevisionId},
    include: {validationAttempt: {include: {bundleArtifact: true}}},
  })
  if (
    !revision ||
    revision.state !== 'VERIFIED' ||
    !revision.validationAttempt ||
    revision.validationAttempt.state !== 'VERIFIED' ||
    revision.validationAttempt.bundleArtifact.state !== 'READY'
  ) return null
  return readVerifiedWorkspace(revision.validationAttempt.id)
}

export async function ensurePersistedVerifiedArtifactStack(attemptId: string) {
  if (!durableReviewStackPersistenceEnabled()) return null
  const existing = await prisma.stackRevision.findUnique({
    where: {id: attemptId},
    include: {reviewRound: {include: {activeStack: true}}},
  })
  if (existing) {
    if (!existing.reviewRound.activeStack) {
      await persistActiveStackSelection({
        reviewRoundId: existing.reviewRoundId,
        stackRevisionId: existing.id,
        version: 1,
        selectedBy: 'system:verified-stack',
        selectedAt: new Date().toISOString(),
      }, `auto-activate:${attemptId}`)
      return {
        stackRevisionId: existing.id,
        reviewRoundId: existing.reviewRoundId,
        isActive: true,
        activeVersion: 1,
      }
    }
    return {
      stackRevisionId: existing.id,
      reviewRoundId: existing.reviewRoundId,
      isActive: existing.reviewRound.activeStack?.stackRevisionId === existing.id,
      activeVersion: existing.reviewRound.activeStack?.version ?? 0,
    }
  }

  const [attempt, result, workspace] = await Promise.all([
    readValidationAttempt(attemptId),
    readVerifiedAgentResult(attemptId),
    readVerifiedWorkspace(attemptId),
  ])
  if (
    !attempt ||
    attempt.state !== 'verified' ||
    !attempt.target ||
    !attempt.finalTreeSha ||
    !result ||
    !workspace
  ) return null
  const [owner, name, extra] = attempt.target.repository.split('/')
  if (!owner || !name || extra) return null
  const repository = await prisma.repository.findUnique({
    where: {owner_name: {owner, name}},
    include: {
      pullRequests: {
        where: {githubNumber: attempt.target.pullRequestNumber},
        take: 1,
      },
    },
  })
  const pullRequest = repository?.pullRequests[0]
  if (!repository || !pullRequest) return null
  const reviewRound = await prisma.reviewRound.upsert({
    where: {
      pullRequestId_baseSha_originalHeadSha: {
        pullRequestId: pullRequest.id,
        baseSha: attempt.target.baseSha,
        originalHeadSha: attempt.target.originalHeadSha,
      },
    },
    update: {},
    create: {
      pullRequestId: pullRequest.id,
      baseSha: attempt.target.baseSha,
      originalHeadSha: attempt.target.originalHeadSha,
    },
  })
  const artifactId = `artifact_${attemptId}`
  await prisma.$transaction([
    prisma.artifact.upsert({
      where: {id: artifactId},
      update: {state: 'READY'},
      create: {
        id: artifactId,
        repositoryId: repository.id,
        objectKey: `reviewstack/attempts/${attemptId}/bundle.reviewstack`,
        checksum: attempt.bundleSha256,
        mediaType: 'application/zip',
        byteLength: BigInt(attempt.byteLength),
        state: 'READY',
      },
    }),
    prisma.reviewStackValidationAttempt.upsert({
      where: {id: attemptId},
      update: {state: 'VERIFIED', completedAt: new Date(attempt.updatedAt)},
      create: {
        id: attemptId,
        repositoryId: repository.id,
        reviewRoundId: reviewRound.id,
        bundleArtifactId: artifactId,
        bundleChecksum: attempt.bundleSha256,
        protocolVersion: result.protocolVersion,
        idempotencyKey: `artifact-import:${attemptId}`,
        state: 'VERIFIED',
        createdAt: new Date(attempt.createdAt),
        completedAt: new Date(attempt.updatedAt),
      },
    }),
  ])
  const latest = await prisma.stackRevision.aggregate({
    where: {reviewRoundId: reviewRound.id},
    _max: {revisionNumber: true},
  })
  const revision = await prisma.stackRevision.create({
    data: {
      id: attemptId,
      reviewRoundId: reviewRound.id,
      revisionNumber: (latest._max.revisionNumber ?? 0) + 1,
      title: result.stack.title,
      summary: result.stack.summary,
      generator: result.generator.name,
      generatorVersion: result.generator.version,
      protocolVersion: result.protocolVersion,
      state: 'VERIFIED',
      finalTreeSha: attempt.finalTreeSha,
      validationAttemptId: attemptId,
      publishedAt: new Date(attempt.updatedAt),
      commits: {
        create: result.stack.commits.map((commit) => ({
          id: `${attemptId}:${commit.id}`,
          stableKey: commit.id,
          sequence: commit.sequence,
          title: commit.title,
          purpose: commit.purpose,
          orderingReason: commit.orderingReason,
          level: databaseReviewLevel(commit.reviewLevel),
          classificationReason: commit.classificationReason,
          risk: commit.risk,
          dependencies: commit.dependencies,
          reviewQuestions: commit.reviewQuestions,
          readerGuide: jsonInput(commit.readerGuide),
          fileGuides: jsonInput(commit.fileGuides),
          assumptions: commit.assumptions,
          confidence: commit.confidence,
          treeSha: workspace.activeStack.commits.find((item) => item.id === commit.id)?.treeSha,
        })),
      },
    },
    include: {reviewRound: {include: {activeStack: true}}},
  })
  const activeVersion = (revision.reviewRound.activeStack?.version ?? 0) + 1
  await persistActiveStackSelection({
    reviewRoundId: revision.reviewRoundId,
    stackRevisionId: revision.id,
    version: activeVersion,
    selectedBy: 'system:verified-stack',
    selectedAt: new Date().toISOString(),
  }, `auto-activate:${attemptId}`)
  return {
    stackRevisionId: revision.id,
    reviewRoundId: revision.reviewRoundId,
    isActive: true,
    activeVersion,
  }
}
