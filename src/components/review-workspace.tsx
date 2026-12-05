'use client'

import {
  AlertIcon,
  BoldIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  CommentDiscussionIcon,
  CodeReviewIcon,
  CodeIcon,
  EyeIcon,
  FileDiffIcon,
  GearIcon,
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
  TasklistIcon,
  XIcon,
} from '@primer/octicons-react'
import {Button, IconButton, Label, ProgressBar, Textarea} from '@primer/react'
import Link from 'next/link'
import {Fragment, useEffect, useId, useRef, useState, type FormEvent} from 'react'

import type {
  ChangedFile,
  DiffLine,
  FileReaderGuide,
  PullRequestWorkspace,
  ReframedCommit,
  ReviewLevel,
} from '@/domain/review-stack'
import {getChangedLineStats} from '@/domain/review-stack'
import type {ReviewCommentInput, SubmittedReviewComment} from '@/domain/review-comments'
import {
  remainingHiddenContext,
  revealDiffContext,
  type ContextExpansionDirection,
  type ContextExpansionTarget,
  type ContextReveal,
} from './diff-context-expansion'
import {alignSplitDiffLines, type IndexedDiffLine} from './split-diff-alignment'

import styles from './review-workspace.module.css'

interface ReviewWorkspaceProps {
  workspace: PullRequestWorkspace
  initialCommitId?: string
  initialReviewStates?: Record<string, HumanReviewViewState>
  initialSubmittedComments?: Record<string, SubmittedReviewComment[]>
  initialViewedFiles?: Record<string, string[]>
  submitReview?: SubmitReview
  setFileViewed?: SetFileViewed
  expandContext?: ExpandContext
}

type ExpandContext = (input: {
  reframedCommitId: string
  filePath: string
  gapAfterLineIndex: number
}) => Promise<{lines: DiffLine[]}>

type ExpandedGap = ContextReveal & {
  readonly lines: DiffLine[]
}

type RelatedFileChange = {
  readonly commitId: string
  readonly sequence: number
  readonly title: string
  readonly lines: DiffLine[]
}

type ReviewLaneState = {
  label: string
  tone: 'complete' | 'pending' | 'attention' | 'muted'
}

type PendingLineComment = Extract<ReviewCommentInput, {scope: 'line'}> & {
  id: string
  state: 'pending'
}

type PendingFileComment = Extract<ReviewCommentInput, {scope: 'file'}> & {
  id: string
  state: 'pending'
}

type PendingComment = PendingLineComment | PendingFileComment
type DisplayedSubmittedComment = SubmittedReviewComment & {state: 'submitted'}
type DisplayedComment = PendingComment | DisplayedSubmittedComment
type DisplayedLineComment = Extract<DisplayedComment, {scope: 'line'}>
type PendingCommentInput = ReviewCommentInput

function pendingCommentPayload(comment: PendingComment): ReviewCommentInput {
  if (comment.scope === 'file') {
    return {scope: 'file', body: comment.body, filePath: comment.filePath}
  }
  return {
    scope: 'line',
    body: comment.body,
    filePath: comment.filePath,
    lineIndex: comment.lineIndex,
    lineKey: comment.lineKey,
    lineLabel: comment.lineLabel,
    side: comment.side,
    oldLine: comment.oldLine,
    newLine: comment.newLine,
    lineKind: comment.lineKind,
  }
}

type ReviewDecision = 'comment' | 'approve'
type DiffLayout = 'unified' | 'split'

type HumanReviewViewState = {
  status: 'pending' | 'in_review' | 'approved' | 'changes_requested'
  version: number
  updatedAt?: string
}

type SubmitReview = (input: {
  reframedCommitId: string
  expectedVersion: number
  idempotencyKey: string
  decision: ReviewDecision
  overallComment: string
  comments: readonly ReviewCommentInput[]
}) => Promise<HumanReviewViewState & {submittedComments: SubmittedReviewComment[]}>

type SetFileViewed = (input: {
  reframedCommitId: string
  filePath: string
  isViewed: boolean
}) => Promise<{filePath: string; isViewed: boolean; updatedAt: string}>

function applyHumanReviewState(
  commit: ReframedCommit,
  reviewState: HumanReviewViewState | undefined,
): ReframedCommit {
  if (!reviewState) return commit
  return {
    ...commit,
    status: reviewState.status === 'approved' ? 'senior-approved' : 'needs-senior-review',
  }
}

const levelCopy: Record<ReviewLevel, string> = {
  high: 'High-level',
  low: 'Low-level',
  uncertain: 'Medium-level',
}

function levelDescription(level: ReviewLevel) {
  return level === 'uncertain'
    ? 'Medium-level presentation; classification is uncertain and requires approval.'
    : levelCopy[level]
}

function levelVariant(level: ReviewLevel): 'danger' | 'accent' | 'attention' {
  if (level === 'high') return 'danger'
  if (level === 'uncertain') return 'attention'
  return 'accent'
}

function ReviewLevelLabel({level}: {level: ReviewLevel}) {
  return (
    <Label
      className={`${styles.badgeLabel} ${styles[`badgeLevel_${level}`]}`}
      variant={levelVariant(level)}
      title={levelDescription(level)}
    >
      {levelCopy[level]}
      {level === 'uncertain' ? (
        <span className={styles.srOnly}> — classification is uncertain and requires approval.</span>
      ) : null}
    </Label>
  )
}

function RiskLabel({risk}: {risk: ReframedCommit['risk']}) {
  const label = `${risk[0].toUpperCase()}${risk.slice(1)} risk`
  const variant = risk === 'high' ? 'danger' : risk === 'medium' ? 'attention' : 'success'

  return (
    <Label className={`${styles.badgeLabel} ${styles[`badgeRisk_${risk}`]}`} variant={variant}>
      {label}
    </Label>
  )
}

function getAgentReviewState(commit: ReframedCommit): ReviewLaneState {
  if (commit.agentReview) {
    if (commit.agentReview.verdict === 'passed') return {label: 'Checked', tone: 'complete'}
    if (commit.agentReview.verdict === 'failed') return {label: 'Needs attention', tone: 'attention'}
    return {label: 'Unavailable', tone: 'pending'}
  }
  if (commit.level !== 'low') return {label: 'Not required', tone: 'muted'}
  if (commit.status === 'agent-checked') return {label: 'Checked', tone: 'complete'}
  if (commit.status === 'agent-warning') return {label: 'Needs attention', tone: 'attention'}
  return {label: 'Pending', tone: 'pending'}
}

function getApprovalState(commit: ReframedCommit): ReviewLaneState {
  if (commit.status === 'senior-approved') return {label: 'Approved', tone: 'complete'}
  if (commit.status === 'agent-warning') return {label: 'Escalated', tone: 'attention'}
  return {label: 'Pending', tone: 'pending'}
}

function ReviewLane({kind, state}: {kind: 'agent' | 'approval'; state: ReviewLaneState}) {
  const label = kind === 'agent' ? 'Agent review' : 'Approval'
  const accessibleLabel = kind === 'agent' ? `${label} (reference only)` : label
  return (
    <span
      className={`${styles.reviewLane} ${styles[`lane_${state.tone}`]}`}
      aria-label={`${accessibleLabel}: ${state.label}`}
      title={`${accessibleLabel}: ${state.label}`}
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

function RecordedReviewCard({kind, state, evidence}: {
  kind: 'agent' | 'approval'; state: ReviewLaneState; evidence?: ReframedCommit['agentReview']
}) {
  const label = kind === 'agent' ? 'Agent review' : 'Approval'
  const checked = state.tone === 'complete'
  const supportingCopy = kind === 'approval'
    ? state.tone === 'muted'
      ? 'Not required for this review level'
      : state.tone === 'attention'
        ? 'Approval needs attention'
        : checked
          ? 'Approval is recorded'
          : 'No approval is recorded'
    : state.tone === 'muted'
      ? 'No agent reference is required'
      : state.tone === 'attention'
        ? 'Reference evidence needs attention'
        : checked
          ? 'Reference evidence is available'
          : 'No reference evidence is recorded'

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
        {evidence ? <small>{`${evidence.model}: ${evidence.summary}`}</small> : null}
      </div>
    </article>
  )
}

function CommitFacts({commit}: {commit: ReframedCommit}) {
  return (
    <section className={styles.commitFactsGrid} aria-label="Recorded Rephrased Commit status">
      <RecordedReviewCard kind="agent" state={getAgentReviewState(commit)} evidence={commit.agentReview} />
      <RecordedReviewCard kind="approval" state={getApprovalState(commit)} />
    </section>
  )
}

function StackSummary({workspace}: {workspace: PullRequestWorkspace}) {
  const commits = workspace.activeStack.commits
  const reviewedCount = commits.filter((commit) => commit.status === 'senior-approved').length
  const reviewProgress = commits.length === 0 ? 100 : (reviewedCount / commits.length) * 100
  return (
    <section className={styles.stackSummary} aria-labelledby="review-stack-heading">
      <div className={styles.stackIdentity}>
        <div className={styles.stackTitleLine}>
          <h1 id="review-stack-heading">{workspace.activeStack.title}</h1>
        </div>
      </div>
      <div
        className={styles.stackReviewStatus}
        aria-label={`${reviewedCount} of ${commits.length} Rephrased Commits reviewed`}
      >
        <span>
          <strong>{commits.length} Rephrased Commits</strong>
          <span>{reviewedCount}/{commits.length} reviewed</span>
        </span>
        <ProgressBar progress={reviewProgress} />
      </div>
    </section>
  )
}

function CommitSelector({
  commits,
  selectedCommit,
  onSelect,
}: {
  commits: ReframedCommit[]
  selectedCommit: ReframedCommit
  onSelect: (commitId: string) => void
}) {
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
                href={`?commit=${encodeURIComponent(commit.id)}`}
                aria-current={isSelected ? 'page' : undefined}
                key={commit.id}
                onClick={(event) => {
                  menuRef.current?.removeAttribute('open')
                  if (
                    event.button !== 0 ||
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey
                  ) return
                  event.preventDefault()
                  if (!isSelected) onSelect(commit.id)
                }}
                scroll={false}
              >
                <span className={styles.menuSequence} aria-hidden="true">{commit.sequence}</span>
                <span className={styles.menuCommitContent}>
                  <span className={styles.menuCommitTitle}>
                    <strong>{commit.title}</strong>
                    <ReviewLevelLabel level={commit.level} />
                  </span>
                  <span className={styles.menuReviewStates}>
                    <ReviewLane kind="agent" state={getAgentReviewState(commit)} />
                    <ReviewLane kind="approval" state={getApprovalState(commit)} />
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

function ReviewCommentComposer({
  ariaLabel,
  heading,
  onAdd,
  onCancel,
}: {
  ariaLabel: string
  heading: string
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
        <strong>{heading}</strong>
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
  comment: DisplayedComment
  onRemove?: () => void
}) {
  const [isOpen, setIsOpen] = useState(true)
  const [reply, setReply] = useState('')
  const [replies, setReplies] = useState<string[]>([])
  const anchorLabel = comment.scope === 'line' ? `line ${comment.lineLabel}` : `file ${comment.filePath}`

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
        <span>Comment on <strong>{anchorLabel}</strong></span>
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
              <Label variant={comment.state === 'pending' ? 'attention' : 'success'}>
                {comment.state === 'pending' ? 'Pending' : 'Submitted'}
              </Label>
              {comment.state === 'pending' && onRemove ? (
                <details>
                  <summary aria-label={`Actions for pending comment on ${anchorLabel}`}>
                    <KebabHorizontalIcon size={16} />
                  </summary>
                  <div className={styles.pendingCommentMenu}>
                    <button type="button" onClick={onRemove}>Withdraw pending comment</button>
                  </div>
                </details>
              ) : null}
            </div>
          </div>
          <p>{comment.body}</p>
          {replies.map((item, index) => <p className={styles.pendingReply} key={`${index}-${item}`}>{item}</p>)}
          <button className={styles.reactionButton} aria-label="Add reaction" type="button"><SmileyIcon size={16} /></button>
          <form className={styles.replyComposer} onSubmit={submitReply}>
            <input
              aria-label={`Reply to comment on ${anchorLabel}`}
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

const syntaxKeywords = new Set([
  'add_executable', 'add_library', 'async', 'await', 'break', 'case', 'catch', 'class',
  'const', 'constexpr', 'continue', 'default', 'do', 'else', 'enum', 'export', 'extends',
  'false', 'finally', 'for', 'foreach', 'from', 'function', 'if', 'implements', 'import',
  'in', 'include', 'instanceof', 'interface', 'let', 'namespace', 'new', 'null', 'private',
  'protected', 'public', 'readonly', 'return', 'set', 'static', 'string', 'struct', 'switch',
  'template', 'this', 'throw', 'true', 'try', 'type', 'typename', 'using', 'var', 'virtual',
  'void', 'while', 'yield',
])

const syntaxKeywordExpression = [...syntaxKeywords].join('|')

function usesHashComments(path: string) {
  return /(?:^|\/)(?:CMakeLists\.txt|Dockerfile)$/i.test(path) || /\.(?:cmake|py|sh|ya?ml|toml|ini)$/i.test(path)
}

function syntaxTokens(content: string, path: string) {
  const hashToken = usesHashComments(path) ? '#.*$' : '#[A-Za-z_]\\w*'
  const expression = new RegExp(
    `("(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*'|\\\`(?:\\\\.|[^\\\`\\\\])*\\\`|//.*$|/\\*.*?\\*/|\\$\\{[^}]+\\}|\\$[A-Za-z_]\\w*|${hashToken}|\\b(?:${syntaxKeywordExpression})\\b|\\b(?:0x[0-9A-Fa-f]+|\\d+(?:\\.\\d+)?)\\b|\\b[A-Za-z_]\\w*(?=\\s*\\())`,
    'g',
  )
  const tokens: Array<{text: string; kind?: 'comment' | 'function' | 'keyword' | 'number' | 'string' | 'variable'}> = []
  let cursor = 0
  for (const match of content.matchAll(expression)) {
    const index = match.index ?? 0
    if (index > cursor) tokens.push({text: content.slice(cursor, index)})
    const text = match[0]
    const kind = text.startsWith('//') || text.startsWith('/*') || (usesHashComments(path) && text.startsWith('#'))
      ? 'comment'
      : text.startsWith('"') || text.startsWith("'") || text.startsWith('`')
        ? 'string'
        : text.startsWith('$')
          ? 'variable'
          : text.startsWith('#') || syntaxKeywords.has(text)
            ? 'keyword'
            : /^(?:0x[0-9A-Fa-f]+|\d)/.test(text)
              ? 'number'
              : 'function'
    tokens.push({text, kind})
    cursor = index + text.length
  }
  if (cursor < content.length) tokens.push({text: content.slice(cursor)})
  return tokens
}

function HighlightedCode({content, path}: {content: string; path: string}) {
  const visibleContent = content || ' '
  return (
    <code role="cell">
      {syntaxTokens(visibleContent, path).map((token, index) => token.kind ? (
        <span className={styles[`syntax_${token.kind}`]} key={`${index}-${token.text}`}>{token.text}</span>
      ) : token.text)}
    </code>
  )
}

function DiffLayoutSettings({
  layout,
  onChange,
}: {
  layout: DiffLayout
  onChange: (layout: DiffLayout) => void
}) {
  const menuRef = useRef<HTMLDetailsElement>(null)

  useEffect(() => {
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) {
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
    <details className={styles.diffSettings} ref={menuRef}>
      <summary aria-label="Diff settings" title="Diff settings"><GearIcon size={16} /></summary>
      <div className={styles.diffSettingsMenu} role="group" aria-label="Diff layout">
        <strong>Diff view</strong>
        {(['unified', 'split'] as const).map((choice) => (
          <button
            aria-pressed={layout === choice}
            key={choice}
            onClick={() => {
              onChange(choice)
              menuRef.current?.removeAttribute('open')
            }}
            type="button"
          >
            <span className={styles.diffSettingsCheck} aria-hidden="true">
              {layout === choice ? <CheckIcon size={14} /> : null}
            </span>
            <span>
              <b>{choice === 'unified' ? 'Unified' : 'Split'}</b>
              <small>{choice === 'unified' ? 'Changes in one column' : 'Base and change side by side'}</small>
            </span>
          </button>
        ))}
      </div>
    </details>
  )
}

function FileDiffReview({
  comments,
  commitId,
  expandContext,
  file,
  guide,
  isViewed,
  layout,
  relatedChanges,
  onAddComment,
  onRemoveComment,
  onViewedChange,
}: {
  comments: DisplayedComment[]
  commitId: string
  expandContext?: ExpandContext
  file: ChangedFile
  guide?: FileReaderGuide
  isViewed: boolean
  layout: DiffLayout
  relatedChanges: RelatedFileChange[]
  onAddComment: (comment: PendingCommentInput) => void
  onRemoveComment: (commentId: string) => void
  onViewedChange: (viewed: boolean) => void
}) {
  const contentId = useId()
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [activeLine, setActiveLine] = useState<number | null>(null)
  const [fileComposerOpen, setFileComposerOpen] = useState(false)
  const [expandedGaps, setExpandedGaps] = useState<Record<number, ExpandedGap>>({})
  const [expandingGap, setExpandingGap] = useState<number | null>(null)
  const [gapErrors, setGapErrors] = useState<Record<number, string>>({})
  const activeComposerRef = useRef<HTMLDivElement>(null)
  const fileComments = comments.filter((comment) => comment.scope === 'file')

  useEffect(() => {
    if (activeLine === null && !fileComposerOpen) return

    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Node) || activeComposerRef.current?.contains(target)) return
      if (target instanceof Element) {
        const trigger = target.closest<HTMLButtonElement>('button[data-line-comment-index]')
        if (
          trigger?.dataset.lineCommentFile === file.path &&
          Number(trigger.dataset.lineCommentIndex) === activeLine
        ) {
          return
        }
        if (target.closest<HTMLButtonElement>('button[data-file-comment-trigger]')) return
      }
      setActiveLine(null)
      setFileComposerOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActiveLine(null)
        setFileComposerOpen(false)
      }
    }

    document.addEventListener('pointerdown', closeOnOutsidePointer)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [activeLine, file.path, fileComposerOpen])

  function lineIdentity(line: ChangedFile['lines'][number], index: number) {
    return {
      label: `${line.newLine !== null ? 'R' : 'L'}${line.newLine ?? line.oldLine ?? index + 1}`,
      key: `${index}:${line.oldLine ?? ''}:${line.newLine ?? ''}:${line.kind}`,
      side: line.newLine !== null ? 'right' as const : 'left' as const,
    }
  }

  function lineCommentTrigger(lineLabel: string, index: number) {
    return (
      <button
        type="button"
        className={styles.addLineComment}
        aria-label={`Add comment on line ${lineLabel}`}
        aria-expanded={activeLine === index}
        data-line-comment-file={file.path}
        data-line-comment-index={index}
        onClick={() => {
          setFileComposerOpen(false)
          setActiveLine((current) => current === index ? null : index)
        }}
      >
        <PlusIcon size={14} />
      </button>
    )
  }

  function omittedLineCount(index: number) {
    const before = file.lines[index]
    const after = file.lines[index + 1]
    if (
      !before ||
      !after ||
      before.oldLine === null ||
      before.newLine === null ||
      after.oldLine === null ||
      after.newLine === null
    ) return 0
    const oldCount = after.oldLine - before.oldLine - 1
    const newCount = after.newLine - before.newLine - 1
    return oldCount > 0 && oldCount === newCount ? oldCount : 0
  }

  async function expandGap(
    index: number,
    direction: ContextExpansionDirection,
    target: ContextExpansionTarget,
  ) {
    if (!expandContext || expandingGap !== null) return
    setExpandingGap(index)
    setGapErrors((current) => ({...current, [index]: ''}))
    try {
      const loaded = expandedGaps[index]
      const lines = loaded?.lines ?? (await expandContext({
        reframedCommitId: commitId,
        filePath: file.path,
        gapAfterLineIndex: index,
      })).lines
      const reveal = revealDiffContext(
        lines,
        loaded ?? {fromStart: 0, fromEnd: 0},
        direction,
        target,
        {beforeContent: file.lines[index]?.content ?? ''},
      )
      setExpandedGaps((current) => ({...current, [index]: {lines, ...reveal}}))
    } catch (error) {
      setGapErrors((current) => ({
        ...current,
        [index]: error instanceof Error ? error.message : 'The omitted context could not be expanded.',
      }))
    } finally {
      setExpandingGap(null)
    }
  }

  function expandedContextRows(lines: readonly DiffLine[], index: number, split: boolean) {
    if (split) {
      return lines.map((line) => (
        <div className={styles.splitCodeLine} key={`expanded-${index}-${line.newLine}`} role="row">
          <div className={styles.splitPane}>
            <span className={styles.splitLineNumber} role="cell">{line.oldLine}</span>
            <span className={styles.splitCommentSpacer} />
            <span className={styles.lineSign}> </span>
            <HighlightedCode content={line.content} path={file.path} />
          </div>
          <div className={styles.splitPane}>
            <span className={styles.splitLineNumber} role="cell">{line.newLine}</span>
            <span className={styles.splitCommentSpacer} />
            <span className={styles.lineSign}> </span>
            <HighlightedCode content={line.content} path={file.path} />
          </div>
        </div>
      ))
    }
    return lines.map((line) => (
      <div className={`${styles.codeLine} ${styles.line_context}`} key={`expanded-${index}-${line.newLine}`} role="row">
        <span className={styles.lineNumber} role="cell">{line.oldLine}</span>
        <span className={styles.lineNumber} role="cell">{line.newLine}</span>
        <span className={styles.lineSign} aria-hidden="true"> </span>
        <HighlightedCode content={line.content} path={file.path} />
      </div>
    ))
  }

  function relatedChangeRows(change: RelatedFileChange, split: boolean) {
    if (split) {
      return alignSplitDiffLines(change.lines).map((row, index) => {
        return (
          <div className={styles.splitCodeLine} key={`${change.commitId}-${index}`} role="row">
            <div className={`${styles.splitPane} ${row.left?.line.kind === 'deletion' ? styles.relatedDeletion : ''} ${!row.left ? styles.splitPaneEmpty : ''}`}>
              <span className={styles.splitLineNumber} role="cell">{row.left?.line.oldLine ?? ''}</span>
              <span className={styles.splitCommentSpacer} />
              <span className={styles.lineSign}>{row.left?.line.kind === 'deletion' ? '−' : ' '}</span>
              <HighlightedCode content={row.left?.line.content ?? ' '} path={file.path} />
            </div>
            <div className={`${styles.splitPane} ${row.right?.line.kind === 'addition' ? styles.relatedAddition : ''} ${!row.right ? styles.splitPaneEmpty : ''}`}>
              <span className={styles.splitLineNumber} role="cell">{row.right?.line.newLine ?? ''}</span>
              <span className={styles.splitCommentSpacer} />
              <span className={styles.lineSign}>{row.right?.line.kind === 'addition' ? '+' : ' '}</span>
              <HighlightedCode content={row.right?.line.content ?? ' '} path={file.path} />
            </div>
          </div>
        )
      })
    }
    return change.lines.map((line, index) => (
      <div
        className={`${styles.codeLine} ${line.kind === 'addition' ? styles.relatedAddition : line.kind === 'deletion' ? styles.relatedDeletion : styles.relatedContext}`}
        key={`${change.commitId}-${index}`}
        role="row"
      >
        <span className={styles.lineNumber} role="cell">{line.oldLine ?? ''}</span>
        <span className={styles.lineNumber} role="cell">{line.newLine ?? ''}</span>
        <span className={styles.lineSign} aria-hidden="true">
          {line.kind === 'addition' ? '+' : line.kind === 'deletion' ? '−' : ' '}
        </span>
        <HighlightedCode content={line.content} path={file.path} />
      </div>
    ))
  }

  function contextGap(index: number, split = false) {
    const lineCount = omittedLineCount(index)
    if (lineCount === 0) return null
    const expanded = expandedGaps[index]
    const revealedFromStart = expanded?.lines.slice(0, expanded.fromStart) ?? []
    const revealedFromEnd = expanded?.fromEnd
      ? expanded.lines.slice(expanded.lines.length - expanded.fromEnd)
      : []
    const hiddenLineCount = expanded
      ? remainingHiddenContext(expanded.lines.length, expanded)
      : lineCount
    if (expanded && hiddenLineCount === 0) {
      return expandedContextRows(expanded.lines, index, split)
    }
    const error = gapErrors[index]
    return (
      <>
        {revealedFromStart.length > 0
          ? expandedContextRows(revealedFromStart, index, split)
          : null}
        <div className={styles.diffGap} role="row">
          {expandContext ? (
            <div className={styles.diffGapActions}>
              <div className={styles.diffGapDirection}>
                <button
                  aria-label={`Expand 20 lines upward in ${file.path}`}
                  disabled={expandingGap !== null}
                  onClick={() => void expandGap(index, 'up', 'lines')}
                  type="button"
                >
                  <ChevronUpIcon size={14} /> +20 lines
                </button>
                <button
                  aria-label={`Expand upward to function start in ${file.path}`}
                  disabled={expandingGap !== null}
                  onClick={() => void expandGap(index, 'up', 'function')}
                  type="button"
                >
                  <ChevronUpIcon size={14} /> To function start
                </button>
              </div>
              <span>{expandingGap === index ? 'Loading context…' : `${hiddenLineCount} unchanged lines hidden`}</span>
              <div className={styles.diffGapDirection}>
                <button
                  aria-label={`Expand 20 lines downward in ${file.path}`}
                  disabled={expandingGap !== null}
                  onClick={() => void expandGap(index, 'down', 'lines')}
                  type="button"
                >
                  <ChevronDownIcon size={14} /> +20 lines
                </button>
                <button
                  aria-label={`Expand downward to function end in ${file.path}`}
                  disabled={expandingGap !== null}
                  onClick={() => void expandGap(index, 'down', 'function')}
                  type="button"
                >
                  <ChevronDownIcon size={14} /> To function end
                </button>
              </div>
            </div>
          ) : <span>{hiddenLineCount} unchanged lines hidden</span>}
          {error ? <small role="alert">{error}</small> : null}
        </div>
        {revealedFromEnd.length > 0
          ? expandedContextRows(revealedFromEnd, index, split)
          : null}
      </>
    )
  }

  function lineFeedback(line: ChangedFile['lines'][number], index: number, split = false) {
    const identity = lineIdentity(line, index)
    const lineComments = comments.filter(
      (comment): comment is DisplayedLineComment => comment.scope === 'line' && comment.lineKey === identity.key,
    )
    if (lineComments.length === 0 && activeLine !== index) return null

    const content = (
      <>
        {lineComments.length > 0 ? (
          <div className={`${split ? styles.splitCommentThreads : styles.inlineCommentThreads} ${styles[`thread_${line.kind}`]}`}>
            {lineComments.map((comment) => (
              <PendingCommentCard
                comment={comment}
                key={comment.id}
                onRemove={comment.state === 'pending' ? () => onRemoveComment(comment.id) : undefined}
              />
            ))}
          </div>
        ) : null}
        {activeLine === index ? (
          <div
            className={`${split ? styles.splitInlineComposer : styles.inlineComposer} ${styles[`thread_${line.kind}`]}`}
            ref={activeComposerRef}
          >
            <ReviewCommentComposer
              ariaLabel={`Comment on ${file.path} line ${identity.label}`}
              heading={`Add a comment on line ${identity.label}`}
              onAdd={(body) => {
                onAddComment({
                  scope: 'line',
                  body,
                  filePath: file.path,
                  lineIndex: index,
                  lineKey: identity.key,
                  lineLabel: identity.label,
                  side: identity.side,
                  oldLine: line.oldLine,
                  newLine: line.newLine,
                  lineKind: line.kind,
                })
                setActiveLine(null)
              }}
              onCancel={() => setActiveLine(null)}
            />
          </div>
        ) : null}
      </>
    )

    if (!split) return content
    return (
      <div className={styles.splitFeedbackRow}>
        <div className={`${styles.splitFeedbackPane} ${styles[`splitFeedback_${identity.side}`]}`}>
          {content}
        </div>
      </div>
    )
  }

  return (
    <div className={styles.fileReviewColumn}>
      <section className={styles.diffCard} aria-label={`Diff for ${file.path}`}>
        <header className={styles.diffHeader}>
          <div className={styles.diffFileName}>
            <button
              type="button"
              aria-label={`${isCollapsed ? 'Expand' : 'Collapse'} file ${file.path}`}
              aria-controls={contentId}
              aria-expanded={!isCollapsed}
              className={styles.collapseFileButton}
              title={`${isCollapsed ? 'Expand' : 'Collapse'} file`}
              onClick={() => {
                setActiveLine(null)
                setFileComposerOpen(false)
                setIsCollapsed((current) => !current)
              }}
            >
              {isCollapsed ? <ChevronRightIcon size={16} /> : <ChevronDownIcon size={16} />}
            </button>
            <FileDiffIcon size={16} />
            <strong>{file.path}</strong>
          </div>
          <div className={styles.diffToolbar}>
            {file.additions > 0 || file.deletions > 0 ? (
              <span>
                {file.additions > 0 ? <b className={styles.additions}>+{file.additions}</b> : null}
                {file.additions > 0 && file.deletions > 0 ? ' ' : null}
                {file.deletions > 0 ? <b className={styles.deletions}>−{file.deletions}</b> : null}
              </span>
            ) : null}
            <label className={styles.viewedControl}>
              <input
                type="checkbox"
                checked={isViewed}
                onChange={(event) => {
                  const viewed = event.target.checked
                  onViewedChange(viewed)
                  if (viewed) {
                    setActiveLine(null)
                    setFileComposerOpen(false)
                    setIsCollapsed(true)
                  }
                }}
              />
              Viewed
            </label>
            <IconButton
              aria-label={`Comment on file ${file.path}`}
              aria-expanded={fileComposerOpen}
              data-file-comment-trigger="true"
              icon={CommentDiscussionIcon}
              size="small"
              variant="invisible"
              onClick={() => {
                setActiveLine(null)
                setFileComposerOpen((current) => !current)
              }}
            />
            <IconButton aria-label={`Options for ${file.path}`} icon={KebabHorizontalIcon} size="small" variant="invisible" />
          </div>
        </header>

        {!isCollapsed ? <div id={contentId}>
        {guide && (guide.summary || guide.implementationDetails?.length > 0 || guide.reviewFocus.length > 0) ? (
          <section className={styles.fileReaderGuide} aria-label={`Guide for ${file.path}`}>
            <strong className={styles.fileGuideHeading}>Implementation guide</strong>
            {guide.summary ? <p className={styles.fileGuideSummary}>{guide.summary}</p> : null}
            {guide.implementationDetails?.length > 0 ? (
              <dl className={styles.fileImplementationDetails}>
                {guide.implementationDetails.map((detail) => (
                  <div key={`${detail.subject}:${detail.explanation}`}>
                    <dt>{detail.subject}</dt>
                    <dd>{detail.explanation}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            {guide.reviewFocus.length > 0 ? (
              <div className={styles.fileReviewFocus}>
                <strong>Review focus</strong>
                <ul>{guide.reviewFocus.map((focus) => <li key={focus}>{focus}</li>)}</ul>
              </div>
            ) : null}
          </section>
        ) : null}

        {fileComments.length > 0 ? (
          <div className={styles.fileCommentThreads}>
            {fileComments.map((comment) => (
              <PendingCommentCard
                comment={comment}
                key={comment.id}
                onRemove={comment.state === 'pending' ? () => onRemoveComment(comment.id) : undefined}
              />
            ))}
          </div>
        ) : null}
        {fileComposerOpen ? (
          <div className={styles.fileCommentComposer} ref={activeComposerRef}>
            <ReviewCommentComposer
              ariaLabel={`Comment on file ${file.path}`}
              heading="Add a comment on this file"
              onAdd={(body) => {
                onAddComment({scope: 'file', body, filePath: file.path})
                setFileComposerOpen(false)
              }}
              onCancel={() => setFileComposerOpen(false)}
            />
          </div>
        ) : null}

        {file.lines.length === 0 ? (
          <div className={styles.unavailableHunk}>
            Diff hunk is not included in this local fixture. File totals come from the imported snapshot.
          </div>
        ) : layout === 'unified' ? (
          <div className={styles.codeTable} role="table" aria-label={`Code changes in ${file.path}`}>
            <div className={styles.hunkHeader}>@@ review unit change @@</div>
            {file.lines.map((line, index) => {
              const identity = lineIdentity(line, index)
              return (
                <Fragment key={`${index}-${line.content}`}>
                  <div className={`${styles.codeLine} ${styles[`line_${line.kind}`]}`} role="row">
                    <span className={styles.lineNumber} role="cell">{line.oldLine ?? ''}</span>
                    <span className={styles.lineNumber} role="cell">{line.newLine ?? ''}</span>
                    {lineCommentTrigger(identity.label, index)}
                    <span className={styles.lineSign} aria-hidden="true">
                      {line.kind === 'addition' ? '+' : line.kind === 'deletion' ? '−' : ' '}
                    </span>
                    <HighlightedCode content={line.content} path={file.path} />
                  </div>
                  {lineFeedback(line, index)}
                  {contextGap(index)}
                </Fragment>
              )
            })}
          </div>
        ) : (
          <div className={styles.splitCodeTable} role="table" aria-label={`Split code changes in ${file.path}`}>
            <div className={styles.splitHunkHeader}>
              <span>Base</span>
              <span>Rephrased Commit</span>
            </div>
            {alignSplitDiffLines(file.lines).map((row, rowIndex) => {
              const leftIdentity = row.left ? lineIdentity(row.left.line, row.left.index) : null
              const rightIdentity = row.right ? lineIdentity(row.right.line, row.right.index) : null
              const sameContext = row.left?.index === row.right?.index && row.left?.line.kind === 'context'
              const splitPane = (item: IndexedDiffLine | null, side: 'left' | 'right') => {
                const identity = item ? lineIdentity(item.line, item.index) : null
                const expectedSide = side === 'left' ? 'left' : 'right'
                return (
                  <div className={`${styles.splitPane} ${item?.line.kind === 'deletion' ? styles.splitPaneDeletion : ''} ${item?.line.kind === 'addition' ? styles.splitPaneAddition : ''} ${!item ? styles.splitPaneEmpty : ''}`}>
                    <span className={styles.splitLineNumber} role="cell">
                      {item ? (side === 'left' ? item.line.oldLine : item.line.newLine) ?? '' : ''}
                    </span>
                    {identity?.side === expectedSide
                      ? lineCommentTrigger(identity.label, item!.index)
                      : <span className={styles.splitCommentSpacer} />}
                    <span className={styles.lineSign}>
                      {item?.line.kind === 'deletion' ? '−' : item?.line.kind === 'addition' ? '+' : ' '}
                    </span>
                    <HighlightedCode content={item?.line.content ?? ' '} path={file.path} />
                  </div>
                )
              }
              return (
                <Fragment key={`split-${rowIndex}-${row.left?.index ?? 'empty'}-${row.right?.index ?? 'empty'}`}>
                  <div className={styles.splitCodeLine} role="row">
                    {splitPane(row.left, 'left')}
                    {splitPane(row.right, 'right')}
                  </div>
                  {row.left && leftIdentity?.side === 'left'
                    ? lineFeedback(row.left.line, row.left.index, true)
                    : null}
                  {row.right && rightIdentity?.side === 'right'
                    ? lineFeedback(row.right.line, row.right.index, true)
                    : null}
                  {sameContext && row.left ? contextGap(row.left.index, true) : null}
                </Fragment>
              )
            })}
          </div>
        )}

        {relatedChanges.length > 0 ? (
          <section className={styles.relatedChanges} aria-label={`Other Rephrased Commit changes in ${file.path}`}>
            <header className={styles.relatedChangesHeading}>
              <strong>Other Rephrased Commit changes in this file</strong>
              <span>Shown for context; review decisions here apply only to the selected commit.</span>
            </header>
            {relatedChanges.map((change) => (
              <div className={styles.relatedChange} key={change.commitId}>
                <div className={styles.relatedChangeHeader}>
                  <span>Rephrased Commit {change.sequence}</span>
                  <strong>{change.title}</strong>
                </div>
                {layout === 'split' ? (
                  <div className={styles.splitCodeTable} role="table" aria-label={`Context from Rephrased Commit ${change.sequence}`}>
                    {relatedChangeRows(change, true)}
                  </div>
                ) : (
                  <div className={styles.codeTable} role="table" aria-label={`Context from Rephrased Commit ${change.sequence}`}>
                    {relatedChangeRows(change, false)}
                  </div>
                )}
              </div>
            ))}
          </section>
        ) : null}
        </div> : null}
      </section>
    </div>
  )
}

export function CommitReviewDialog({
  commit,
  comment,
  decision,
  pendingComments,
  reviewState,
  submitReview,
  onClose,
  onCommentChange,
  onDecisionChange,
  onRemoveComment,
  onSubmitted,
}: {
  commit: ReframedCommit
  comment: string
  decision: ReviewDecision
  pendingComments: PendingComment[]
  reviewState: HumanReviewViewState
  submitReview?: SubmitReview
  onClose: () => void
  onCommentChange: (value: string) => void
  onDecisionChange: (value: ReviewDecision) => void
  onRemoveComment: (commentId: string) => void
  onSubmitted: (state: HumanReviewViewState, comments: SubmittedReviewComment[]) => void
}) {
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const canApprove = Boolean(submitReview) && reviewState.status !== 'approved'
  const canSubmitComment = Boolean(submitReview) && (pendingComments.length > 0 || comment.trim().length > 0)

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) onClose()
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [isSubmitting, onClose])

  async function submitDecision(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (!submitReview) {
      setError('Authenticated review submission is unavailable for this Review Stack.')
      return
    }
    if (decision === 'comment' && !canSubmitComment) {
      setError('Add an inline, file, or overall comment before submitting a comment review.')
      return
    }
    setIsSubmitting(true)
    try {
      const result = await submitReview({
        reframedCommitId: commit.id,
        expectedVersion: reviewState.version,
        idempotencyKey: crypto.randomUUID(),
        decision,
        overallComment: comment,
        comments: pendingComments.map(pendingCommentPayload),
      })
      onSubmitted(result, result.submittedComments)
      onClose()
    } catch (submissionError) {
      setError(submissionError instanceof Error ? submissionError.message : 'The review could not be recorded.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div
      className={styles.reviewDialogBackdrop}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onClose()
      }}
    >
      <section
        aria-labelledby="commit-review-heading"
        aria-modal="true"
        className={styles.commitReviewDialog}
        id="commit-review"
        role="dialog"
      >
        <header className={styles.reviewDialogHeader}>
          <div className={styles.commentSectionHeading}>
            <CodeReviewIcon size={20} />
            <div>
              <h2 id="commit-review-heading">Submit review for this Rephrased Commit</h2>
              <span>{pendingComments.length} pending {pendingComments.length === 1 ? 'comment' : 'comments'}</span>
            </div>
          </div>
          <IconButton aria-label="Close review dialog" disabled={isSubmitting} icon={XIcon} onClick={onClose} variant="invisible" />
        </header>
        <form onSubmit={submitDecision}>
        {pendingComments.length > 0 ? (
          <section className={styles.pendingReviewSummary} aria-label="Pending comments included in this review">
            <header>
              <strong>Comments included in this review</strong>
              <span>{pendingComments.length}</span>
            </header>
            <div className={styles.pendingReviewCommentList}>
              {pendingComments.map((pending) => (
                <article className={styles.pendingReviewCommentItem} key={pending.id}>
                  <div>
                    <strong>{pending.filePath}</strong>
                    <span>{pending.scope === 'line' ? `Line ${pending.lineLabel}` : 'File comment'}</span>
                  </div>
                  <p>{pending.body}</p>
                  <Button
                    aria-label={`Withdraw pending comment from ${pending.filePath}${pending.scope === 'line' ? ` ${pending.lineLabel}` : ''}`}
                    onClick={() => onRemoveComment(pending.id)}
                    size="small"
                    type="button"
                    variant="invisible"
                  >
                    Withdraw
                  </Button>
                </article>
              ))}
            </div>
          </section>
        ) : null}
        <div className={styles.commitCommentBox}>
          <div className={styles.composerTabs}><strong>Write</strong><span>Markdown text is supported</span></div>
          <Textarea
            aria-label="Overall comment for this Rephrased Commit"
            autoFocus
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
            <span><strong>Comment</strong><small>Submit feedback without approving this Rephrased Commit.</small></span>
          </label>
          <label className={!canApprove ? styles.disabledChoice : undefined}>
            <input
              type="radio"
              name="review-decision"
              checked={decision === 'approve'}
              disabled={!canApprove}
              onChange={() => onDecisionChange('approve')}
            />
            <span>
              <strong>Approve commit</strong>
              <small>{canApprove
                ? 'Record an authorized approval for this exact Review Round and Stack.'
                : !submitReview
                  ? 'Authenticated approval submission is unavailable for this Review Stack.'
                  : 'This Rephrased Commit is already approved.'}</small>
            </span>
          </label>
        </fieldset>
        <div className={styles.submitReviewRow}>
          <span>The review and its comments are recorded in Review Stack only; they do not mutate the GitHub pull request.</span>
          <Button
            disabled={isSubmitting || (decision === 'approve' ? !canApprove : !canSubmitComment)}
            type="submit"
            variant="primary"
          >
            {isSubmitting ? 'Submitting…' : decision === 'approve' ? 'Approve commit' : 'Submit comment'}
          </Button>
        </div>
        {error ? <p className={styles.submissionNotice} role="alert">{error}</p> : null}
      </form>
      </section>
    </div>
  )
}

function CommitReview({
  allCommits,
  commit,
  expandContext,
  initialSubmittedComments,
  initialViewedFiles,
  reviewState,
  setFileViewed,
  submitReview,
  onReviewStateChange,
}: {
  allCommits: ReframedCommit[]
  commit: ReframedCommit
  expandContext?: ExpandContext
  initialSubmittedComments: SubmittedReviewComment[]
  initialViewedFiles: string[]
  reviewState: HumanReviewViewState
  setFileViewed?: SetFileViewed
  submitReview?: SubmitReview
  onReviewStateChange: (state: HumanReviewViewState) => void
}) {
  const [viewedFiles, setViewedFiles] = useState<Set<string>>(() => new Set(initialViewedFiles))
  const [viewedSaveError, setViewedSaveError] = useState('')
  const [pendingComments, setPendingComments] = useState<PendingComment[]>([])
  const [submittedComments, setSubmittedComments] = useState<DisplayedSubmittedComment[]>(
    () => initialSubmittedComments.map((submitted) => ({...submitted, state: 'submitted'})),
  )
  const [commitComment, setCommitComment] = useState('')
  const [decision, setDecision] = useState<ReviewDecision>('comment')
  const [reviewDialogOpen, setReviewDialogOpen] = useState(false)
  const [layout, setLayout] = useState<DiffLayout>('split')
  const changedLines = getChangedLineStats(commit)
  const pendingCommentSequence = useRef(0)
  const viewedMutationSequence = useRef(new Map<string, number>())
  const fileGuideByPath = new Map(commit.fileGuides?.map((guide) => [guide.path, guide]))
  const fileOrder = new Map(commit.fileGuides?.map((guide, index) => [guide.path, index]))
  const orderedFiles = [...commit.files].sort((left, right) =>
    (fileOrder.get(left.path) ?? Number.MAX_SAFE_INTEGER) -
    (fileOrder.get(right.path) ?? Number.MAX_SAFE_INTEGER),
  )

  function addPendingComment(comment: PendingCommentInput) {
    pendingCommentSequence.current += 1
    setPendingComments((current) => [
      ...current,
      {...comment, id: `pending-${pendingCommentSequence.current}`, state: 'pending'},
    ])
  }

  function removePendingComment(commentId: string) {
    setPendingComments((current) => current.filter((comment) => comment.id !== commentId))
  }

  function changeViewed(filePath: string, isViewed: boolean) {
    setViewedFiles((current) => {
      const next = new Set(current)
      if (isViewed) next.add(filePath)
      else next.delete(filePath)
      return next
    })
    setViewedSaveError('')
    if (!setFileViewed) return
    const sequence = (viewedMutationSequence.current.get(filePath) ?? 0) + 1
    viewedMutationSequence.current.set(filePath, sequence)
    void setFileViewed({reframedCommitId: commit.id, filePath, isViewed}).catch(() => {
      if (viewedMutationSequence.current.get(filePath) !== sequence) return
      setViewedFiles((current) => {
        const next = new Set(current)
        if (isViewed) next.delete(filePath)
        else next.add(filePath)
        return next
      })
      setViewedSaveError('Viewed state could not be saved. Please try again.')
    })
  }

  return (
    <>
      <header className={styles.commitReviewHeader} id="rephrased-commit" tabIndex={-1}>
        <div className={styles.commitReviewTitleRow}>
          <div>
            <span className={styles.commitEyebrow}>Rephrased Commit {commit.sequence}</span>
            <h1>{commit.title}</h1>
            <p>{commit.purpose}</p>
          </div>
        </div>
        <div className={styles.filesToolbar}>
          <div className={styles.filesToolbarSummary}>
            <FileDiffIcon size={16} />
            <strong>{commit.files.length} changed {commit.files.length === 1 ? 'file' : 'files'}</strong>
            {changedLines.total > 0 ? (
              <span
                className={styles.changedLineTotals}
                aria-label={`${changedLines.total} changed lines`}
                title={`${changedLines.total} changed lines across ${commit.files.length} ${commit.files.length === 1 ? 'file' : 'files'}`}
              >
                {changedLines.additions > 0 ? <span className={styles.additions}>+{changedLines.additions}</span> : null}
                {changedLines.deletions > 0 ? <span className={styles.deletions}>−{changedLines.deletions}</span> : null}
              </span>
            ) : null}
            <span className={styles.toolbarDivider} aria-hidden="true" />
            <div className={styles.commitTitleMeta}>
              <RiskLabel risk={commit.risk} />
              <ReviewLevelLabel level={commit.level} />
            </div>
          </div>
          <div className={styles.filesToolbarActions}>
            <span><EyeIcon size={16} /> {viewedFiles.size}/{commit.files.length} viewed</span>
            {viewedSaveError ? <span className={styles.viewedSaveError} role="alert">{viewedSaveError}</span> : null}
            <Button
              variant="primary"
              onClick={() => setReviewDialogOpen(true)}
            >
              Submit review{pendingComments.length > 0 ? ` (${pendingComments.length})` : ''}
            </Button>
            <DiffLayoutSettings layout={layout} onChange={setLayout} />
          </div>
        </div>
        <CommitFacts commit={commit} />
      </header>

      {commit.readerGuide ? (
        <details className={styles.readerGuide} open>
          <summary>Guide to this Rephrased Commit</summary>
          <div className={styles.readerGuideBody}>
            <p>{commit.readerGuide.summary}</p>
            {commit.readerGuide.whyItMatters ? (
              <p><strong>Why it matters:</strong> {commit.readerGuide.whyItMatters}</p>
            ) : null}
            {commit.readerGuide.concepts.length > 0 ? (
              <dl className={styles.readerGuideConcepts}>
                {commit.readerGuide.concepts.map((concept) => (
                  <div key={concept.term}>
                    <dt>{concept.term}</dt>
                    <dd>{concept.explanation}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </div>
        </details>
      ) : null}

      <div className={styles.fileDiffStream}>
        {orderedFiles.map((file) => (
          <FileDiffReview
            comments={[...submittedComments, ...pendingComments].filter((comment) => comment.filePath === file.path)}
            commitId={commit.id}
            expandContext={expandContext}
            file={file}
            guide={fileGuideByPath.get(file.path)}
            isViewed={viewedFiles.has(file.path)}
            key={file.path}
            layout={layout}
            relatedChanges={allCommits
              .filter((candidate) => candidate.id !== commit.id)
              .flatMap((candidate) => candidate.files
                .filter((candidateFile) => candidateFile.path === file.path)
                .map((candidateFile) => ({
                  commitId: candidate.id,
                  sequence: candidate.sequence,
                  title: candidate.title,
                  lines: candidateFile.lines,
                })))}
            onAddComment={addPendingComment}
            onRemoveComment={removePendingComment}
            onViewedChange={(viewed) => changeViewed(file.path, viewed)}
          />
        ))}
      </div>

      {reviewDialogOpen ? (
        <CommitReviewDialog
          commit={commit}
          comment={commitComment}
          decision={decision}
          pendingComments={pendingComments}
          reviewState={reviewState}
          submitReview={submitReview}
          onClose={() => setReviewDialogOpen(false)}
          onCommentChange={setCommitComment}
          onDecisionChange={setDecision}
          onRemoveComment={removePendingComment}
          onSubmitted={(state, comments) => {
            onReviewStateChange(state)
            setSubmittedComments((current) => [
              ...current,
              ...comments.map((submitted) => ({...submitted, state: 'submitted' as const})),
            ])
            setPendingComments([])
            setCommitComment('')
          }}
        />
      ) : null}
    </>
  )
}

export function ReviewWorkspace({
  expandContext,
  workspace,
  initialCommitId,
  initialReviewStates = {},
  initialSubmittedComments = {},
  initialViewedFiles = {},
  submitReview,
  setFileViewed,
}: ReviewWorkspaceProps) {
  const [reviewStates, setReviewStates] = useState<Record<string, HumanReviewViewState>>(initialReviewStates)
  const commits = workspace.activeStack.commits.map((commit) => applyHumanReviewState(commit, reviewStates[commit.id]))
  const [selectedCommitId, setSelectedCommitId] = useState(
    () => commits.find((commit) => commit.id === initialCommitId)?.id ?? commits[0]?.id,
  )
  const selectedCommit = commits.find((commit) => commit.id === selectedCommitId) ?? commits[0]
  const effectiveWorkspace = {
    ...workspace,
    activeStack: {...workspace.activeStack, commits},
  }

  useEffect(() => {
    const availableCommitIds = new Set(workspace.activeStack.commits.map((commit) => commit.id))
    const selectFromHistory = () => {
      const requested = new URL(window.location.href).searchParams.get('commit')
      setSelectedCommitId(
        requested && availableCommitIds.has(requested)
          ? requested
          : workspace.activeStack.commits[0]?.id,
      )
    }
    window.addEventListener('popstate', selectFromHistory)
    return () => window.removeEventListener('popstate', selectFromHistory)
  }, [workspace.activeStack.commits])

  function selectCommit(commitId: string) {
    setSelectedCommitId(commitId)
    const destination = new URL(window.location.href)
    destination.searchParams.set('commit', commitId)
    destination.hash = ''
    window.history.pushState(null, '', destination)
  }

  return (
    <main className={`review-workspace-width ${styles.page}`}>
      <StackSummary workspace={effectiveWorkspace} />
      {selectedCommit ? (
        <section className={styles.commitReviewPane} aria-label={`Review ${selectedCommit.title}`}>
          <CommitSelector commits={commits} selectedCommit={selectedCommit} onSelect={selectCommit} />
          <CommitReview
            allCommits={commits}
            commit={selectedCommit}
            expandContext={expandContext}
            initialSubmittedComments={initialSubmittedComments[selectedCommit.id] ?? []}
            initialViewedFiles={initialViewedFiles[selectedCommit.id] ?? []}
            key={selectedCommit.id}
            reviewState={reviewStates[selectedCommit.id] ?? {
              status: selectedCommit.status === 'senior-approved' ? 'approved' : 'pending',
              version: 0,
            }}
            submitReview={submitReview}
            setFileViewed={setFileViewed}
            onReviewStateChange={(state) => setReviewStates((current) => ({
              ...current,
              [selectedCommit.id]: state,
            }))}
          />
        </section>
      ) : null}
    </main>
  )
}
