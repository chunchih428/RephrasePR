import {createHash} from 'node:crypto'
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {spawnSync} from 'node:child_process'

import {ZipFile} from 'yazl'

const root = path.resolve(import.meta.dirname, '..')
const fixtureDirectory = path.join(root, 'fixtures')
const temporaryRoot = mkdtempSync(path.join(tmpdir(), 'reviewstack-fixture-'))
const repository = path.join(temporaryRoot, 'checkout-platform')
const fixedDate = '2026-01-15T12:00:00Z'

function git(args, options = {}) {
  const result = spawnSync('git', args, {
    cwd: options.cwd ?? repository,
    encoding: options.encoding ?? 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'Review Stack Fixture',
      GIT_AUTHOR_EMAIL: 'fixture@reviewstack.invalid',
      GIT_AUTHOR_DATE: fixedDate,
      GIT_COMMITTER_NAME: 'Review Stack Fixture',
      GIT_COMMITTER_EMAIL: 'fixture@reviewstack.invalid',
      GIT_COMMITTER_DATE: fixedDate,
      GIT_CONFIG_NOSYSTEM: '1',
    },
    ...options,
  })
  if (result.status !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${String(result.stderr).trim()}`)
  }
  return result.stdout
}

function write(relativePath, content) {
  const destination = path.join(repository, relativePath)
  mkdirSync(path.dirname(destination), {recursive: true})
  writeFileSync(destination, content)
}

function commit(message) {
  git(['add', '--all'])
  git(['commit', '--no-gpg-sign', '-m', message])
  return git(['rev-parse', 'HEAD']).trim()
}

function sha256(content) {
  return createHash('sha256').update(content).digest('hex')
}

async function writeZip(destination, entries) {
  const zip = new ZipFile()
  const chunks = []
  const completion = new Promise((resolve, reject) => {
    zip.outputStream.on('data', (chunk) => chunks.push(chunk))
    zip.outputStream.on('error', reject)
    zip.outputStream.on('end', resolve)
  })
  for (const [name, body] of entries) {
    zip.addBuffer(body, name, {mode: 0o100644, mtime: new Date(fixedDate)})
  }
  zip.end()
  await completion
  writeFileSync(destination, Buffer.concat(chunks))
}

try {
  mkdirSync(repository, {recursive: true})
  git(['init', '--initial-branch=main'])
  git(['config', 'core.hooksPath', path.join(temporaryRoot, 'disabled-hooks')])
  git(['config', 'commit.gpgSign', 'false'])

  write('README.md', '# Checkout Platform\n\nA deterministic repository used by Review Stack tests.\n')
  write(
    'src/checkout/checkout-service.ts',
    `export interface LegacyGateway {
  charge(orderId: string, cents: number): Promise<string>
}

export class CheckoutService {
  constructor(private readonly gateway: LegacyGateway) {}

  async checkout(orderId: string, cents: number) {
    const chargeId = await this.gateway.charge(orderId, cents)
    return {orderId, chargeId, state: 'confirmed' as const}
  }
}
`,
  )
  const baseSha = commit('fixture: base checkout implementation')

  write(
    'src/payments/result.ts',
    `export type AuthorizationResult =
  | {status: 'authorized'; authorizationId: string}
  | {status: 'declined'; reason: string}
  | {status: 'unavailable'; retryable: boolean}
`,
  )
  write(
    'src/payments/provider.ts',
    `import type {AuthorizationResult} from './result'

export interface AuthorizationRequest {
  orderId: string
  cents: number
  idempotencyKey: string
}

export interface PaymentProvider {
  authorize(request: AuthorizationRequest): Promise<AuthorizationResult>
}
`,
  )
  write(
    'src/checkout/checkout-service.ts',
    `import type {PaymentProvider} from '../payments/provider'

export class CheckoutService {
  constructor(private readonly payments: PaymentProvider) {}

  async checkout(orderId: string, cents: number) {
    const result = await this.payments.authorize({orderId, cents, idempotencyKey: orderId})
    if (result.status !== 'authorized') return {orderId, state: 'failed' as const}
    return {orderId, chargeId: result.authorizationId, state: 'confirmed' as const}
  }
}
`,
  )
  const boundaryCommit = commit('fixture: define payment provider boundary')

  write(
    'src/payments/authorization-lifecycle.ts',
    `import type {AuthorizationRequest, PaymentProvider} from './provider'

export async function authorizeWithLifecycle(
  provider: PaymentProvider,
  request: AuthorizationRequest,
  signal?: AbortSignal,
) {
  if (signal?.aborted) throw new Error('Authorization cancelled')
  return provider.authorize(request)
}
`,
  )
  write(
    'src/checkout/checkout-service.ts',
    `import {authorizeWithLifecycle} from '../payments/authorization-lifecycle'
import type {PaymentProvider} from '../payments/provider'

export class CheckoutService {
  constructor(private readonly payments: PaymentProvider) {}

  async checkout(orderId: string, cents: number, signal?: AbortSignal) {
    const result = await authorizeWithLifecycle(
      this.payments,
      {orderId, cents, idempotencyKey: orderId},
      signal,
    )
    if (result.status !== 'authorized') return {orderId, state: 'failed' as const}
    return {orderId, chargeId: result.authorizationId, state: 'confirmed' as const}
  }
}
`,
  )
  const lifecycleCommit = commit('fixture: add authorization lifecycle')

  write(
    'src/checkout/call-sites.ts',
    `import type {CheckoutService} from './checkout-service'

export function checkoutWallet(service: CheckoutService, orderId: string, cents: number) {
  return service.checkout(orderId, cents)
}

export function checkoutInvoice(service: CheckoutService, orderId: string, cents: number) {
  return service.checkout(orderId, cents)
}
`,
  )
  const callSitesCommit = commit('fixture: migrate repeated checkout call sites')
  const headSha = callSitesCommit
  const headTree = git(['rev-parse', `${headSha}^{tree}`]).trim()

  const commitSpecs = [
    {
      sha: boundaryCommit,
      id: 'provider-boundary',
      title: 'Define the payment provider boundary',
      purpose: 'Separate payment authorization from checkout orchestration.',
      orderingReason: 'The shared contract must exist before lifecycle and call-site changes.',
      reviewLevel: 'high',
      classificationReason: 'Introduces a behavioral boundary used by later commits.',
      risk: 'high',
      dependencies: [],
      reviewQuestions: ['Does the interface expose only stable authorization behavior?'],
      readerGuide: {
        summary: 'This commit defines the small contract used to authorize a payment.',
        whyItMatters: 'The later implementation and callers depend on this contract.',
        concepts: [{term: 'boundary', explanation: 'A defined interface between two parts of a system.'}],
      },
      confidence: 0.96,
      assumptions: [],
    },
    {
      sha: lifecycleCommit,
      id: 'authorization-lifecycle',
      title: 'Add the authorization lifecycle',
      purpose: 'Make cancellation behavior explicit around provider calls.',
      orderingReason: 'Lifecycle semantics build on the provider boundary.',
      reviewLevel: 'uncertain',
      classificationReason: 'Cancellation and failure semantics need senior confirmation.',
      risk: 'high',
      dependencies: ['provider-boundary'],
      reviewQuestions: ['Is cancellation checked at the correct boundary?'],
      readerGuide: {
        summary: 'This commit implements the steps that happen while a payment authorization is running.',
        whyItMatters: 'Cancellation and failure handling determine whether checkout can stop safely.',
        concepts: [{term: 'lifecycle', explanation: 'The sequence of states an operation passes through.'}],
      },
      confidence: 0.72,
      assumptions: ['Providers do not need a second cancellation signal in protocol 1.0.'],
    },
    {
      sha: callSitesCommit,
      id: 'repeated-call-sites',
      title: 'Migrate repeated checkout call sites',
      purpose: 'Use the reviewed checkout service from wallet and invoice flows.',
      orderingReason: 'Mechanical call-site adoption follows the representative implementation.',
      reviewLevel: 'low',
      classificationReason: 'Adds two equivalent delegating call sites.',
      risk: 'low',
      dependencies: ['authorization-lifecycle'],
      reviewQuestions: ['Do both call sites follow the same delegation pattern?'],
      readerGuide: {
        summary: 'This commit updates two checkout entry points to use the reviewed service.',
        concepts: [{term: 'call site', explanation: 'A place in the code that invokes another function or service.'}],
      },
      confidence: 0.99,
      assumptions: [],
    },
  ]

  const patchEntries = commitSpecs.map((spec, index) => {
    const patchPath = `commits/${String(index + 1).padStart(3, '0')}.patch`
    const patch = Buffer.from(git(['diff', '--binary', `${spec.sha}^`, spec.sha]))
    const files = git(['diff', '--name-only', `${spec.sha}^`, spec.sha]).trim().split('\n').filter(Boolean)
    return {patchPath, patch, spec, files, sequence: index + 1}
  })

  const result = Buffer.from(
    `${JSON.stringify(
      {
        protocolVersion: '1.0',
        taskId: 'fixture-generate-stack',
        generator: {name: 'Review Stack fixture producer', version: '1.0.0'},
        stack: {
          title: 'Verified payment provider extraction',
          summary: 'A deterministic three-step stack covering high, uncertain, and low review levels.',
          commits: patchEntries.map(({patchPath, patch, spec, files, sequence}) => ({
            id: spec.id,
            sequence,
            title: spec.title,
            purpose: spec.purpose,
            orderingReason: spec.orderingReason,
            reviewLevel: spec.reviewLevel,
            classificationReason: spec.classificationReason,
            risk: spec.risk,
            dependencies: spec.dependencies,
            patchPath,
            patchSha256: sha256(patch),
            reviewQuestions: spec.reviewQuestions,
            readerGuide: spec.readerGuide,
            fileGuides: files.map((path) => ({
              path,
              summary: `${spec.purpose} In ${path}, the patch provides the concrete behavior ` +
                `needed for the ${spec.title.toLowerCase()} review unit and connects it to the ` +
                'surrounding checkout flow.',
              implementationDetails: [{
                subject: spec.title,
                explanation: `${spec.readerGuide.summary} ${spec.readerGuide.whyItMatters ?? ''}`.trim(),
              }],
              reviewFocus: spec.reviewQuestions,
            })),
            confidence: spec.confidence,
            assumptions: spec.assumptions,
          })),
        },
      },
      null,
      2,
    )}\n`,
  )

  const members = [
    {path: 'agent-result.json', body: result},
    ...patchEntries.map(({patchPath, patch}) => ({path: patchPath, body: patch})),
  ]
  const manifest = Buffer.from(
    `${JSON.stringify(
      {
        protocolVersion: '1.0',
        kind: 'review-stack',
        repository: {owner: 'octo-labs', name: 'checkout-platform'},
        pullRequestNumber: 184,
        baseSha,
        originalHeadSha: headSha,
        resultPath: 'agent-result.json',
        members: members.map(({path: memberPath, body}) => ({
          path: memberPath,
          sha256: sha256(body),
          byteLength: body.byteLength,
        })),
      },
      null,
      2,
    )}\n`,
  )

  mkdirSync(fixtureDirectory, {recursive: true})
  const bundlePath = path.join(fixtureDirectory, 'checkout-platform.bundle')
  rmSync(bundlePath, {force: true})
  git(['bundle', 'create', bundlePath, '--all'])
  await writeZip(path.join(fixtureDirectory, 'valid.reviewstack'), [
    ['manifest.json', manifest],
    ...members.map(({path: memberPath, body}) => [memberPath, body]),
  ])
  writeFileSync(
    path.join(fixtureDirectory, 'repository.json'),
    `${JSON.stringify({baseSha, headSha, headTree}, null, 2)}\n`,
  )
  process.stdout.write(`Built fixture ${baseSha.slice(0, 7)}..${headSha.slice(0, 7)} (${headTree})\n`)
} finally {
  rmSync(temporaryRoot, {recursive: true, force: true})
}
