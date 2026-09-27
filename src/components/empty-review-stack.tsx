'use client'

import {
  CopilotIcon,
  FileZipIcon,
  LockIcon,
  ShieldCheckIcon,
} from '@primer/octicons-react'
import {Button, Heading, Label, Text} from '@primer/react'
import {useRouter} from 'next/navigation'
import {useEffect, useState} from 'react'

import {createHostedReviewStackGenerationTask} from '@/server/agent-tasks/actions'
import {BundleUploadModal} from './bundle-upload-modal'
import styles from './empty-review-stack.module.css'

interface EmptyReviewStackProps {
  owner: string
  repository: string
  pullRequestNumber: number
  reviewRoundId: string
  baseSha: string
  headSha: string
  hostedAgent:
    | {available: true; provider: 'gemini'; model: string}
    | {available: false; provider: 'gemini'; message: string}
}

export function EmptyReviewStack({
  owner,
  repository,
  pullRequestNumber,
  reviewRoundId,
  baseSha,
  headSha,
  hostedAgent,
}: EmptyReviewStackProps) {
  const router = useRouter()
  const [uploadOpen, setUploadOpen] = useState(false)
  const [generationState, setGenerationState] = useState<'idle' | 'creating'>('idle')
  const [generationError, setGenerationError] = useState('')

  useEffect(() => {
    if (uploadOpen || generationState !== 'idle') return
    const timer = window.setInterval(() => router.refresh(), 2000)
    return () => window.clearInterval(timer)
  }, [generationState, router, uploadOpen])

  async function createGenerationTask() {
    setGenerationError('')
    setGenerationState('creating')
    try {
      const task = await createHostedReviewStackGenerationTask({
        reviewRoundId,
        idempotencyKey: crypto.randomUUID(),
      })
      router.push(`/tasks/${encodeURIComponent(task.taskId)}`)
    } catch (error) {
      setGenerationError(
        error instanceof Error ? error.message : 'The generation task could not be created.',
      )
      setGenerationState('idle')
    }
  }

  return (
    <main className={`page-width review-workspace-width ${styles.page}`}>
      <section className={styles.hero} aria-labelledby="empty-stack-title">
        <div className={styles.heroIcon} aria-hidden="true"><FileZipIcon size={24} /></div>
        <div>
          <Label variant="attention">No Active Stack</Label>
          <Heading as="h1" id="empty-stack-title" className={styles.title}>
            Prepare a Review Stack for this Head SHA
          </Heading>
          <Text className={styles.description}>
            Upload a verified agent result or create an exact-SHA generation task. Nothing is written to the GitHub pull request.
          </Text>
        </div>
      </section>

      <section className={styles.binding} aria-labelledby="binding-title">
        <div className={styles.sectionHeading}>
          <LockIcon size={16} />
          <Heading as="h2" id="binding-title">Immutable target</Heading>
        </div>
        <dl>
          <div><dt>Repository</dt><dd>{owner}/{repository}</dd></div>
          <div><dt>Pull request</dt><dd>#{pullRequestNumber}</dd></div>
          <div><dt>Base SHA</dt><dd><code title={baseSha}>{baseSha}</code></dd></div>
          <div><dt>Head SHA</dt><dd><code title={headSha}>{headSha}</code></dd></div>
        </dl>
      </section>

      <div className={styles.actionsGrid}>
        <section className={styles.actionCard} aria-labelledby="upload-stack-title">
          <div className={styles.actionIcon}><FileZipIcon size={22} /></div>
          <div className={styles.actionContent}>
            <Heading as="h2" id="upload-stack-title">Upload Rephrased Commits</Heading>
            <p>
              Upload one <code>.reviewstack</code> ZIP. The server quarantines it, validates the schema and checksums, applies every patch in order, and requires the final tree to equal this Head SHA.
            </p>
          </div>
          <Button variant="primary" onClick={() => setUploadOpen(true)}>Upload .reviewstack</Button>
        </section>

        <section className={styles.actionCard} aria-labelledby="generate-stack-title">
          <div className={styles.actionIcon}><CopilotIcon size={22} /></div>
          <div className={styles.actionContent}>
            <Heading as="h2" id="generate-stack-title">Generate automatically with Gemini</Heading>
            <p>
              Run a SHA-bound task in an isolated background worker. The public PR diff is sent to Gemini for semantic planning; deterministic patches still pass the same independent validation as an upload.
            </p>
            <p className={styles.providerStatus}>
              {hostedAgent.available
                ? `Ready · ${hostedAgent.model} · server-only credential`
                : hostedAgent.message}
            </p>
          </div>
          <Button
            disabled={generationState === 'creating' || !hostedAgent.available}
            onClick={createGenerationTask}
          >
            {generationState === 'creating' ? 'Starting Gemini…' : 'Generate in background'}
          </Button>
          {generationError ? <p className={styles.error} role="alert">{generationError}</p> : null}
        </section>
      </div>

      <section className={styles.formatCard} aria-labelledby="format-title">
        <div className={styles.sectionHeading}>
          <ShieldCheckIcon size={16} />
          <Heading as="h2" id="format-title">Required .reviewstack format</Heading>
        </div>
        <div className={styles.formatGrid}>
          <pre aria-label="Required archive members">{`result.reviewstack
├── manifest.json
├── agent-result.json
└── commits/
    ├── 001.patch
    ├── 002.patch
    └── ...`}</pre>
          <ul>
            <li>ZIP archive with a <code>.reviewstack</code> filename; maximum compressed size 10 MiB.</li>
            <li>Protocol version <code>1.0</code>; only declared members are accepted.</li>
            <li>Patch names are contiguous from <code>commits/001.patch</code>.</li>
            <li>Manifest repository, PR, Base SHA, and Head SHA must exactly match the target above.</li>
            <li>Every member needs a SHA-256 checksum; unsafe paths, links, executable files, and nested archives are rejected.</li>
            <li>The complete patch sequence must reconstruct the original Head tree before it can be previewed or activated.</li>
          </ul>
        </div>
      </section>

      <BundleUploadModal
        isOpen={uploadOpen}
        onClose={() => setUploadOpen(false)}
        showExampleBundle={false}
        uploadEndpoint={`/api/fixture/rounds/${encodeURIComponent(reviewRoundId)}/review-stacks`}
      />
    </main>
  )
}
