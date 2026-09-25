'use client'

import {
  AlertIcon,
  BoldIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CodeReviewIcon,
  CodeIcon,
  EyeIcon,
  FileDiffIcon,
  HeadingIcon,
  ItalicIcon,
  KebabHorizontalIcon,
  LinkIcon,
  ListOrderedIcon,
  ListUnorderedIcon,
  MentionIcon,
  PaperclipIcon,
  PlusIcon,
  QuoteIcon,
  SmileyIcon,
  ShieldCheckIcon,
  TasklistIcon,
} from '@primer/octicons-react'
import {Button, IconButton, Label, ProgressBar, Textarea} from '@primer/react'
import Link from 'next/link'
import {Fragment, useEffect, useRef, useState, type FormEvent} from 'react'

import {Octicon} from '@/components/octicon'
import type {
  ChangedFile,
  PullRequestWorkspace,
  ReframedCommit,
  ReviewLevel,
} from '@/domain/review-stack'
import {getChangedLineStats, getReviewProgress} from '@/domain/review-stack'

import styles from './review-workspace.module.css'

interface ReviewWorkspaceProps {
  workspace: PullRequestWorkspace
  initialCommitId?: string
}

type ReviewLaneState = {
  label: string
  tone: 'complete' | 'pending' | 'attention' | 'muted'
}

type PendingComment = {
  id: string
  scope: 'line'
  body: string
  filePath: string
  lineKey: string
  lineLabel: string
}

type ReviewDecision = 'comment' | 'approve' | 'changes_requested'

const levelCopy: Record<ReviewLevel, string> = {
  high: 'High-level',
  low: 'Low-level',
  uncertain: 'Medium-level',
}

function levelDescription(level: ReviewLevel) {
  return level === 'uncertain'
    ? 'Medium-level presentation; classification is uncertain and requires Senior review.'
    : levelCopy[level]
}

function levelVariant(level: ReviewLevel): 'danger' | 'accent' | 'attention' {
  if (level === 'high') return 'danger'
  if (level === 'uncertain') return 'attention'
  return 'accent'
}

function ReviewLevelLabel({level}: {level: ReviewLevel}) {
  return (
    <Label variant={levelVariant(level)} title={levelDescription(level)}>
      {levelCopy[level]}
      {level === 'uncertain' ? (
        <span className={styles.srOnly}> — classification is uncertain and requires Senior review.</span>
      ) : null}
    </Label>
  )
}

function RiskLabel({risk}: {risk: ReframedCommit['risk']}) {
  const label = `${risk[0].toUpperCase()}${risk.slice(1)} risk`
  const variant = risk === 'high' ? 'danger' : risk === 'medium' ? 'attention' : 'success'

  return <Label variant={variant}>{label}</Label>
}

function getAgentReviewState(commit: ReframedCommit): ReviewLaneState {
  if (commit.level !== 'low') return {label: 'Not required', tone: 'muted'}
  if (commit.status === 'agent-checked') return {label: 'Checked', tone: 'complete'}
  if (commit.status === 'agent-warning') return {label: 'Needs attention', tone: 'attention'}
  return {label: 'Pending', tone: 'pending'}
}

function getSeniorReviewState(commit: ReframedCommit): ReviewLaneState {
  if (commit.status === 'senior-approved') return {label: 'Approved', tone: 'complete'}
  if (commit.status === 'agent-warning') return {label: 'Escalated', tone: 'attention'}
  if (commit.level === 'low') return {label: 'Not required', tone: 'muted'}
  return {label: 'Needs review', tone: 'pending'}
}

function ReviewLane({kind, state}: {kind: 'agent' | 'senior'; state: ReviewLaneState}) {
  const label = kind === 'agent' ? 'Agent review' : 'Senior review'
  return (
    <span
      className={`${styles.reviewLane} ${styles[`lane_${state.tone}`]}`}
      aria-label={`${label}: ${state.label}`}
      title={`${label}: ${state.label}`}
    >
      <span className={styles.reviewLaneMark} aria-hidden="true">
        {state.tone === 'complete' ? <CheckIcon size={12} /> : null}
        {state.tone === 'attention' ? <AlertIcon size={12} /> : null}
        {state.tone === 'muted' ? '–' : null}
      </span>
      {label}
    </span>
  )
}

function RecordedReviewCard({kind, state}: {kind: 'agent' | 'senior'; state: ReviewLaneState}) {
  const label = kind === 'agent' ? 'Agent review' : 'Senior review'
  const checked = state.tone === 'complete'
  const supportingCopy = state.tone === 'muted'
    ? 'Not required for this review level'
    : state.tone === 'attention'
      ? 'Recorded evidence needs attention'
      : checked
        ? 'Completion is recorded'
        : 'No completion is recorded'

  return (
    <article className={`${styles.commitFactCard} ${styles[`fact_${state.tone}`]}`}>
      <input
        aria-label={`${label}: ${state.label}`}
        checked={checked}
        className={styles.recordedCheckbox}
        disabled
        readOnly
        type="checkbox"
      />
      <div>
        <span className={styles.commitFactLabel}>{label}</span>
        <strong>{state.label}</strong>
        <small>{supportingCopy}</small>
      </div>
    </article>
  )
}

function CommitFacts({commit}: {commit: ReframedCommit}) {
  const isApproved = commit.status === 'senior-approved'

  return (
    <section className={styles.commitFactsGrid} aria-label="Recorded Rephrased Commit status">
      <RecordedReviewCard kind="agent" state={getAgentReviewState(commit)} />
      <RecordedReviewCard kind="senior" state={getSeniorReviewState(commit)} />
      <article className={`${styles.commitFactCard} ${isApproved ? styles.fact_complete : styles.fact_pending}`}>
        <span className={styles.factIcon} aria-hidden="true">
          {isApproved ? <CheckIcon size={16} /> : <CodeReviewIcon size={16} />}
        </span>
        <div>
          <span className={styles.commitFactLabel}>Approval</span>
          <strong>{isApproved ? 'Approved' : 'Not approved'}</strong>
          <small>
            {isApproved
              ? 'Senior approval is recorded'
              : commit.level === 'low'
                ? 'Agent checks do not grant approval'
                : 'No Senior approval is recorded'}
          </small>
        </div>
      </article>
    </section>
  )
}

function StackSummary({workspace}: {workspace: PullRequestWorkspace}) {
  const commits = workspace.activeStack.commits
  const progress = getReviewProgress(commits)
  const files = commits.flatMap((commit) => commit.files)
  const uniqueFileCount = new Set(files.map((file) => file.path)).size
  const additions = files.reduce((total, file) => total + file.additions, 0)
  const deletions = files.reduce((total, file) => total + file.deletions, 0)

  return (
    <section className={styles.stackSummary} aria-labelledby="review-stack-heading">
      <div className={styles.stackIdentity}>
        <div className={styles.stackTitleLine}>
          <h1 id="review-stack-heading">{workspace.activeStack.title}</h1>
          <Label variant={workspace.activeStack.lifecycle === 'draft' ? 'secondary' : 'accent'}>
            {workspace.activeStack.lifecycle === 'draft' ? 'Draft' : 'Active'}
          </Label>
          {workspace.activeStack.verifiedTree ? (
            <Label variant="success"><Octicon icon={ShieldCheckIcon} /> Tree verified</Label>
          ) : null}
        </div>
        <p className={styles.stackMeta}>
          Generated by {workspace.activeStack.generator} on{' '}
          <time dateTime={workspace.activeStack.createdAt}>{workspace.activeStack.createdAt.slice(0, 10)}</time>
        </p>
        <div className={styles.changeStats} aria-label="Review Stack change totals">
          <strong>{commits.length} Rephrased Commits</strong>
          <span>{uniqueFileCount} changed files</span>
          <span className={styles.additions}>+{additions}</span>
          <span className={styles.deletions}>−{deletions}</span>
        </div>
      </div>
      <div className={styles.progressGroup}>
        <div>
          <span>Senior review <strong>{progress.seniorApproved}/{progress.seniorTotal}</strong></span>
          <ProgressBar progress={progress.seniorTotal === 0 ? 100 : (progress.seniorApproved / progress.seniorTotal) * 100} />
        </div>
        <div>
          <span>Agent review <strong>{progress.agentChecked}/{progress.agentTotal}</strong></span>
          <ProgressBar progress={progress.agentTotal === 0 ? 100 : (progress.agentChecked / progress.agentTotal) * 100} />
        </div>
      </div>
    </section>
  )
}

function CommitSelector({commits, selectedCommit}: {commits: ReframedCommit[]; selectedCommit: ReframedCommit}) {
  const menuRef = useRef<HTMLDetailsElement>(null)

  useEffect(() => {
    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target
      if (target instanceof Node && !menuRef.current?.contains(target)) {
        menuRef.current?.removeAttribute('open')
      }
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && menuRef.current?.open) {
        menuRef.current.removeAttribute('open')
        menuRef.current.querySelector('summary')?.focus()
      }
    }

    document.addEventListener('pointerdown', closeOnOutsidePointer)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [])

  return (
    <section className={styles.commitSelectorBar} aria-label="Rephrased Commit selector">
      <span className={styles.selectorLabel}>Rephrased Commit</span>
      <details className={styles.commitSelector} ref={menuRef}>
        <summary aria-label={`Select Rephrased Commit. Selected ${selectedCommit.title}`}>
          <span className={styles.selectorSequence}>{selectedCommit.sequence}</span>
          <strong>{selectedCommit.title}</strong>
          <ReviewLevelLabel level={selectedCommit.level} />
          <ChevronDownIcon size={14} />
        </summary>
        <div className={styles.commitMenu}>
          {commits.map((commit) => {
            const isSelected = commit.id === selectedCommit.id
            return (
              <Link
                className={`${styles.commitMenuItem} ${isSelected ? styles.selectedCommit : ''}`}
                href={`?commit=${encodeURIComponent(commit.id)}#rephrased-commit`}
                aria-current={isSelected ? 'page' : undefined}
                key={commit.id}
                onClick={() => menuRef.current?.removeAttribute('open')}
              >
                <span className={styles.menuSequence} aria-hidden="true">{commit.sequence}</span>
                <span className={styles.menuCommitContent}>
                  <span className={styles.menuCommitTitle}>
                    <strong>{commit.title}</strong>
                    <ReviewLevelLabel level={commit.level} />
                  </span>
                  <span className={styles.menuReviewStates}>
                    <ReviewLane kind="agent" state={getAgentReviewState(commit)} />
                    <ReviewLane kind="senior" state={getSeniorReviewState(commit)} />
                  </span>
                </span>
              </Link>
            )
          })}
        </div>
      </details>
    </section>
  )
}

type MarkdownInsertion = {
  label: string
  prefix: string
  suffix?: string
  placeholder?: string
  icon: typeof BoldIcon
}

const markdownInsertions: MarkdownInsertion[] = [
  {label: 'Heading', prefix: '### ', icon: HeadingIcon},
  {label: 'Bold', prefix: '**', suffix: '**', placeholder: 'bold text', icon: BoldIcon},
  {label: 'Italic', prefix: '_', suffix: '_', placeholder: 'italic text', icon: ItalicIcon},
  {label: 'Quote', prefix: '> ', icon: QuoteIcon},
  {label: 'Code', prefix: '`', suffix: '`', placeholder: 'code', icon: CodeIcon},
  {label: 'Link', prefix: '[', suffix: '](url)', placeholder: 'link text', icon: LinkIcon},
  {label: 'Bulleted list', prefix: '- ', icon: ListUnorderedIcon},
  {label: 'Numbered list', prefix: '1. ', icon: ListOrderedIcon},
  {label: 'Task list', prefix: '- [ ] ', icon: TasklistIcon},
  {label: 'Mention', prefix: '@', placeholder: 'username', icon: MentionIcon},
]

function InlineCommentComposer({
  ariaLabel,
  lineLabel,
  onAdd,
  onCancel,
}: {
  ariaLabel: string
  lineLabel: string
  onAdd: (body: string) => void
  onCancel: () => void
}) {
  const [body, setBody] = useState('')
  const [mode, setMode] = useState<'write' | 'preview'>('write')
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  function insertMarkdown({prefix, suffix = '', placeholder = ''}: MarkdownInsertion) {
    const textarea = textareaRef.current
    if (!textarea) return

    const start = textarea.selectionStart
    const end = textarea.selectionEnd
    const selection = body.slice(start, end) || placeholder
    const next = `${body.slice(0, start)}${prefix}${selection}${suffix}${body.slice(end)}`
    const selectionStart = start + prefix.length
    const selectionEnd = selectionStart + selection.length
    setBody(next)
    requestAnimationFrame(() => {
      textarea.focus()
      textarea.setSelectionRange(selectionStart, selectionEnd)
    })
  }

  function submit() {
    const value = body.trim()
    if (!value) return
    onAdd(value)
    setBody('')
    setMode('write')
  }

  return (
    <div className={styles.inlineCommentCard}>
      <div className={styles.inlineCommentHeading}>
        <span className={styles.commentAvatar} aria-hidden="true">J</span>
        <strong>Add a comment on line {lineLabel}</strong>
      </div>
      <div className={styles.commentComposer}>
        <div className={styles.composerToolbar}>
          <div className={styles.composerTabs} role="tablist" aria-label={`${ariaLabel} editor mode`}>
            <button type="button" role="tab" aria-selected={mode === 'write'} onClick={() => setMode('write')}>Write</button>
            <button type="button" role="tab" aria-selected={mode === 'preview'} onClick={() => setMode('preview')}>Preview</button>
          </div>
          <div className={styles.markdownToolbar} aria-label="Markdown formatting">
            {markdownInsertions.map((insertion) => {
              const Icon = insertion.icon
              return (
                <button
                  aria-label={insertion.label}
                  disabled={mode !== 'write'}
                  key={insertion.label}
                  onClick={() => insertMarkdown(insertion)}
                  title={insertion.label}
                  type="button"
                >
                  <Icon size={16} />
                </button>
              )
            })}
          </div>
        </div>
        {mode === 'write' ? (
          <Textarea
            aria-label={ariaLabel}
            autoFocus
            block
            className={styles.commentTextarea}
            onChange={(event) => setBody(event.target.value)}
            placeholder="Leave a comment"
            ref={textareaRef}
            resize="vertical"
            rows={6}
            value={body}
          />
        ) : (
          <div className={styles.commentPreview}>{body.trim() || 'Nothing to preview.'}</div>
        )}
      </div>
      <div className={styles.inlineComposerFooter}>
        <span><PaperclipIcon size={16} /> Paste, drop, or click to add files</span>
        <div className={styles.inlineComposerActions}>
          <Button size="small" onClick={onCancel}>Cancel</Button>
          <Button size="small" disabled={!body.trim()} onClick={submit}>Comment</Button>
          <Button size="small" variant="primary" disabled={!body.trim()} onClick={submit}>Start a review</Button>
        </div>
      </div>
    </div>
  )
}

function PendingCommentCard({
  comment,
  onRemove,
}: {
  comment: PendingComment
  onRemove: () => void
}) {
  const [isOpen, setIsOpen] = useState(true)
  const [reply, setReply] = useState('')
  const [replies, setReplies] = useState<string[]>([])

  function submitReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = reply.trim()
    if (!value) return
    setReplies((current) => [...current, value])
    setReply('')
  }

  return (
    <article className={styles.pendingComment}>
      <button
        aria-expanded={isOpen}
        className={styles.pendingThreadToggle}
        onClick={() => setIsOpen((current) => !current)}
        type="button"
      >
        {isOpen ? <ChevronDownIcon size={16} /> : <ChevronRightIcon size={16} />}
        <span>Comment on line <strong>{comment.lineLabel}</strong></span>
      </button>
      {isOpen ? (
        <div className={styles.pendingThreadBody}>
          <div className={styles.pendingCommentHeader}>
            <div className={styles.pendingCommentIdentity}>
              <span className={styles.commentAvatar} aria-hidden="true">J</span>
              <strong>You</strong>
              <span>just now</span>
            </div>
            <div className={styles.pendingCommentActions}>
              <Label variant="attention">Pending</Label>
              <details>
                <summary aria-label={`Actions for pending comment on line ${comment.lineLabel}`}>
                  <KebabHorizontalIcon size={16} />
                </summary>
                <div className={styles.pendingCommentMenu}>
                  <button type="button" onClick={onRemove}>Withdraw pending comment</button>
                </div>
              </details>
            </div>
          </div>
          <p>{comment.body}</p>
          {replies.map((item, index) => <p className={styles.pendingReply} key={`${index}-${item}`}>{item}</p>)}
          <button className={styles.reactionButton} aria-label="Add reaction" type="button"><SmileyIcon size={16} /></button>
          <form className={styles.replyComposer} onSubmit={submitReply}>
            <input
              aria-label={`Reply to comment on line ${comment.lineLabel}`}
              onChange={(event) => setReply(event.target.value)}
              placeholder="Write a reply"
              value={reply}
            />
            {reply.trim() ? <Button size="small" type="submit">Reply</Button> : null}
          </form>
        </div>
      ) : null}
    </article>
  )
}

function FileDiffReview({
  comments,
  file,
  isViewed,
  onAddComment,
  onRemoveComment,
  onViewedChange,
}: {
  comments: PendingComment[]
  file: ChangedFile
  isViewed: boolean
  onAddComment: (comment: Omit<PendingComment, 'id'>) => void
  onRemoveComment: (commentId: string) => void
  onViewedChange: (viewed: boolean) => void
}) {
  const [layout, setLayout] = useState<'unified' | 'split'>('unified')
  const [activeLine, setActiveLine] = useState<number | null>(null)
  const inlineComposerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (activeLine === null) return

    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Node) || inlineComposerRef.current?.contains(target)) return
      if (target instanceof Element) {
        const trigger = target.closest<HTMLButtonElement>('button[data-line-comment-index]')
        if (
          trigger?.dataset.lineCommentFile === file.path &&
          Number(trigger.dataset.lineCommentIndex) === activeLine
        ) {
          return
        }
      }
      setActiveLine(null)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setActiveLine(null)
    }

    document.addEventListener('pointerdown', closeOnOutsidePointer)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [activeLine, file.path])

  return (
    <div className={styles.fileReviewColumn}>
      <section className={styles.diffCard} aria-label={`Diff for ${file.path}`}>
        <header className={styles.diffHeader}>
          <div className={styles.diffFileName}>
            <FileDiffIcon size={16} />
            <strong>{file.path}</strong>
          </div>
          <div className={styles.diffToolbar}>
            <span><b className={styles.additions}>+{file.additions}</b> <b className={styles.deletions}>−{file.deletions}</b></span>
            <div className={styles.layoutToggle} aria-label="Diff layout">
              <button type="button" aria-pressed={layout === 'unified'} onClick={() => setLayout('unified')}>Unified</button>
              <button type="button" aria-pressed={layout === 'split'} onClick={() => setLayout('split')}>Split</button>
            </div>
            <label className={styles.viewedControl}>
              <input type="checkbox" checked={isViewed} onChange={(event) => onViewedChange(event.target.checked)} />
              Viewed
            </label>
            <IconButton aria-label={`Options for ${file.path}`} icon={KebabHorizontalIcon} size="small" variant="invisible" />
          </div>
        </header>

        {file.lines.length === 0 ? (
          <div className={styles.unavailableHunk}>
            Diff hunk is not included in this local fixture. File totals come from the imported snapshot.
          </div>
        ) : layout === 'unified' ? (
          <div className={styles.codeTable} role="table" aria-label={`Code changes in ${file.path}`}>
            <div className={styles.hunkHeader}>@@ review unit change @@</div>
            {file.lines.map((line, index) => {
              const lineLabel = `${line.newLine !== null ? 'R' : 'L'}${line.newLine ?? line.oldLine ?? index + 1}`
              const lineKey = `${index}:${line.oldLine ?? ''}:${line.newLine ?? ''}:${line.kind}`
              const lineComments = comments.filter((comment) => comment.lineKey === lineKey)
              return (
                <Fragment key={`${index}-${line.content}`}>
                  <div className={`${styles.codeLine} ${styles[`line_${line.kind}`]}`} role="row">
                    <span className={styles.lineNumber} role="cell">{line.oldLine ?? ''}</span>
                    <span className={styles.lineNumber} role="cell">{line.newLine ?? ''}</span>
                    <button
                      type="button"
                      className={styles.addLineComment}
                      aria-label={`Add comment on line ${lineLabel}`}
                      aria-expanded={activeLine === index}
                      data-line-comment-file={file.path}
                      data-line-comment-index={index}
                      onClick={() => setActiveLine((current) => current === index ? null : index)}
                    >
                      <PlusIcon size={14} />
                    </button>
                    <span className={styles.lineSign} aria-hidden="true">
                      {line.kind === 'addition' ? '+' : line.kind === 'deletion' ? '−' : ' '}
                    </span>
                    <code role="cell">{line.content || ' '}</code>
                  </div>
                  {lineComments.map((comment) => (
                    <PendingCommentCard
                      comment={comment}
                      key={comment.id}
                      onRemove={() => onRemoveComment(comment.id)}
                    />
                  ))}
                  {activeLine === index ? (
                    <div className={styles.inlineComposer} ref={inlineComposerRef}>
                      <InlineCommentComposer
                        ariaLabel={`Comment on ${file.path} line ${lineLabel}`}
                        lineLabel={lineLabel}
                        onAdd={(body) => {
                          onAddComment({scope: 'line', body, filePath: file.path, lineKey, lineLabel})
                          setActiveLine(null)
                        }}
                        onCancel={() => setActiveLine(null)}
                      />
                    </div>
                  ) : null}
                </Fragment>
              )
            })}
          </div>
        ) : (
          <div className={styles.splitNotice}>
            Split view keeps the same line-comment anchors. The local fixture currently renders the unified hunk preview.
          </div>
        )}
      </section>
    </div>
  )
}

function CommitReviewComposer({
  commit,
  comment,
  decision,
  pendingCommentCount,
  onCommentChange,
  onDecisionChange,
}: {
  commit: ReframedCommit
  comment: string
  decision: ReviewDecision
  pendingCommentCount: number
  onCommentChange: (value: string) => void
  onDecisionChange: (value: ReviewDecision) => void
}) {
  const [notice, setNotice] = useState('')
  const canSeniorApprove = commit.level !== 'low'

  function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const commentCount = pendingCommentCount + (comment.trim() ? 1 : 0)
    setNotice(
      `Previewed ${decision.replace('_', ' ')} with ${commentCount} pending ${commentCount === 1 ? 'comment' : 'comments'}. Fixture mode did not persist or send this review.`,
    )
  }

  return (
    <section className={styles.commitReviewComposer} id="commit-review" aria-labelledby="commit-review-heading">
      <div className={styles.commentSectionHeading}>
        <CodeReviewIcon size={20} />
        <div>
          <h2 id="commit-review-heading">Submit review for this Rephrased Commit</h2>
          <span>{pendingCommentCount} pending inline comments</span>
        </div>
      </div>
      <form onSubmit={submitReview}>
        <div className={styles.commitCommentBox}>
          <div className={styles.composerTabs}><strong>Write</strong><span>Markdown text is supported</span></div>
          <Textarea
            aria-label="Overall comment for this Rephrased Commit"
            block
            className={styles.commitTextarea}
            onChange={(event) => onCommentChange(event.target.value)}
            placeholder="Leave an overall comment about this Rephrased Commit"
            resize="vertical"
            rows={7}
            value={comment}
          />
        </div>
        <fieldset className={styles.reviewChoices}>
          <legend>Review decision</legend>
          <label>
            <input type="radio" name="review-decision" checked={decision === 'comment'} onChange={() => onDecisionChange('comment')} />
            <span><strong>Comment</strong><small>Submit feedback without an approval decision.</small></span>
          </label>
          <label className={!canSeniorApprove ? styles.disabledChoice : undefined}>
            <input
              type="radio"
              name="review-decision"
              checked={decision === 'approve'}
              disabled={!canSeniorApprove}
              onChange={() => onDecisionChange('approve')}
            />
            <span>
              <strong>Approve commit</strong>
              <small>{canSeniorApprove ? 'Record the Senior review decision.' : 'Low-level commits are completed by Agent review, not Senior approval.'}</small>
            </span>
          </label>
          <label>
            <input type="radio" name="review-decision" checked={decision === 'changes_requested'} onChange={() => onDecisionChange('changes_requested')} />
            <span><strong>Request changes</strong><small>Record that this commit needs changes before approval.</small></span>
          </label>
        </fieldset>
        <div className={styles.submitReviewRow}>
          <span>Local fixture preview: authenticated submission is not wired and no GitHub mutation is sent.</span>
          <Button type="submit" variant="primary">Submit review</Button>
        </div>
        {notice ? <p className={styles.submissionNotice} role="status">{notice}</p> : null}
      </form>
    </section>
  )
}

function CommitReview({commit}: {commit: ReframedCommit}) {
  const [viewedFiles, setViewedFiles] = useState<Set<string>>(() => new Set())
  const [pendingComments, setPendingComments] = useState<PendingComment[]>([])
  const [commitComment, setCommitComment] = useState('')
  const [decision, setDecision] = useState<ReviewDecision>('comment')
  const changedLines = getChangedLineStats(commit)
  const pendingCommentSequence = useRef(0)

  function addPendingComment(comment: Omit<PendingComment, 'id'>) {
    pendingCommentSequence.current += 1
    setPendingComments((current) => [
      ...current,
      {...comment, id: `pending-${pendingCommentSequence.current}`},
    ])
  }

  function removePendingComment(commentId: string) {
    setPendingComments((current) => current.filter((comment) => comment.id !== commentId))
  }

  return (
    <>
      <header className={styles.commitReviewHeader} id="rephrased-commit" tabIndex={-1}>
        <div className={styles.commitReviewTitleRow}>
          <div>
            <span className={styles.commitEyebrow}>Rephrased Commit {commit.sequence}</span>
            <h1>{commit.title}</h1>
            <p>{commit.purpose}</p>
            <div className={styles.commitTitleMeta}>
              <RiskLabel risk={commit.risk} />
              <ReviewLevelLabel level={commit.level} />
              <span
                className={styles.changedLineTotals}
                aria-label={`${changedLines.total} changed lines`}
                title={`${changedLines.total} changed lines across ${commit.files.length} ${commit.files.length === 1 ? 'file' : 'files'}`}
              >
                <span className={styles.additions}>+{changedLines.additions}</span>
                <span className={styles.deletions}>−{changedLines.deletions}</span>
              </span>
            </div>
          </div>
        </div>
        <CommitFacts commit={commit} />
      </header>

      <div className={styles.filesToolbar}>
        <div><FileDiffIcon size={16} /><strong>{commit.files.length} changed {commit.files.length === 1 ? 'file' : 'files'}</strong></div>
        <div className={styles.filesToolbarActions}>
          <span><EyeIcon size={16} /> {viewedFiles.size}/{commit.files.length} viewed</span>
          <Button
            variant="primary"
            onClick={() => document.getElementById('commit-review')?.scrollIntoView({behavior: 'smooth', block: 'start'})}
          >
            Submit review{pendingComments.length > 0 ? ` (${pendingComments.length})` : ''}
          </Button>
        </div>
      </div>

      <details className={styles.reviewContext}>
        <summary>Review context and focused questions</summary>
        <div className={styles.contextGrid}>
          <section><h2>Why it is ordered here</h2><p>{commit.orderingReason}</p></section>
          <section><h2>Classification</h2><p>{commit.classificationReason}</p><span>Agent confidence {Math.round(commit.confidence * 100)}%</span></section>
          <section><h2>Dependencies</h2><p>{commit.dependencies.length > 0 ? commit.dependencies.map((dependency) => dependency.replace('commit-', '')).join(', ') : 'None'}</p></section>
          <section><h2>Review questions</h2><ol>{commit.reviewQuestions.map((question) => <li key={question}>{question}</li>)}</ol></section>
        </div>
      </details>

      <div className={styles.fileDiffStream}>
        {commit.files.map((file) => (
          <FileDiffReview
            comments={pendingComments.filter((comment) => comment.filePath === file.path)}
            file={file}
            isViewed={viewedFiles.has(file.path)}
            key={file.path}
            onAddComment={addPendingComment}
            onRemoveComment={removePendingComment}
            onViewedChange={(viewed) => setViewedFiles((current) => {
              const next = new Set(current)
              if (viewed) next.add(file.path)
              else next.delete(file.path)
              return next
            })}
          />
        ))}
      </div>

      <CommitReviewComposer
        commit={commit}
        comment={commitComment}
        decision={decision}
        pendingCommentCount={pendingComments.length}
        onCommentChange={setCommitComment}
        onDecisionChange={setDecision}
      />
    </>
  )
}

export function ReviewWorkspace({workspace, initialCommitId}: ReviewWorkspaceProps) {
  const commits = workspace.activeStack.commits
  const selectedCommit = commits.find((commit) => commit.id === initialCommitId) ?? commits[0]
  const progress = getReviewProgress(commits)

  return (
    <main className={styles.page}>
      <StackSummary workspace={workspace} />
      {progress.seniorComplete ? (
        <div className={styles.progressNotice} role="status">
          <ShieldCheckIcon size={16} />
          <strong>Senior scope complete</strong>
          <span>
            {progress.overallReady
              ? 'All required review evidence is complete.'
              : `${progress.agentTotal - progress.agentChecked} agent checks and ${progress.humanEscalations} human escalations remain.`}
          </span>
        </div>
      ) : null}
      {selectedCommit ? (
        <section className={styles.commitReviewPane} aria-label={`Review ${selectedCommit.title}`}>
          <CommitSelector commits={commits} selectedCommit={selectedCommit} />
          <CommitReview commit={selectedCommit} key={selectedCommit.id} />
        </section>
      ) : null}
    </main>
  )
}
