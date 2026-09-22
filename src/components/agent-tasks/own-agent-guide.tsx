import {ArrowRightIcon, ShieldCheckIcon, TerminalIcon} from '@primer/octicons-react'
import {Button, Heading, Label, Text} from '@primer/react'
import Link from 'next/link'

import {Octicon} from '@/components/octicon'
import styles from './own-agent-guide.module.css'

export function OwnAgentGuide() {
  return (
    <main className={styles.page}>
      <Text className={styles.eyebrow}>Agents</Text>
      <Heading as="h1" className={styles.title}>Bring your own compatible agent</Heading>
      <Text className={styles.muted}>
        Review Stack defines the task and result protocol. You decide which local agent produces the stack.
      </Text>

      <div className={styles.grid}>
        <section className={styles.card}>
          <Label variant="accent">Available in Slice 3</Label>
          <Heading as="h2">Own-agent workflow</Heading>
          <p className={styles.muted}>
            Pull an exact-SHA task, generate and validate locally, then push a data-only result for independent verification.
          </p>
          <ol className={styles.steps}>
            <li>Create a <code>generate_stack</code> task for one Review Round.</li>
            <li>Use Codex, Gemini, another compatible agent, or your own tooling.</li>
            <li>Validate and pack the result locally before pushing it.</li>
            <li>Preview the verified immutable revision before activation.</li>
          </ol>
        </section>

        <section className={styles.card}>
          <Label>Deferred</Label>
          <Heading as="h2">Agent profiles and checks</Heading>
          <p className={styles.muted}>
            Repository-default agents, low-level Agent Checks, verdicts, escalation, and human review routing belong to Slice 4. This page does not imply approval or run remote agents.
          </p>
          <div className={styles.boundary}>
            <Octicon icon={ShieldCheckIcon} /> Task bundles contain no credentials, and uploaded content is never executed as code or commands.
          </div>
        </section>
      </div>

      <div className={styles.examples}>
        <Link href="/tasks/task_fixture_waiting"><Button leadingVisual={TerminalIcon}>Open waiting task</Button></Link>
        <Link href="/tasks/task_fixture_invalid"><Button trailingVisual={ArrowRightIcon}>View safe diagnostics</Button></Link>
        <Link href="/tasks/task_fixture_succeeded"><Button trailingVisual={ArrowRightIcon}>View verified result</Button></Link>
      </div>
    </main>
  )
}
