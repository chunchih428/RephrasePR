import {HostedGenerationError} from './errors'
import type {HostedSourceSegment, HostedStackPlan, HostedStackPlanCommit} from './types'

const idPattern = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/
type HostedStackPlanCommitInput = Omit<HostedStackPlanCommit, 'files'>

function boundedText(value: unknown, maximum: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= maximum
}

function stringList(value: unknown, maximum: number, itemMaximum: number): value is string[] {
  return Array.isArray(value) && value.length <= maximum && value.every(
    (item) => boundedText(item, itemMaximum),
  )
}

const nonEnglishScriptPattern = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u

function englishGuideText(value: unknown, maximum: number): value is string {
  return boundedText(value, maximum) && !nonEnglishScriptPattern.test(value)
}

function validReaderGuide(value: unknown) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const guide = value as Record<string, unknown>
  return (
    Object.keys(guide).every((key) => ['summary', 'whyItMatters', 'concepts'].includes(key)) &&
    englishGuideText(guide.summary, 6000) &&
    (guide.whyItMatters === undefined || englishGuideText(guide.whyItMatters, 4000)) &&
    Array.isArray(guide.concepts) && guide.concepts.length <= 12 &&
    guide.concepts.every((value) => {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
      const concept = value as Record<string, unknown>
      return Object.keys(concept).every((key) => ['term', 'explanation'].includes(key)) &&
        englishGuideText(concept.term, 120) && englishGuideText(concept.explanation, 1000)
    })
  )
}

const genericGuideLabel = /^(?:core patch file|implementation file|test file|supporting change|start here)$/i

function validFileGuide(value: unknown) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const guide = value as Record<string, unknown>
  return (
    Object.keys(guide).every((key) => [
      'path', 'summary', 'implementationDetails', 'reviewFocus',
    ].includes(key)) &&
    boundedText(guide.path, 4096) &&
    englishGuideText(guide.summary, 8000) && !genericGuideLabel.test(guide.summary.trim()) &&
    Array.isArray(guide.implementationDetails) &&
    guide.implementationDetails.length > 0 && guide.implementationDetails.length <= 64 &&
    guide.implementationDetails.every((value) => {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
      const detail = value as Record<string, unknown>
      return Object.keys(detail).every((key) => ['subject', 'explanation'].includes(key)) &&
        englishGuideText(detail.subject, 300) && !genericGuideLabel.test(detail.subject.trim()) &&
        englishGuideText(detail.explanation, 4000)
    }) &&
    Array.isArray(guide.reviewFocus) && guide.reviewFocus.length <= 8 &&
    guide.reviewFocus.every((item) => englishGuideText(item, 1000))
  )
}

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

function validCommit(value: unknown): value is HostedStackPlanCommitInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const commit = value as Record<string, unknown>
  return (
    Object.keys(commit).every((key) => [
      'id', 'title', 'purpose', 'orderingReason', 'reviewLevel', 'classificationReason',
      'risk', 'dependencies', 'reviewQuestions', 'readerGuide', 'fileGuides',
      'confidence', 'assumptions', 'segments',
    ].includes(key)) &&
    typeof commit.id === 'string' && idPattern.test(commit.id) &&
    boundedText(commit.title, 200) &&
    boundedText(commit.purpose, 2000) &&
    boundedText(commit.orderingReason, 2000) &&
    ['high', 'low', 'uncertain'].includes(String(commit.reviewLevel)) &&
    boundedText(commit.classificationReason, 2000) &&
    ['low', 'medium', 'high'].includes(String(commit.risk)) &&
    stringList(commit.dependencies, 32, 128) &&
    stringList(commit.reviewQuestions, 3, 500) &&
    validReaderGuide(commit.readerGuide) &&
    Array.isArray(commit.fileGuides) && commit.fileGuides.length <= 10_000 &&
    commit.fileGuides.every(validFileGuide) &&
    typeof commit.confidence === 'number' && Number.isFinite(commit.confidence) &&
    commit.confidence >= 0 && commit.confidence <= 1 &&
    stringList(commit.assumptions, 20, 500) &&
    stringList(commit.segments, 10_000, 128) && commit.segments.length > 0
  )
}

export function validateHostedStackPlan(
  value: unknown,
  sourceSegments: readonly HostedSourceSegment[],
  options: {readonly enforceGuideDepth?: boolean} = {},
): HostedStackPlan {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throwInvalid()
  }
  const plan = value as Record<string, unknown>
  if (
    !Object.keys(plan).every((key) => ['title', 'summary', 'commits'].includes(key)) ||
    !boundedText(plan.title, 200) ||
    !boundedText(plan.summary, 4000) ||
    !Array.isArray(plan.commits) ||
    plan.commits.length < 1 ||
    plan.commits.length > 32 ||
    !plan.commits.every(validCommit)
  ) throwInvalid()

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
