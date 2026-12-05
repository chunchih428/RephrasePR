'use client'

import {
  ArrowRightIcon,
  CheckCircleFillIcon,
  ClockIcon,
  GitPullRequestIcon,
  LinkExternalIcon,
  PlusIcon,
  RepoIcon,
  UploadIcon,
} from '@primer/octicons-react'
import {Button, CounterLabel, Heading, Label, ProgressBar, Text} from '@primer/react'
import Link from 'next/link'
import {useState} from 'react'

import {fixtureWorkspace, fixtureWorkspaceHref} from '@/fixtures/workspace'
import {getReviewProgress} from '@/domain/review-stack'
import {Octicon} from '@/components/octicon'
import {BundleUploadModal} from './bundle-upload-modal'

export function Dashboard() {
  const [isUploadOpen, setIsUploadOpen] = useState(false)
  const progress = getReviewProgress(fixtureWorkspace.activeStack.commits)

  return (
    <div className="page-width dashboard-page">
      <section className="page-title-row">
        <div>
          <Text className="eyebrow">Workspace</Text>
          <Heading as="h1" className="dashboard-title">
            Review work
          </Heading>
          <Text className="muted-copy">
            Resume decisions that need you, then leave mechanical verification to your agent.
          </Text>
        </div>
        <div className="button-row">
          <Button leadingVisual={UploadIcon} onClick={() => setIsUploadOpen(true)}>
            Upload result
          </Button>
          <Button leadingVisual={PlusIcon} variant="primary">
            Connect GitHub
          </Button>
        </div>
      </section>

      <BundleUploadModal
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
      />

      <div className="dashboard-grid">
        <section className="dashboard-main" aria-labelledby="assigned-title">
          <div className="section-heading">
            <div>
              <Heading as="h2" id="assigned-title" className="section-title">
                Assigned to me
              </Heading>
              <Text className="muted-caption">4 decisions need attention</Text>
            </div>
            <Link href="/repositories" style={{textDecoration: 'none'}}>
              <Button size="small" variant="invisible" trailingVisual={ArrowRightIcon}>
                View repositories
              </Button>
            </Link>
          </div>

          <Link
            href="/onnxruntime/onnxruntime-qnn/pulls/42/rounds/d79f2c1/stack/stack-qnn-r4"
            className="work-card"
          >
            <div className="work-card-title-row">
              <div className="repo-line">
                <Octicon icon={RepoIcon} />
                <span>onnxruntime / onnxruntime-qnn</span>
              </div>
              <Label variant="success">Current</Label>
            </div>
            <div className="pr-title">
              <Octicon icon={GitPullRequestIcon} className="open-icon" />
              <strong>#42</strong>
              <span>Add QNN HTP FP16 precision quantization and context binary caching</span>
            </div>
            <div className="work-card-meta">
              <span>
                <code>d79f2c1</code> · updated 15 min ago
              </span>
              <span>1 open direction</span>
            </div>
            <div className="progress-grid">
              <div>
                <span className="progress-label">
                  Approval <strong>1/3</strong>
                </span>
                <ProgressBar progress={33.3} />
              </div>
              <div>
                <span className="progress-label">
                  Agent checks <strong>2/2</strong>
                </span>
                <ProgressBar progress={100} />
              </div>
            </div>
          </Link>

          <Link href={fixtureWorkspaceHref} className="work-card" style={{marginTop: '16px'}}>
            <div className="work-card-title-row">
              <div className="repo-line">
                <Octicon icon={RepoIcon} />
                <span>octo-labs / checkout-platform</span>
              </div>
              <Label variant="success">Current</Label>
            </div>
            <div className="pr-title">
              <Octicon icon={GitPullRequestIcon} className="open-icon" />
              <strong>#184</strong>
              <span>{fixtureWorkspace.pullRequest.title}</span>
            </div>
            <div className="work-card-meta">
              <span>
                <code>c31d4a7</code> · updated 14 min ago
              </span>
              <span>2 open directions</span>
            </div>
            <div className="progress-grid">
              <div>
                <span className="progress-label">
                  Approval <strong>{progress.humanApproved}/{progress.humanTotal}</strong>
                </span>
                <ProgressBar progress={progress.humanTotal > 0 ? (progress.humanApproved / progress.humanTotal) * 100 : 0} />
              </div>
              <div>
                <span className="progress-label">
                  Agent checks <strong>{progress.agentChecked}/{progress.agentTotal}</strong>
                </span>
                <ProgressBar progress={(progress.agentChecked / progress.agentTotal) * 100} />
              </div>
            </div>
          </Link>

          <div className="section-heading section-heading-spaced">
            <div>
              <Heading as="h2" className="section-title">
                Recent PR workspaces
              </Heading>
              <Text className="muted-caption">Review history stays bound to an exact SHA.</Text>
            </div>
          </div>

          <div className="workspace-list">
            <Link
              href="/onnxruntime/onnxruntime-qnn/pulls/42/rounds/d79f2c1/stack/stack-qnn-r4"
              className="workspace-row"
            >
              <Octicon icon={GitPullRequestIcon} className="open-icon" size={18} />
              <div>
                <strong>onnxruntime-qnn #42</strong>
                <span>Add QNN HTP FP16 precision quantization and context binary caching</span>
              </div>
              <Label variant="accent">4 changed</Label>
              <Octicon icon={ArrowRightIcon} />
            </Link>
            <Link href={fixtureWorkspaceHref} className="workspace-row">
              <Octicon icon={GitPullRequestIcon} className="open-icon" size={18} />
              <div>
                <strong>checkout-platform #184</strong>
                <span>Extract payment authorization from checkout orchestration</span>
              </div>
              <Label variant="accent">3 changed</Label>
              <Octicon icon={ArrowRightIcon} />
            </Link>
            <div className="workspace-row muted-row">
              <Octicon icon={CheckCircleFillIcon} className="success-icon" size={18} />
              <div>
                <strong>runtime #691</strong>
                <span>Move cache invalidation to the scheduler boundary</span>
              </div>
              <Label>Reviewed</Label>
              <Octicon icon={ArrowRightIcon} />
            </div>
          </div>
        </section>

        <aside className="dashboard-aside" aria-label="Agent tasks and shortcuts">
          <section className="aside-card">
            <div className="section-heading compact">
              <Heading as="h2" className="section-title">Agent tasks</Heading>
              <CounterLabel>2</CounterLabel>
            </div>
            <div className="task-row">
              <span className="task-state task-state-waiting"><Octicon icon={ClockIcon} /></span>
              <div><strong>Generate stack</strong><span>Waiting for local result</span></div>
              <code>tsk_84b</code>
            </div>
            <div className="task-row">
              <span className="task-state task-state-done"><Octicon icon={CheckCircleFillIcon} /></span>
              <div><strong>Check generated client</strong><span>Completed 21 min ago</span></div>
              <code>tsk_71f</code>
            </div>
            <Button block trailingVisual={ArrowRightIcon}>Open agent tasks</Button>
          </section>

          <section className="aside-card quick-start">
            <Text className="eyebrow">Fixture mode</Text>
            <Heading as="h2" className="section-title quick-start-title">Design against a real review shape</Heading>
            <Text className="muted-caption">
              This workspace is local, read-only, and bound to fixture SHAs. No GitHub source is mutated.
            </Text>
            <div style={{display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px'}}>
              <Link
                href="/onnxruntime/onnxruntime-qnn/pulls/42/rounds/d79f2c1/stack/stack-qnn-r4"
                className="inline-link"
              >
                Open QNN PR #42 Workspace <Octicon icon={LinkExternalIcon} />
              </Link>
              <Link href={fixtureWorkspaceHref} className="inline-link">
                Open fixture PR #184 <Octicon icon={LinkExternalIcon} />
              </Link>
            </div>
          </section>
        </aside>
      </div>
    </div>
  )
}
