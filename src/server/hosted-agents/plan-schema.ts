import Ajv from 'ajv'
import {HostedGenerationError} from './errors'

type Schema = {
  type: string
  properties?: Record<string, Schema>
  required?: string[]
  additionalProperties?: false
  items?: Schema
  minItems?: number
  maxItems?: number
  minLength?: number
  maxLength?: number
  pattern?: string
  minimum?: number
  maximum?: number
  enum?: readonly string[]
  description?: string
}
const text = (maximum: number): Schema => ({type: 'string', minLength: 1, maxLength: maximum})
const genericLabels = ['core patch file', 'implementation file', 'test file', 'supporting change', 'start here']
  .map((label) => label.replace(/[a-z]/g, (letter) => `[${letter}${letter.toUpperCase()}]`)).join('|')
const english = (maximum: number, concrete = false): Schema => ({...text(maximum),
  pattern: concrete
    ? `^(?!\\s*(?:${genericLabels})\\s*$)(?![\\s\\S]*[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Hangul}])[\\s\\S]+$`
    : '^(?![\\s\\S]*[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Hangul}])[\\s\\S]+$',
  description: concrete ? 'Concrete English explanation, not a generic file category.' : 'Clear English text.',
})
const list = (items: Schema, maxItems: number, minItems = 0): Schema => ({type: 'array', items, minItems, maxItems})
const object = (properties: Record<string, Schema>, optional: readonly string[] = []): Schema => ({
  type: 'object', additionalProperties: false, properties,
  required: Object.keys(properties).filter((key) => !optional.includes(key)),
})
export const hostedPlanSchema: Schema = object({
  title: text(200), summary: text(4000), commits: list(object({
    id: {...text(128), pattern: '^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$',
      description: 'Stable ID: starts with a letter or digit; only letters, digits, underscores, periods, and hyphens.'},
    title: text(200), purpose: text(2000), orderingReason: text(2000),
    reviewLevel: {type: 'string', enum: ['high', 'low', 'uncertain']},
    classificationReason: text(2000), risk: {type: 'string', enum: ['low', 'medium', 'high']},
    dependencies: list(text(128), 32), reviewQuestions: list(text(500), 3),
    readerGuide: object({summary: english(6000), whyItMatters: english(4000),
      concepts: list(object({term: english(120), explanation: english(1000)}), 12)}, ['whyItMatters']),
    fileGuides: list(object({path: text(4096), summary: english(8000, true),
      implementationDetails: list(object({subject: english(300, true), explanation: english(4000)}), 64, 1),
      reviewFocus: list(english(1000), 8)}), 10_000),
    confidence: {type: 'number', minimum: 0, maximum: 1},
    assumptions: list(text(500), 20), segments: list(text(128), 10_000, 1),
  }), 32, 1),
})

/** Keep the existing portable provider subset; enforce bounds locally and describe them to the model. */
function providerSchema(schema: Schema): Record<string, unknown> {
  const {minLength, maxLength, pattern, properties, items, additionalProperties,
    minItems, maxItems, minimum, maximum, ...supported} = schema
  const description = [schema.description,
    minLength ? 'Must be non-empty.' : '', maxLength ? `At most ${maxLength} characters.` : '',
    pattern && !schema.description ? 'Must match the documented field format.' : '',
    additionalProperties === false ? 'Only the documented fields are allowed.' : '',
    minItems !== undefined && maxItems !== undefined ? `Between ${minItems} and ${maxItems} items.` : '',
    minimum !== undefined && maximum !== undefined ? `Between ${minimum} and ${maximum}, inclusive.` : '',
  ].filter(Boolean).join(' ')
  return {...supported,
    ...(description ? {description} : {}),
    ...(properties ? {properties: Object.fromEntries(Object.entries(properties).map(([key, value]) => [key, providerSchema(value)]))} : {}),
    ...(items ? {items: providerSchema(items)} : {}),
  }
}
export const hostedPlanProviderSchema = providerSchema(hostedPlanSchema)
const validate = new Ajv({allErrors: true}).compile(hostedPlanSchema)

export interface PlanSchemaIssue {
  /** Tokens are schema-owned keys or array indexes, never provider-supplied property names. */
  readonly tokens: readonly (string | number)[]
  readonly field: string
  readonly rule: string
  readonly removeUnexpectedFields?: true
}
export class HostedPlanSchemaError extends HostedGenerationError {
  constructor(readonly issues: readonly PlanSchemaIssue[], readonly malformedJson = false) {
    super({code: 'PROVIDER_OUTPUT_INVALID', message: 'Gemini plan schema validation failed: ' +
      issues.map((issue) => `${issue.field}: ${issue.rule}`).join('; ')})
    this.name = 'HostedPlanSchemaError'
  }
}
const keys = new Set(['title', 'summary', 'commits', 'id', 'purpose', 'orderingReason', 'reviewLevel',
  'classificationReason', 'risk', 'dependencies', 'reviewQuestions', 'readerGuide', 'whyItMatters',
  'concepts', 'term', 'explanation', 'fileGuides', 'path', 'implementationDetails', 'subject',
  'reviewFocus', 'confidence', 'assumptions', 'segments'])
function fieldFor(tokens: readonly (string | number)[]) {
  return '$' + tokens.map((token) => typeof token === 'number' ? `[${token}]` : `.${token}`).join('')
}
export function assertHostedPlanSchema(value: unknown): void {
  if (validate(value)) {
    // Preserve the original JavaScript string-length limits for supplementary characters too.
    const issues: PlanSchemaIssue[] = []
    const checkLength = (schema: Schema, entry: unknown, tokens: (string | number)[]) => {
      if (issues.length >= 8) return
      if (typeof entry === 'string' && schema.maxLength && entry.length > schema.maxLength) {
        issues.push({tokens, field: fieldFor(tokens), rule: `must contain at most ${schema.maxLength} UTF-16 characters`})
      } else if (Array.isArray(entry) && schema.items) {
        entry.forEach((item, index) => checkLength(schema.items!, item, [...tokens, index]))
      } else if (entry !== null && typeof entry === 'object' && schema.properties) {
        for (const [key, rule] of Object.entries(schema.properties)) {
          checkLength(rule, (entry as Record<string, unknown>)[key], [...tokens, key])
        }
      }
    }
    checkLength(hostedPlanSchema, value, [])
    if (issues.length) throw new HostedPlanSchemaError(issues)
    return
  }
  const issues: PlanSchemaIssue[] = (validate.errors ?? []).slice(0, 8).map((error) => {
    const parts = error.instancePath.split('/').filter(Boolean)
    if (error.keyword === 'required') parts.push(String(error.params.missingProperty))
    const safe = parts.every((part) => keys.has(part) || /^\d{1,6}$/.test(part))
    const tokens = safe ? parts.map((part) => /^\d+$/.test(part) ? Number(part) : part) : []
    // Ajv messages describe types/limits, not actual values or additional property names.
    const rule = error.keyword === 'pattern' ? 'must use the required ID format or concrete English guide text'
      : error.keyword === 'required' ? 'required field is missing'
        : error.message ?? 'invalid field format'
    return {tokens, field: fieldFor(tokens), rule,
      ...(error.keyword === 'additionalProperties' ? {removeUnexpectedFields: true as const} : {})}
  })
  throw new HostedPlanSchemaError(issues)
}

/** Ignore edits to unaffected fields, including patch assignments, even if the model returns them. */
export function mergePlanSchemaRepair(original: unknown, repaired: unknown, issues: readonly PlanSchemaIssue[]): unknown {
  let merged = structuredClone(original)
  for (const issue of issues) {
    let candidate: unknown = repaired
    let schema: Schema | undefined = hostedPlanSchema
    for (const token of issue.tokens) {
      candidate = candidate !== null && typeof candidate === 'object'
        ? (candidate as Record<string | number, unknown>)[token] : undefined
      schema = typeof token === 'number' ? schema?.items : schema?.properties?.[token]
    }
    // Unexpected properties are removed locally; never let them rewrite known fields.
    if (issue.removeUnexpectedFields) {
      candidate = merged
      for (const token of issue.tokens) candidate = candidate !== null && typeof candidate === 'object'
        ? (candidate as Record<string | number, unknown>)[token] : undefined
      if (candidate !== null && typeof candidate === 'object' && !Array.isArray(candidate) && schema?.properties) {
        candidate = Object.fromEntries(Object.entries(candidate).filter(([key]) => Object.hasOwn(schema.properties!, key)))
      }
    }
    if (issue.tokens.length === 0) {merged = candidate; continue}
    let parent = merged as Record<string | number, unknown>
    for (const token of issue.tokens.slice(0, -1)) parent = parent?.[token] as Record<string | number, unknown>
    if (parent !== null && typeof parent === 'object') parent[issue.tokens.at(-1)!] = candidate
  }
  return merged
}
