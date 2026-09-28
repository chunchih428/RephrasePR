'use client'

import {CopilotIcon, FileZipIcon} from '@primer/octicons-react'
import {Button, Heading, Label, Text} from '@primer/react'
import {useRouter} from 'next/navigation'
import {useEffect} from 'react'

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
  reviewRoundId,
  hostedAgent,
}: EmptyReviewStackProps) {
  const router = useRouter()
  const generationHref = `/tasks/start?reviewRoundId=${encodeURIComponent(reviewRoundId)}`

  useEffect(() => {
    router.prefetch(generationHref)
  }, [generationHref, router])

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
            Generate an exact-SHA Review Stack in the background. Nothing is written to the GitHub pull request.
          </Text>
        </div>
      </section>

      <section className={styles.actionCard} aria-labelledby="generate-stack-title">
        <div className={styles.actionIcon}><CopilotIcon size={22} /></div>
        <div className={styles.actionContent}>
          <Heading as="h2" id="generate-stack-title">Generate automatically with Gemini</Heading>
          <p>
            Run a SHA-bound task in an isolated background worker. Gemini plans the semantic Rephrased Commits and their implementation guides, while deterministic validation verifies every patch and the final Git tree.
          </p>
          <p className={styles.providerStatus}>
            {hostedAgent.available
              ? `Ready · ${hostedAgent.model} · server-only credential`
              : hostedAgent.message}
          </p>
        </div>
        <Button
          variant="primary"
          disabled={!hostedAgent.available}
          onClick={() => router.push(generationHref)}
        >
          Generate in background
        </Button>
      </section>
    </main>
  )
}
