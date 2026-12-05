import {describe, expect, it} from 'vitest'

import {
  buildAgentSelectionModel,
  getAgentCheckState,
  getCurrentAgentCheck,
  getEffectiveClassification,
  getHumanReviewState,
  getReviewRoutingProgress,
  getRoutingRequirement,
  isSeniorScopeMember,
  resolveExplicitAgentSelection,
  ReviewRoutingInvariantError,
  type AgentCheck,
  type AgentProfile,
  type ClassificationOverride,
  type HumanReviewEvent,
  type ReviewRoutingUnit,
} from './review-routing'

const highUnit: ReviewRoutingUnit = {
  id: 'high-1',
  publishedClassification: 'high',
  risk: 'medium',
}

const lowUnit: ReviewRoutingUnit = {
  id: 'low-1',
  publishedClassification: 'low',
  risk: 'low',
}

const agent = {
  kind: 'registered' as const,
  profileId: 'profile-1',
  profileVersion: '1.0.0',
}

function check(
  input: Partial<AgentCheck> & Pick<AgentCheck, 'id' | 'unitId' | 'verdict' | 'sequence'>,
): AgentCheck {
  return {
    routingVersion: 0,
    agent,
    completedAt: `2026-09-23T00:00:0${input.sequence}.000Z`,
    supersedesCheckId: null,
    ...input,
  }
}

function override(
  input: Partial<ClassificationOverride> &
    Pick<ClassificationOverride, 'id' | 'fromClassification' | 'toClassification' | 'sequence'>,
): ClassificationOverride {
  return {
    unitId: highUnit.id,
    reason: 'The implementation is mechanical after closer review.',
    actorId: 'senior-1',
    recordedAt: `2026-09-23T00:00:0${input.sequence}.000Z`,
    ...input,
  }
}

describe('effective classification and routing', () => {
  it('overlays the latest chained override without mutating the published value', () => {
    const overrides = [
      override({
        id: 'override-1',
        fromClassification: 'high',
        toClassification: 'low',
        sequence: 1,
      }),
      override({
        id: 'override-2',
        fromClassification: 'low',
        toClassification: 'uncertain',
        sequence: 2,
      }),
    ]

    expect(getEffectiveClassification(highUnit, overrides)).toEqual({
      classification: 'uncertain',
      routingVersion: 2,
      source: 'override',
      override: overrides[1],
    })
    expect(highUnit.publishedClassification).toBe('high')
    expect(getRoutingRequirement(highUnit, overrides).route).toBe('senior')
  })

  it('routes only effective low classifications to agents', () => {
    expect(getRoutingRequirement(lowUnit, [])).toMatchObject({
      classification: 'low',
      routingVersion: 0,
      route: 'agent',
    })
    expect(
      getRoutingRequirement(highUnit, [
        override({
          id: 'override-1',
          fromClassification: 'high',
          toClassification: 'low',
          sequence: 1,
        }),
      ]),
    ).toMatchObject({classification: 'low', routingVersion: 1, route: 'agent'})
  })

  it('rejects an override history that cannot be audited as a chain', () => {
    expect(() =>
      getEffectiveClassification(highUnit, [
        override({
          id: 'override-1',
          fromClassification: 'low',
          toClassification: 'uncertain',
          sequence: 1,
        }),
      ]),
    ).toThrowError(
      expect.objectContaining<Partial<ReviewRoutingInvariantError>>({
        code: 'invalid_override_history',
      }),
    )
  })
})

describe('separate review evidence', () => {
  it('derives human review state independently for actor and routing version', () => {
    const events: HumanReviewEvent[] = [
      {
        id: 'event-1',
        unitId: highUnit.id,
        actorId: 'senior-1',
        routingVersion: 0,
        sequence: 1,
        recordedAt: '2026-09-23T00:00:01.000Z',
        action: 'approved',
      },
      {
        id: 'event-2',
        unitId: highUnit.id,
        actorId: 'senior-2',
        routingVersion: 0,
        sequence: 1,
        recordedAt: '2026-09-23T00:00:02.000Z',
        action: 'changes_requested',
        reason: 'The ownership boundary is unclear.',
      },
    ]

    expect(
      getHumanReviewState(events, {
        unitId: highUnit.id,
        actorId: 'senior-1',
        routingVersion: 0,
      }).status,
    ).toBe('approved')
    expect(
      getHumanReviewState(events, {
        unitId: highUnit.id,
        actorId: 'senior-2',
        routingVersion: 0,
      }).status,
    ).toBe('changes_requested')
    expect(
      getHumanReviewState(events, {
        unitId: highUnit.id,
        actorId: 'senior-1',
        routingVersion: 1,
      }).status,
    ).toBe('pending')
  })

  it('requires a reason for changes requested and validates reopen transitions', () => {
    const base = {
      unitId: highUnit.id,
      actorId: 'senior-1',
      routingVersion: 0,
      recordedAt: '2026-09-23T00:00:01.000Z',
    }

    expect(() =>
      getHumanReviewState(
        [{...base, id: 'event-1', sequence: 1, action: 'changes_requested', reason: ' '}],
        {unitId: highUnit.id, actorId: 'senior-1', routingVersion: 0},
      ),
    ).toThrowError(expect.objectContaining({code: 'invalid_human_review_history'}))

    expect(
      getHumanReviewState(
        [
          {...base, id: 'event-1', sequence: 1, action: 'approved'},
          {...base, id: 'event-2', sequence: 2, action: 'reopened'},
        ],
        {unitId: highUnit.id, actorId: 'senior-1', routingVersion: 0},
      ).status,
    ).toBe('in_review')
  })

  it('selects the unique unsuperseded check while retaining immutable history', () => {
    const first = check({id: 'check-1', unitId: lowUnit.id, verdict: 'warning', sequence: 1})
    const second = check({
      id: 'check-2',
      unitId: lowUnit.id,
      verdict: 'passed',
      sequence: 2,
      supersedesCheckId: first.id,
    })

    expect(getCurrentAgentCheck([second, first], lowUnit.id)).toBe(second)
    expect(first.verdict).toBe('warning')
    expect(getAgentCheckState([first, second], {unitId: lowUnit.id, routingVersion: 0})).toEqual({
      status: 'passed',
      check: second,
    })
  })

  it('fails closed for a fork or broken supersession reference', () => {
    const first = check({id: 'check-1', unitId: lowUnit.id, verdict: 'warning', sequence: 1})
    const fork = [
      first,
      check({
        id: 'check-2',
        unitId: lowUnit.id,
        verdict: 'passed',
        sequence: 2,
        supersedesCheckId: first.id,
      }),
      check({
        id: 'check-3',
        unitId: lowUnit.id,
        verdict: 'failed',
        sequence: 3,
        supersedesCheckId: first.id,
      }),
    ]

    expect(() => getCurrentAgentCheck(fork, lowUnit.id)).toThrowError(
      expect.objectContaining({code: 'invalid_agent_check_history'}),
    )
    expect(() =>
      getCurrentAgentCheck(
        [check({id: 'check-2', unitId: lowUnit.id, verdict: 'passed', sequence: 2, supersedesCheckId: 'missing'})],
        lowUnit.id,
      ),
    ).toThrowError(expect.objectContaining({code: 'invalid_agent_check_history'}))
  })
})

describe('Senior filter and independent progress', () => {
  it.each([
    [{...lowUnit, publishedClassification: 'high' as const}, [], true],
    [{...lowUnit, publishedClassification: 'uncertain' as const}, [], true],
    [{...lowUnit, risk: 'high' as const}, [], true],
    [{...lowUnit, highLevelDependencyChanged: true}, [], true],
    [lowUnit, [check({id: 'check-1', unitId: lowUnit.id, verdict: 'escalated', sequence: 1})], true],
    [lowUnit, [check({id: 'check-1', unitId: lowUnit.id, verdict: 'warning', sequence: 1})], false],
  ])('computes Senior scope membership without changing routing', (unit, checks, expected) => {
    expect(isSeniorScopeMember(unit, [], checks)).toBe(expected)
    if (unit.publishedClassification === 'low') {
      expect(getRoutingRequirement(unit, []).route).toBe('agent')
    }
  })

  it('allows Senior scope to complete while low-level work keeps overall readiness false', () => {
    const approval: HumanReviewEvent = {
      id: 'event-1',
      unitId: highUnit.id,
      actorId: 'senior-1',
      routingVersion: 0,
      sequence: 1,
      recordedAt: '2026-09-23T00:00:01.000Z',
      action: 'approved',
    }

    expect(
      getReviewRoutingProgress({
        units: [highUnit, lowUnit],
        overrides: [],
        humanReviewEvents: [approval],
        agentChecks: [],
        assignedSeniorId: 'senior-1',
      }),
    ).toEqual({
      human: {approved: 1, required: 2, complete: false},
      senior: {approved: 1, required: 1, complete: true},
      agent: {passed: 0, required: 1, complete: false},
      humanEscalation: {outstanding: 0},
      overallReady: false,
    })
  })

  it.each(['warning', 'failed', 'escalated'] as const)(
    'keeps %s results incomplete and creates human attention',
    (verdict) => {
      const progress = getReviewRoutingProgress({
        units: [lowUnit],
        overrides: [],
        humanReviewEvents: [],
        agentChecks: [check({id: 'check-1', unitId: lowUnit.id, verdict, sequence: 1})],
        assignedSeniorId: 'senior-1',
      })

      expect(progress.agent).toEqual({passed: 0, required: 1, complete: false})
      expect(progress.humanEscalation.outstanding).toBe(1)
      expect(progress.overallReady).toBe(false)
    },
  )

  it('counts a pass only as agent progress and never completes human approval', () => {
    expect(
      getReviewRoutingProgress({
        units: [lowUnit],
        overrides: [],
        humanReviewEvents: [],
        agentChecks: [check({id: 'check-1', unitId: lowUnit.id, verdict: 'passed', sequence: 1})],
        assignedSeniorId: 'senior-1',
      }),
    ).toEqual({
      human: {approved: 0, required: 1, complete: false},
      senior: {approved: 0, required: 0, complete: true},
      agent: {passed: 1, required: 1, complete: true},
      humanEscalation: {outstanding: 0},
      overallReady: false,
    })
  })

  it('does not let evidence from before an override satisfy the new route', () => {
    const routeOverride = override({
      id: 'override-1',
      fromClassification: 'high',
      toClassification: 'low',
      sequence: 1,
    })
    const stalePass = check({
      id: 'check-1',
      unitId: highUnit.id,
      verdict: 'passed',
      sequence: 1,
      routingVersion: 0,
    })

    const progress = getReviewRoutingProgress({
      units: [highUnit],
      overrides: [routeOverride],
      humanReviewEvents: [],
      agentChecks: [stalePass],
      assignedSeniorId: 'senior-1',
    })

    expect(progress.agent).toEqual({passed: 0, required: 1, complete: false})
    expect(progress.overallReady).toBe(false)
  })

  it.each(['warning', 'failed', 'escalated'] as const)('keeps %s evidence but completes an authorized human approval', (verdict) => {
    const progress = getReviewRoutingProgress({
      units: [lowUnit], overrides: [], assignedSeniorId: 'senior-1',
      humanReviewEvents: [{id: 'approval', unitId: lowUnit.id, actorId: 'senior-1',
        routingVersion: 0, sequence: 1, recordedAt: '2026-12-05T00:00:00Z', action: 'approved'}],
      agentChecks: [check({id: 'reference-check', unitId: lowUnit.id, verdict, sequence: 1})],
    })
    expect(progress).toMatchObject({human: {approved: 1, required: 1, complete: true},
      agent: {passed: 0, required: 1, complete: false}, humanEscalation: {outstanding: 0}, overallReady: true})
  })

  it('invalidates a human approval after an effective classification override', () => {
    const progress = getReviewRoutingProgress({
      units: [highUnit], assignedSeniorId: 'senior-1', agentChecks: [],
      overrides: [override({id: 'route-change', sequence: 1, fromClassification: 'high', toClassification: 'low'})],
      humanReviewEvents: [{id: 'old-approval', unitId: highUnit.id, actorId: 'senior-1',
        routingVersion: 0, sequence: 1, recordedAt: '2026-12-05T00:00:00Z', action: 'approved'}],
    })
    expect(progress.human).toEqual({approved: 0, required: 1, complete: false})
    expect(progress.overallReady).toBe(false)
  })

  it('does not label a missing stack ready', () => {
    expect(getReviewRoutingProgress({units: [], overrides: [], humanReviewEvents: [], agentChecks: [],
      assignedSeniorId: 'senior-1'}).overallReady).toBe(false)
  })
})

describe('agent selection', () => {
  const profiles: AgentProfile[] = [
    {
      id: 'alpha',
      displayName: 'Alpha',
      version: '1.0.0',
      enabled: true,
      capabilities: ['check_low_level_commit'],
    },
    {
      id: 'default',
      displayName: 'Zeta',
      version: '2.0.0',
      enabled: true,
      capabilities: ['check_low_level_commit'],
    },
    {
      id: 'incompatible',
      displayName: 'Generator only',
      version: '1.0.0',
      enabled: true,
      capabilities: ['generate_stack'],
    },
    {
      id: 'disabled',
      displayName: 'Disabled',
      version: '1.0.0',
      enabled: false,
      capabilities: ['check_low_level_commit'],
    },
  ]

  it('filters by capability, sorts a repository default first, and never preselects', () => {
    const model = buildAgentSelectionModel(profiles, 'check_low_level_commit', 'default')

    expect(model.selected).toBeNull()
    expect(model.options.map((option) => option.kind === 'registered' ? option.profile.id : option.label)).toEqual([
      'default',
      'alpha',
      'Use my own agent',
    ])
  })

  it('always offers own-agent even with no registered profiles', () => {
    expect(buildAgentSelectionModel([], 'check_low_level_commit')).toEqual({
      options: [{kind: 'own-agent', label: 'Use my own agent'}],
      selected: null,
    })
  })

  it('requires an explicit compatible selection', () => {
    const model = buildAgentSelectionModel(profiles, 'check_low_level_commit')

    expect(() => resolveExplicitAgentSelection(null, model)).toThrowError(
      expect.objectContaining({code: 'explicit_agent_selection_required'}),
    )
    expect(() =>
      resolveExplicitAgentSelection({kind: 'registered', profileId: 'incompatible'}, model),
    ).toThrowError(expect.objectContaining({code: 'incompatible_agent_selection'}))
    expect(resolveExplicitAgentSelection({kind: 'own-agent'}, model)).toEqual({kind: 'own-agent'})
  })
})
