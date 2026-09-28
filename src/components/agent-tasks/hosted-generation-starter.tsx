'use client'

import {ClockIcon} from '@primer/octicons-react'
import {Button, Heading, Spinner, Text} from '@primer/react'
import {useRouter} from 'next/navigation'
import {useCallback, useEffect, useRef, useState} from 'react'

import {createHostedReviewStackGenerationTask} from '@/server/agent-tasks/actions'
import styles from './hosted-generation-starter.module.css'

export function HostedGenerationStarter({reviewRoundId}: {reviewRoundId: string}) {
  const router = useRouter()
  const started = useRef(false)
  const idempotencyKey = useRef<string | null>(null)
  const [error, setError] = useState('')

  const begin = useCallback(async () => {
    if (started.current) return
    started.current = true
    idempotencyKey.current ??= crypto.randomUUID()
    try {
      const task = await createHostedReviewStackGenerationTask({
        reviewRoundId,
        idempotencyKey: idempotencyKey.current,
      })
      router.replace(`/tasks/${encodeURIComponent(task.taskId)}`)
    } catch (caught) {
      started.current = false
      setError(
        caught instanceof Error ? caught.message : 'The generation task could not be created.',
      )
    }
  }, [reviewRoundId, router])

  useEffect(() => {
    const timer = window.setTimeout(() => void begin(), 0)
    return () => window.clearTimeout(timer)
  }, [begin])

  return (
    <main className={styles.page} aria-labelledby="generation-start-title">
      <section className={styles.card}>
        <div className={styles.icon} aria-hidden="true">
          {error ? <ClockIcon size={24} /> : <Spinner size="large" />}
        </div>
        <Heading as="h1" id="generation-start-title" className={styles.title}>
          {error ? 'Generation could not start' : 'Starting background generation'}
        </Heading>
        <Text className={styles.description}>
          {error || 'Creating the durable SHA-bound task. You can leave after the task page opens.'}
        </Text>
        {error ? (
          <Button
            variant="primary"
            onClick={() => {
              setError('')
              void begin()
            }}
          >
            Try again
          </Button>
        ) : null}
      </section>
    </main>
  )
}
