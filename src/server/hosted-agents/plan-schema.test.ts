import {describe, expect, it} from 'vitest'
import {assertHostedPlanSchema, HostedPlanSchemaError, hostedPlanProviderSchema, mergePlanSchemaRepair} from './plan-schema'
import {validateHostedStackPlan} from './plan-validation'

const valid = {title: 'Fixture stack', summary: 'Fixture summary', commits: [{
  id: 'fixture', title: 'Fixture commit', purpose: 'Fixture purpose', orderingReason: 'Fixture order',
  reviewLevel: 'high', classificationReason: 'Fixture classification', risk: 'medium', dependencies: [],
  reviewQuestions: [], readerGuide: {summary: 'Fixture reader guide', concepts: []},
  fileGuides: [{path: 'fixture.ts', summary: 'Changes a documented fixture behavior.',
    implementationDetails: [{subject: 'fixtureFunction', explanation: 'Updates the fixture return value.'}],
    reviewFocus: []}], confidence: 0.8, assumptions: [], segments: ['segment-fixture'],
}]}
function errorFor(value: unknown) {
  try {assertHostedPlanSchema(value)} catch (error) {
    if (error instanceof HostedPlanSchemaError) return error
    throw error
  }
  throw new Error('Expected a schema error.')
}
describe('safe hosted plan schema diagnostics', () => {
  it('accepts the existing guide and commit format', () => expect(() => assertHostedPlanSchema(valid)).not.toThrow())
  it.each([
    {field: 'reviewQuestions', value: ['one', 'two', 'three', 'four']},
    {field: 'confidence', value: 10}, {field: 'reviewLevel', value: 'medium'},
    {field: 'id', value: 'invalid id'}, {field: 'title', value: ''},
    {field: 'title', value: '😀'.repeat(101)},
  ])('identifies $field without exposing its value', ({field, value}) => {
    const broken = structuredClone(valid)
    Object.assign(broken.commits[0], {[field]: value})
    expect(errorFor(broken).diagnostic.message).toContain(`$.commits[0].${field}`)
  })
  it('identifies missing fields and nested guide format problems', () => {
    const missing = structuredClone(valid) as Record<string, unknown>
    delete missing.title
    expect(errorFor(missing).diagnostic.message).toContain('$.title')
    const broken = structuredClone(valid)
    broken.commits[0].fileGuides[0].implementationDetails[0].subject = 'IMPLEMENTATION FILE'
    expect(errorFor(broken).diagnostic.message).toContain('$.commits[0].fileGuides[0].implementationDetails[0].subject')
    broken.commits[0].readerGuide.summary = 'English first line\n中文 source content'
    expect(errorFor(broken).diagnostic.message).toContain('$.commits[0].readerGuide.summary')
  })
  it('does not disclose unknown property names, actual source values or credentials', () => {
    const broken = {...valid, SOURCE_SECRET_PROPERTY: 'source-or-token-value'}
    const diagnostic = JSON.stringify(errorFor(broken).diagnostic)
    expect(diagnostic).not.toContain('SOURCE_SECRET_PROPERTY')
    expect(diagnostic).not.toContain('source-or-token-value')
    expect(diagnostic).toContain('additional properties')
  })
  it('removes unexpected fields without accepting other provider changes', () => {
    const broken = {...valid, EXTRA_SECRET: 'untrusted'}
    const repaired = {...structuredClone(valid), title: 'Unrequested rewrite'}
    const merged = mergePlanSchemaRepair(broken, repaired, errorFor(broken).issues)
    expect(merged).toEqual(valid)
  })
  it('retains strict schema and segment gates even when guide depth may degrade', () => {
    const broken = structuredClone(valid)
    broken.commits[0].confidence = 10
    expect(() => validateHostedStackPlan(broken, [], {enforceGuideDepth: false})).toThrow(HostedPlanSchemaError)
    expect(() => validateHostedStackPlan(valid, [], {enforceGuideDepth: false})).toThrow('unknown or duplicate change segment')
  })
  it('describes server limits without introducing incompatible provider schema keywords', () => {
    expect(JSON.stringify(hostedPlanProviderSchema)).not.toMatch(/additionalProperties|maxItems|maxLength|maximum|minItems|minimum|pattern/)
    expect(JSON.stringify(hostedPlanProviderSchema)).toContain('At most 200 characters')
    expect(JSON.stringify(hostedPlanProviderSchema)).toContain('Between 0 and 3 items')
  })
})
