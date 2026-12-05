export type ReviewClassification = 'high' | 'low' | 'uncertain'
export type ReviewRisk = 'low' | 'medium' | 'high'

export interface ReviewRoutingUnit {
  id: string
  publishedClassification: ReviewClassification
  risk: ReviewRisk
  /** True only when comparison has established that a high-level dependency changed. */
  highLevelDependencyChanged?: boolean
}

export interface ClassificationOverride {
  id: string
  unitId: string
  fromClassification: ReviewClassification
  toClassification: ReviewClassification
  reason: string
  actorId: string
  /** Monotonic within one unit. Also identifies the routing version it creates. */
  sequence: number
  recordedAt: string
}

export interface EffectiveClassification {
  classification: ReviewClassification
  routingVersion: number
  source: 'published' | 'override'
  override: ClassificationOverride | null
}

export type ReviewRoute = 'senior' | 'agent'

export interface RoutingRequirement extends EffectiveClassification {
  route: ReviewRoute
}

export type HumanReviewStatus =
  | 'pending'
  | 'in_review'
  | 'approved'
  | 'changes_requested'

interface HumanReviewEventBase {
  id: string
  unitId: string
  actorId: string
  routingVersion: number
  sequence: number
  recordedAt: string
}

export type HumanReviewEvent =
  | (HumanReviewEventBase & {action: 'started' | 'approved' | 'reopened'})
  | (HumanReviewEventBase & {action: 'changes_requested'; reason: string})

export interface HumanReviewState {
  unitId: string
  actorId: string
  routingVersion: number
  status: HumanReviewStatus
  version: number
}

export type AgentCheckVerdict = 'passed' | 'warning' | 'failed' | 'escalated'

export type AgentIdentity =
  | {
      kind: 'registered'
      profileId: string
      profileVersion: string
    }
  | {
      kind: 'own-agent'
      name: string
      version?: string
    }

export interface AgentCheck {
  id: string
  unitId: string
  routingVersion: number
  verdict: AgentCheckVerdict
  agent: AgentIdentity
  /** Monotonic within one unit. */
  sequence: number
  completedAt: string
  supersedesCheckId: string | null
}

export type AgentCheckState =
  | {status: 'not_run'}
  | {status: 'running'; taskId: string}
  | {
      status: AgentCheckVerdict
      check: AgentCheck
    }

export type AgentCapability =
  | 'generate_stack'
  | 'update_stack'
  | 'check_low_level_commit'
  | 'generate_alternative_proposal'
  | 'prototype_staged_prs'

export interface AgentProfile {
  id: string
  displayName: string
  version: string
  enabled: boolean
  capabilities: readonly AgentCapability[]
  lastSuccessfulRunAt?: string
}

export type AgentSelection =
  | {kind: 'registered'; profileId: string}
  | {kind: 'own-agent'}

export type AgentSelectionOption =
  | {
      kind: 'registered'
      profile: AgentProfile
      isRepositoryDefault: boolean
    }
  | {
      kind: 'own-agent'
      label: 'Use my own agent'
    }

export interface AgentSelectionModel {
  options: AgentSelectionOption[]
  /** Deliberately null: ordering a default first must not initiate a check. */
  selected: null
}

export interface ReviewRoutingProgress {
  human: {
    approved: number
    required: number
    complete: boolean
  }
  senior: {
    approved: number
    required: number
    complete: boolean
  }
  agent: {
    passed: number
    required: number
    complete: boolean
  }
  humanEscalation: {
    outstanding: number
  }
  overallReady: boolean
}

export class ReviewRoutingInvariantError extends Error {
  constructor(
    public readonly code:
      | 'invalid_override_history'
      | 'invalid_human_review_history'
      | 'invalid_agent_check_history'
      | 'explicit_agent_selection_required'
      | 'incompatible_agent_selection',
    message: string,
  ) {
    super(message)
    this.name = 'ReviewRoutingInvariantError'
  }
}

function isPositiveSafeInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0
}

export function getEffectiveClassification(
  unit: ReviewRoutingUnit,
  overrides: readonly ClassificationOverride[],
): EffectiveClassification {
  const relevant = overrides
    .filter((override) => override.unitId === unit.id)
    .toSorted((left, right) => left.sequence - right.sequence)

  let classification = unit.publishedClassification
  let priorSequence = 0
  const ids = new Set<string>()

  for (const override of relevant) {
    if (
      ids.has(override.id) ||
      !isPositiveSafeInteger(override.sequence) ||
      override.sequence <= priorSequence ||
      override.reason.trim().length === 0 ||
      override.fromClassification !== classification ||
      override.toClassification === override.fromClassification
    ) {
      throw new ReviewRoutingInvariantError(
        'invalid_override_history',
        `Classification override history is invalid for unit ${unit.id}.`,
      )
    }

    ids.add(override.id)
    classification = override.toClassification
    priorSequence = override.sequence
  }

  const latest = relevant.at(-1) ?? null

  return {
    classification,
    routingVersion: latest?.sequence ?? 0,
    source: latest === null ? 'published' : 'override',
    override: latest,
  }
}

export function getRoutingRequirement(
  unit: ReviewRoutingUnit,
  overrides: readonly ClassificationOverride[],
): RoutingRequirement {
  const effective = getEffectiveClassification(unit, overrides)

  return {
    ...effective,
    route: effective.classification === 'low' ? 'agent' : 'senior',
  }
}

export function getHumanReviewState(
  events: readonly HumanReviewEvent[],
  target: {unitId: string; actorId: string; routingVersion: number},
): HumanReviewState {
  const relevant = events
    .filter(
      (event) =>
        event.unitId === target.unitId &&
        event.actorId === target.actorId &&
        event.routingVersion === target.routingVersion,
    )
    .toSorted((left, right) => left.sequence - right.sequence)

  let status: HumanReviewStatus = 'pending'
  let priorSequence = 0
  const ids = new Set<string>()

  for (const event of relevant) {
    const commonInvalid =
      ids.has(event.id) ||
      !isPositiveSafeInteger(event.sequence) ||
      event.sequence <= priorSequence

    const validTransition =
      (event.action === 'started' && status === 'pending') ||
      (event.action === 'approved' &&
        (status === 'pending' ||
          status === 'in_review' ||
          status === 'changes_requested')) ||
      (event.action === 'changes_requested' &&
        event.reason.trim().length > 0 &&
        (status === 'pending' || status === 'in_review' || status === 'approved')) ||
      (event.action === 'reopened' && status === 'approved')

    if (commonInvalid || !validTransition) {
      throw new ReviewRoutingInvariantError(
        'invalid_human_review_history',
        `Human review history is invalid for unit ${target.unitId}.`,
      )
    }

    ids.add(event.id)
    priorSequence = event.sequence

    switch (event.action) {
      case 'started':
      case 'reopened':
        status = 'in_review'
        break
      case 'approved':
        status = 'approved'
        break
      case 'changes_requested':
        status = 'changes_requested'
        break
    }
  }

  return {
    ...target,
    status,
    version: priorSequence,
  }
}

/**
 * Selects the single unsuperseded immutable result for a unit. A fork, broken
 * reference, or cross-unit reference is rejected instead of guessing by time.
 */
export function getCurrentAgentCheck(
  checks: readonly AgentCheck[],
  unitId: string,
): AgentCheck | null {
  const relevant = checks.filter((check) => check.unitId === unitId)
  if (relevant.length === 0) {
    return null
  }

  const allChecksById = new Map(checks.map((check) => [check.id, check]))
  const byId = new Map<string, AgentCheck>()
  const supersededIds = new Set<string>()

  for (const check of relevant) {
    if (
      byId.has(check.id) ||
      !isPositiveSafeInteger(check.sequence) ||
      check.routingVersion < 0 ||
      !Number.isSafeInteger(check.routingVersion)
    ) {
      throw new ReviewRoutingInvariantError(
        'invalid_agent_check_history',
        `Agent Check history is invalid for unit ${unitId}.`,
      )
    }
    byId.set(check.id, check)
  }

  for (const check of relevant) {
    if (check.supersedesCheckId === null) {
      continue
    }

    const prior = allChecksById.get(check.supersedesCheckId)
    if (
      prior === undefined ||
      prior.unitId !== unitId ||
      prior.sequence >= check.sequence ||
      supersededIds.has(prior.id)
    ) {
      throw new ReviewRoutingInvariantError(
        'invalid_agent_check_history',
        `Agent Check supersession is invalid for unit ${unitId}.`,
      )
    }
    supersededIds.add(prior.id)
  }

  const current = relevant.filter((check) => !supersededIds.has(check.id))
  if (current.length !== 1) {
    throw new ReviewRoutingInvariantError(
      'invalid_agent_check_history',
      `Agent Check history has no unique current result for unit ${unitId}.`,
    )
  }

  return current[0]
}

export function getAgentCheckState(
  checks: readonly AgentCheck[],
  target: {unitId: string; routingVersion: number},
  runningTaskId?: string,
): AgentCheckState {
  const current = getCurrentAgentCheck(checks, target.unitId)

  if (current !== null && current.routingVersion === target.routingVersion) {
    return {status: current.verdict, check: current}
  }
  if (runningTaskId !== undefined) {
    return {status: 'running', taskId: runningTaskId}
  }
  return {status: 'not_run'}
}

export function isSeniorScopeMember(
  unit: ReviewRoutingUnit,
  overrides: readonly ClassificationOverride[],
  checks: readonly AgentCheck[],
): boolean {
  const requirement = getRoutingRequirement(unit, overrides)
  const currentCheck = getCurrentAgentCheck(checks, unit.id)

  return (
    requirement.route === 'senior' ||
    unit.risk === 'high' ||
    unit.highLevelDependencyChanged === true ||
    (currentCheck?.routingVersion === requirement.routingVersion &&
      currentCheck.verdict === 'escalated')
  )
}

export function getReviewRoutingProgress(input: {
  units: readonly ReviewRoutingUnit[]
  overrides: readonly ClassificationOverride[]
  humanReviewEvents: readonly HumanReviewEvent[]
  agentChecks: readonly AgentCheck[]
  assignedSeniorId: string
}): ReviewRoutingProgress {
  let approvalRequired = 0
  let approvalRecorded = 0
  let seniorRequired = 0
  let seniorApproved = 0
  let agentRequired = 0
  let agentPassed = 0
  let outstandingEscalations = 0

  for (const unit of input.units) {
    const requirement = getRoutingRequirement(unit, input.overrides)
    approvalRequired += 1
    const state = getHumanReviewState(input.humanReviewEvents, {
      unitId: unit.id,
      actorId: input.assignedSeniorId,
      routingVersion: requirement.routingVersion,
    })
    if (state.status === 'approved') {
      approvalRecorded += 1
    }
    if (isSeniorScopeMember(unit, input.overrides, input.agentChecks)) {
      seniorRequired += 1
      if (state.status === 'approved') seniorApproved += 1
    }

    if (requirement.route === 'senior') {
      continue
    }

    agentRequired += 1
    const currentCheck = getCurrentAgentCheck(input.agentChecks, unit.id)
    if (currentCheck?.routingVersion !== requirement.routingVersion) {
      continue
    }

    if (currentCheck.verdict === 'passed') {
      agentPassed += 1
    } else if (state.status !== 'approved') {
      outstandingEscalations += 1
    }
  }

  const approvalComplete = approvalRequired > 0 && approvalRecorded === approvalRequired
  const agentComplete = agentPassed === agentRequired

  return {
    human: {
      approved: approvalRecorded,
      required: approvalRequired,
      complete: approvalComplete,
    },
    senior: {
      approved: seniorApproved,
      required: seniorRequired,
      complete: seniorApproved === seniorRequired,
    },
    agent: {
      passed: agentPassed,
      required: agentRequired,
      complete: agentComplete,
    },
    humanEscalation: {outstanding: outstandingEscalations},
    overallReady: approvalComplete,
  }
}

export function isAgentProfileCompatible(
  profile: AgentProfile,
  capability: AgentCapability,
): boolean {
  return profile.enabled && profile.capabilities.includes(capability)
}

export function buildAgentSelectionModel(
  profiles: readonly AgentProfile[],
  capability: AgentCapability,
  repositoryDefaultProfileId?: string,
): AgentSelectionModel {
  const registered: AgentSelectionOption[] = profiles
    .filter((profile) => isAgentProfileCompatible(profile, capability))
    .toSorted((left, right) => {
      const leftDefault = left.id === repositoryDefaultProfileId
      const rightDefault = right.id === repositoryDefaultProfileId
      if (leftDefault !== rightDefault) {
        return leftDefault ? -1 : 1
      }
      return (
        left.displayName.localeCompare(right.displayName) ||
        left.id.localeCompare(right.id)
      )
    })
    .map((profile) => ({
      kind: 'registered' as const,
      profile,
      isRepositoryDefault: profile.id === repositoryDefaultProfileId,
    }))

  return {
    options: [
      ...registered,
      {kind: 'own-agent', label: 'Use my own agent'},
    ],
    selected: null,
  }
}

export function resolveExplicitAgentSelection(
  selection: AgentSelection | null,
  model: AgentSelectionModel,
): AgentSelection {
  if (selection === null) {
    throw new ReviewRoutingInvariantError(
      'explicit_agent_selection_required',
      'An agent must be selected explicitly.',
    )
  }

  const compatible = model.options.some((option) =>
    selection.kind === 'own-agent'
      ? option.kind === 'own-agent'
      : option.kind === 'registered' && option.profile.id === selection.profileId,
  )

  if (!compatible) {
    throw new ReviewRoutingInvariantError(
      'incompatible_agent_selection',
      'The selected agent is not compatible with this task.',
    )
  }

  return selection
}
