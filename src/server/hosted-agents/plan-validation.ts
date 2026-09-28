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
    englishGuideText(guide.summary, 600) &&
    (guide.whyItMatters === undefined || englishGuideText(guide.whyItMatters, 500)) &&
    Array.isArray(guide.concepts) && guide.concepts.length <= 3 &&
    guide.concepts.every((value) => {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
      const concept = value as Record<string, unknown>
      return Object.keys(concept).every((key) => ['term', 'explanation'].includes(key)) &&
        englishGuideText(concept.term, 80) && englishGuideText(concept.explanation, 300)
    })
  )
}

function validFileGuide(value: unknown) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const guide = value as Record<string, unknown>
  return (
    Object.keys(guide).every((key) => ['path', 'role', 'summary', 'reviewFocus'].includes(key)) &&
    boundedText(guide.path, 4096) &&
    (guide.role === undefined || englishGuideText(guide.role, 200)) &&
    (guide.summary === undefined || englishGuideText(guide.summary, 500)) &&
    Array.isArray(guide.reviewFocus) && guide.reviewFocus.length <= 3 &&
    guide.reviewFocus.every((item) => englishGuideText(item, 300))
  )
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
    Array.isArray(commit.fileGuides) && commit.fileGuides.length > 0 &&
    commit.fileGuides.length <= 10_000 && commit.fileGuides.every(validFileGuide) &&
    typeof commit.confidence === 'number' && Number.isFinite(commit.confidence) &&
    commit.confidence >= 0 && commit.confidence <= 1 &&
    stringList(commit.assumptions, 20, 500) &&
    stringList(commit.segments, 10_000, 128) && commit.segments.length > 0
  )
}

export function validateHostedStackPlan(
  value: unknown,
  sourceSegments: readonly HostedSourceSegment[],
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
  const assignedSegments = new Set<string>()
  const seenIds = new Set<string>()
  const normalizedCommits: HostedStackPlanCommit[] = []
  for (const commit of plan.commits as HostedStackPlanCommitInput[]) {
    if (seenIds.has(commit.id)) throwInvalid('Gemini returned duplicate Rephrased Commit IDs.')
    for (const dependency of commit.dependencies) {
      if (!seenIds.has(dependency)) {
        throwInvalid('A Gemini dependency does not refer to an earlier Rephrased Commit.')
      }
    }
    for (const segmentId of commit.segments) {
      if (!segmentById.has(segmentId) || assignedSegments.has(segmentId)) {
        throwInvalid('Gemini returned an unknown or duplicate change segment.')
      }
      assignedSegments.add(segmentId)
    }
    const declaredFiles = new Set(commit.segments.map((segmentId) => segmentById.get(segmentId)!.path))
    const guidedFiles = commit.fileGuides.map((guide) => guide.path)
    if (
      guidedFiles.length !== declaredFiles.size ||
      new Set(guidedFiles).size !== guidedFiles.length ||
      guidedFiles.some((file) => !declaredFiles.has(file))
    ) {
      throwInvalid('Gemini fileGuides must cover every file in their Rephrased Commit exactly once.')
    }
    normalizedCommits.push({...commit, files: guidedFiles})
    seenIds.add(commit.id)
  }
  if (assignedSegments.size !== segmentById.size) {
    throwInvalid('Gemini did not assign every change segment exactly once.')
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
