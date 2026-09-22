import type {StackRevisionSummary} from './types'

export const fixtureStackRevisions: readonly StackRevisionSummary[] = Object.freeze([
  {
    id: 'fixture-revision-1',
    revisionNumber: 1,
    title: 'Infrastructure-first review sequence',
    generator: 'Fixture producer A',
    createdBy: 'jerry-dev',
    createdAt: '2026-09-21T08:50:00.000Z',
    createdElapsed: '12 minutes ago',
    validation: 'verified',
    unitCount: 3,
    hierarchySummary: '1 high · 1 uncertain · 1 low',
    reviewActivityCount: 2,
  },
  {
    id: 'fixture-revision-2',
    revisionNumber: 2,
    title: 'Behavior-first review sequence',
    generator: 'Fixture producer B',
    createdBy: 'jerry-dev',
    createdAt: '2026-09-21T08:56:00.000Z',
    createdElapsed: '6 minutes ago',
    validation: 'verified',
    unitCount: 3,
    hierarchySummary: '1 high · 1 uncertain · 1 low',
    reviewActivityCount: 0,
  },
])
