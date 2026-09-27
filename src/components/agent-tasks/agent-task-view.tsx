'use client'

import Link from 'next/link'
import {useEffect, useState} from 'react'
import {useRouter} from 'next/navigation'

import {Button, Heading, Label, Text} from '@/components/github/ui'
import {
  CheckCircleFillIcon,
  CheckIcon,
  ClockIcon,
  CopyIcon,
  DotFillIcon,
  ShieldCheckIcon,
  XCircleFillIcon,
} from '@/components/github/ui/icons'
import type {AgentTaskMilestone, AgentTaskState, AgentTaskViewModel} from './types'
import styles from './agent-task-view.module.css'

const stateCopy: Record<AgentTaskState, string> = {
  open: 'Waiting for result',
  processing: 'Processing result',
  succeeded: 'Succeeded',
  expired: 'Expired',
  revoked: 'Revoked',
}

function stateVariant(state: AgentTaskState): 'accent' | 'success' | 'danger' | 'secondary' {
  if (state === 'succeeded') return 'success'
  if (state === 'expired' || state === 'revoked') return 'danger'
  if (state === 'open' || state === 'processing') return 'accent'
  return 'secondary'
}

function MilestoneIcon({milestone}: {milestone: AgentTaskMilestone}) {
  if (milestone.state === 'complete') return <CheckCircleFillIcon size={16} />
  if (milestone.state === 'failed') return <XCircleFillIcon size={16} />
  if (milestone.state === 'current') return <ClockIcon size={14} />
  return <DotFillIcon size={16} />
}

export function hostedRevisionDestination(task: AgentTaskViewModel) {
  if (!task.hostedExecution || task.state !== 'succeeded') return null
  return task.revisionUrl ?? null
}

export function AgentTaskView({task}: {task: AgentTaskViewModel}) {
  const router = useRouter()
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle')
  const revisionDestination = hostedRevisionDestination(task)

  useEffect(() => {
    if (!task.autoRefresh) return
    const timer = window.setInterval(() => router.refresh(), 2000)
    return () => window.clearInterval(timer)
  }, [router, task.autoRefresh])

  useEffect(() => {
    if (!revisionDestination) return
    router.replace(revisionDestination)
  }, [revisionDestination, router])

  async function copyCommand() {
    try {
      await navigator.clipboard.writeText(task.cliCommand)
      setCopyStatus('copied')
    } catch {
      setCopyStatus('failed')
    }
  }

  const visibleState = task.hostedExecution && task.autoRefresh
    ? 'Generating with Gemini'
    : stateCopy[task.state]

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <Text className={styles.eyebrow}>Agent task · {task.id}</Text>
          <Heading as="h1" className={styles.title}>Generate Review Stack</Heading>
          <Text className={styles.muted}>
            {task.hostedExecution
              ? `Gemini runs in an isolated local worker using ${task.hostedExecution.model}; every result is independently validated.`
              : 'External agents report milestones; Review Stack never claims to control their progress.'}
          </Text>
        </div>
        <div className={styles.headerActions}>
          <Label variant={stateVariant(task.state)}>{visibleState}</Label>
          {task.revisionUrl ? (
            <Link href={task.revisionUrl}>
              <Button variant="primary">Preview revision</Button>
            </Link>
          ) : null}
        </div>
      </header>

      <div className={styles.grid}>
        <section className={styles.card} aria-labelledby="timeline-title">
          <div className={styles.cardHeader}>
            <Heading as="h2" id="timeline-title">Task timeline</Heading>
          </div>
          <div className={styles.cardBody}>
            <ol className={styles.timeline}>
              {task.milestones.map((milestone) => (
                <li className={`${styles.milestone} ${styles[milestone.state]}`} key={milestone.id}>
                  <span className={styles.marker} aria-hidden="true">
                    <MilestoneIcon milestone={milestone} />
                  </span>
                  <div>
                    <div className={styles.milestoneTitle}>
                      <strong>{milestone.label}</strong>
                      {milestone.at ? (
                        <time className={styles.elapsed} dateTime={milestone.at}>{milestone.elapsed}</time>
                      ) : (
                        <span className={styles.elapsed}>{milestone.elapsed}</span>
                      )}
                    </div>
                    <p className={styles.muted}>{milestone.description}</p>
                  </div>
                </li>
              ))}
            </ol>

            {task.diagnostic ? (
              <section className={styles.diagnostic} role="alert" aria-labelledby="diagnostic-title">
                <div className={styles.diagnosticHeader}>
                  <XCircleFillIcon size={16} />
                  <strong id="diagnostic-title">{task.diagnostic.code}</strong>
                </div>
                <p>{task.diagnostic.message}</p>
                <dl>
                  {task.diagnostic.details.map((detail) => (
                    <div key={detail.label}>
                      <dt>{detail.label}</dt>
                      <dd>{detail.value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ) : null}

            <section className={styles.commandBox} aria-labelledby="command-title">
              <Heading as="h3" id="command-title">Continue with your own agent</Heading>
              <Text className={styles.muted}>
                Run this command from a local checkout that already has the repository access you intend to use.
              </Text>
              <code>{task.cliCommand}</code>
              <div className={styles.commandActions}>
                <Button leadingVisual={copyStatus === 'copied' ? CheckIcon : CopyIcon} onClick={copyCommand}>
                  {copyStatus === 'copied' ? 'Copied' : 'Copy command'}
                </Button>
              </div>
              <div className={styles.copyStatus} aria-live="polite">
                {copyStatus === 'copied'
                  ? 'Command copied to clipboard.'
                  : copyStatus === 'failed'
                    ? 'Clipboard access was unavailable. Select and copy the command manually.'
                    : ''}
              </div>
            </section>
          </div>
        </section>

        <aside className={styles.card} aria-labelledby="target-title">
          <div className={styles.cardHeader}>
            <Heading as="h2" id="target-title">Exact task target</Heading>
          </div>
          <div className={styles.cardBody}>
            <dl className={styles.metadata}>
              <div><dt>Repository</dt><dd>{task.repository}</dd></div>
              <div><dt>Pull request</dt><dd>#{task.pullRequestNumber}</dd></div>
              <div><dt>Capability</dt><dd><code>{task.capability}</code></dd></div>
              <div><dt>Protocol</dt><dd>{task.protocolVersion}</dd></div>
              <div><dt>Base SHA</dt><dd><code>{task.baseSha}</code></dd></div>
              <div><dt>Original Head SHA</dt><dd><code>{task.originalHeadSha}</code></dd></div>
              <div><dt>Expires</dt><dd><time dateTime={task.expiresAt}>In 46 minutes</time></dd></div>
            </dl>
            <section className={styles.ownAgent}>
              <Heading as="h3">Own-agent boundary</Heading>
              <p className={styles.muted}>
                Use Codex, Gemini, another compatible agent, or your own tooling. The server validates every result independently and never executes uploaded agent commands.
              </p>
              <div className={styles.securityNote}>
                <ShieldCheckIcon size={16} /> Credentials are not embedded in the task bundle or CLI command.
              </div>
            </section>
          </div>
        </aside>
      </div>
    </main>
  )
}
