import {HostedGenerationError} from './errors'
import type {HostedSourceSegment, HostedStackPlan, HostedStackPlanCommit} from './types'
import {assertHostedPlanSchema} from './plan-schema'

type HostedStackPlanCommitInput = Omit<HostedStackPlanCommit, 'files'>

function fileGuideInformationLength(guide: HostedStackPlanCommitInput['fileGuides'][number]) {
  return guide.summary.length + guide.implementationDetails.reduce(
    (length, detail) => length + detail.subject.length + detail.explanation.length,
    0,
  )
}

function minimumFileGuideLength(changedLines: number, segmentCount: number) {
  return Math.min(6000, 240 + changedLines * 6 + segmentCount * 120)
}

export interface HostedFileGuideDepthDeficit {
  readonly commitId: string
  readonly path: string
  readonly informationLength: number
  readonly requiredLength: number
}

export class HostedFileGuideDepthError extends HostedGenerationError {
  constructor(readonly deficits: readonly HostedFileGuideDepthDeficit[]) {
    const [first] = deficits
    const additional = deficits.length > 1
      ? ` ${deficits.length - 1} additional file guide(s) are also underspecified.`
      : ''
    super({
      code: 'PROVIDER_OUTPUT_INVALID',
      message: `Gemini returned an underspecified file guide for ${first.path}; ` +
        `it contains ${first.informationLength} explanatory characters but requires at least ` +
        `${first.requiredLength} for its assigned change segments.${additional}`,
    })
    this.name = 'HostedFileGuideDepthError'
  }
}

export interface HostedSegmentAssignmentIssue {
  readonly unknown: readonly string[]
  readonly duplicate: readonly string[]
  readonly missing: readonly string[]
}

export class HostedSegmentAssignmentError extends HostedGenerationError {
  constructor(readonly issue: HostedSegmentAssignmentIssue) {
    super({
      code: 'PROVIDER_OUTPUT_INVALID',
      message: 'Gemini returned an unknown or duplicate change segment.',
    })
    this.name = 'HostedSegmentAssignmentError'
  }
}

export interface HostedFileGuideCoverageIssue {
  readonly commitId: string
  readonly expectedFiles: readonly string[]
  readonly actualFiles: readonly string[]
}

export class HostedFileGuideCoverageError extends HostedGenerationError {
  constructor(readonly issues: readonly HostedFileGuideCoverageIssue[]) {
    super({
      code: 'PROVIDER_OUTPUT_INVALID',
      message: 'Gemini fileGuides must cover every file in their Rephrased Commit exactly once.',
    })
    this.name = 'HostedFileGuideCoverageError'
  }
}


export function validateHostedStackPlan(
  value: unknown,
  sourceSegments: readonly HostedSourceSegment[],
  options: {readonly enforceGuideDepth?: boolean} = {},
): HostedStackPlan {
  assertHostedPlanSchema(value)
  const plan = value as {title: string; summary: string; commits: HostedStackPlanCommitInput[]}

  const segmentById = new Map(sourceSegments.map((segment) => [segment.id, segment]))
  const seenIds = new Set<string>()
  const normalizedCommits: HostedStackPlanCommit[] = []
  const guideDepthDeficits: HostedFileGuideDepthDeficit[] = []
  const fileGuideCoverageIssues: HostedFileGuideCoverageIssue[] = []
  const commits = plan.commits as HostedStackPlanCommitInput[]
  const segmentAssignments = new Map<string, string[]>()
  const unknownSegments = new Set<string>()
  for (const commit of commits) {
    if (seenIds.has(commit.id)) throwInvalid('Gemini returned duplicate Rephrased Commit IDs.')
    for (const dependency of commit.dependencies) {
      if (!seenIds.has(dependency)) {
        throwInvalid('A Gemini dependency does not refer to an earlier Rephrased Commit.')
      }
    }
    for (const segmentId of commit.segments) {
      if (!segmentById.has(segmentId)) unknownSegments.add(segmentId)
      else segmentAssignments.set(segmentId, [
        ...(segmentAssignments.get(segmentId) ?? []),
        commit.id,
      ])
    }
    seenIds.add(commit.id)
  }
  const duplicateSegments = [...segmentAssignments]
    .filter(([, commitIds]) => commitIds.length > 1)
    .map(([segmentId]) => segmentId)
  const missingSegments = [...segmentById.keys()]
    .filter((segmentId) => !segmentAssignments.has(segmentId))
  if (unknownSegments.size > 0 || duplicateSegments.length > 0 || missingSegments.length > 0) {
    throw new HostedSegmentAssignmentError({
      unknown: [...unknownSegments],
      duplicate: duplicateSegments,
      missing: missingSegments,
    })
  }

  for (const commit of commits) {
    const declaredFiles = new Set(commit.segments.map((segmentId) => segmentById.get(segmentId)!.path))
    const guidedFiles = commit.fileGuides.map((guide) => guide.path)
    if (
      guidedFiles.length !== declaredFiles.size ||
      new Set(guidedFiles).size !== guidedFiles.length ||
      guidedFiles.some((file) => !declaredFiles.has(file))
    ) {
      fileGuideCoverageIssues.push({
        commitId: commit.id,
        expectedFiles: [...declaredFiles],
        actualFiles: guidedFiles,
      })
      normalizedCommits.push({...commit, files: guidedFiles})
      continue
    }
    for (const guide of commit.fileGuides) {
      const fileSegments = commit.segments
        .map((segmentId) => segmentById.get(segmentId)!)
        .filter((segment) => segment.path === guide.path)
      const changedLines = fileSegments.reduce(
        (total, segment) => total + segment.additions + segment.deletions,
        0,
      )
      const requiredLength = minimumFileGuideLength(changedLines, fileSegments.length)
      const informationLength = fileGuideInformationLength(guide)
      if (informationLength < requiredLength) {
        guideDepthDeficits.push({
          commitId: commit.id,
          path: guide.path,
          informationLength,
          requiredLength,
        })
      }
    }
    normalizedCommits.push({...commit, files: guidedFiles})
  }
  if (fileGuideCoverageIssues.length > 0) {
    throw new HostedFileGuideCoverageError(fileGuideCoverageIssues)
  }
  if (guideDepthDeficits.length > 0 && options.enforceGuideDepth !== false) {
    throw new HostedFileGuideDepthError(guideDepthDeficits)
  }
  return {
    title: plan.title as string,
    summary: plan.summary as string,
    commits: normalizedCommits,
  }
}

function throwInvalid(message = 'Gemini returned a Review Stack plan that does not match the required schema.'): never {
  throw new HostedGenerationError({code: 'PROVIDER_OUTPUT_INVALID', message})
}
