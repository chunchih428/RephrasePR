import {HostedGenerationError} from './errors'
import type {HostedStackPlan, HostedStackPlanCommit} from './types'

const idPattern = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/

function boundedText(value: unknown, maximum: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= maximum
}

function stringList(value: unknown, maximum: number, itemMaximum: number): value is string[] {
  return Array.isArray(value) && value.length <= maximum && value.every(
    (item) => boundedText(item, itemMaximum),
  )
}

function validCommit(value: unknown): value is HostedStackPlanCommit {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const commit = value as Record<string, unknown>
  return (
    Object.keys(commit).every((key) => [
      'id', 'title', 'purpose', 'orderingReason', 'reviewLevel', 'classificationReason',
      'risk', 'dependencies', 'reviewQuestions', 'confidence', 'assumptions', 'files',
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
    typeof commit.confidence === 'number' && Number.isFinite(commit.confidence) &&
    commit.confidence >= 0 && commit.confidence <= 1 &&
    stringList(commit.assumptions, 20, 500) &&
    stringList(commit.files, 10_000, 4096) && commit.files.length > 0
  )
}

export function validateHostedStackPlan(
  value: unknown,
  changedFiles: readonly string[],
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

  const expectedFiles = new Set(changedFiles)
  const assignedFiles = new Set<string>()
  const seenIds = new Set<string>()
  for (const commit of plan.commits as HostedStackPlanCommit[]) {
    if (seenIds.has(commit.id)) throwInvalid('Gemini returned duplicate Rephrased Commit IDs.')
    for (const dependency of commit.dependencies) {
      if (!seenIds.has(dependency)) {
        throwInvalid('A Gemini dependency does not refer to an earlier Rephrased Commit.')
      }
    }
    for (const file of commit.files) {
      if (!expectedFiles.has(file) || assignedFiles.has(file)) {
        throwInvalid('Gemini returned an unknown or duplicate changed file.')
      }
      assignedFiles.add(file)
    }
    seenIds.add(commit.id)
  }
  if (assignedFiles.size !== expectedFiles.size) {
    throwInvalid('Gemini did not assign every changed file exactly once.')
  }
  return plan as unknown as HostedStackPlan
}

function throwInvalid(message = 'Gemini returned a Review Stack plan that does not match the required schema.'): never {
  throw new HostedGenerationError({code: 'PROVIDER_OUTPUT_INVALID', message})
}
