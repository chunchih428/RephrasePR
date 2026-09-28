'use client'

import {
  BellIcon,
  ChevronDownIcon,
  InboxIcon,
  RepoIcon,
  SearchIcon,
} from '@primer/octicons-react'
import {Avatar, Button, IconButton, TextInput} from '@primer/react'
import Link from 'next/link'
import {usePathname, useRouter} from 'next/navigation'
import {useEffect, useRef, useState, type ReactNode} from 'react'

import {StackIcon} from '@/components/github/ui'
import {createSvgAvatar} from '@/fixtures/github/avatar'
import {parseRepositoryPath} from '@/lib/repository-path'

export function AppShell({children}: {children: ReactNode}) {
  const pathname = usePathname()
  const router = useRouter()
  const [jumpText, setJumpText] = useState('')
  const [directoryOpen, setDirectoryOpen] = useState(false)
  const directoryRef = useRef<HTMLDetailsElement>(null)
  const repositoryContext = parseRepositoryPath(pathname)

  useEffect(() => {
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !directoryRef.current?.contains(event.target)) {
        setDirectoryOpen(false)
      }
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDirectoryOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutsidePointer)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [])

  const handleJump = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      const query = jumpText.trim().toLowerCase()
      if (!query || query === 'repo' || query === 'repositories') {
        router.push('/repositories')
      } else if (query.includes('qnn') || query.includes('onnx') || query.includes('42')) {
        router.push('/onnxruntime/onnxruntime-qnn/pulls/42/rounds/d79f2c1/stack/stack-qnn-r4')
      } else if (query.includes('184') || query.includes('checkout') || query.includes('octo')) {
        router.push('/octo-labs/checkout-platform/pulls/184/rounds/c31d4a7/stack/stack-r4')
      } else {
        router.push('/repositories')
      }
    }
  }

  return (
    <div className="app-frame">
      <header className="global-header">
        <div className="header-leading">
          <Link href="/" className="brand-link" aria-label="Review Stack home">
            <span className="brand-mark" aria-hidden="true">
              <StackIcon size={20} />
            </span>
            <span className="brand-name">Review Stack</span>
          </Link>
          <nav className="header-breadcrumb" aria-label="Repository directory">
            <Link href="/repositories">Repositories</Link>
            {repositoryContext ? (
              <>
                <span>/</span>
                <Link href="/repositories">{repositoryContext.owner}</Link>
                <span>/</span>
                <details ref={directoryRef} className="header-directory" open={directoryOpen}>
                  <summary
                    aria-label={`Switch repository. Current ${repositoryContext.owner}/${repositoryContext.repository}`}
                    aria-expanded={directoryOpen}
                    onClick={(event) => {
                      event.preventDefault()
                      setDirectoryOpen((open) => !open)
                    }}
                  >
                    <span className="header-directory-name">{repositoryContext.repository}</span>
                    <ChevronDownIcon size={14} />
                  </summary>
                  <div className="header-directory-menu">
                    <span className="header-directory-label">Repository directory</span>
                    <Link href="/repositories" onClick={() => setDirectoryOpen(false)}>
                      <RepoIcon size={16} /> All repositories
                    </Link>
                    <Link
                      href={`/${repositoryContext.owner}/${repositoryContext.repository}/pulls`}
                      aria-current="page"
                      onClick={() => setDirectoryOpen(false)}
                    >
                      <RepoIcon size={16} />
                      {`${repositoryContext.owner}/${repositoryContext.repository}`}
                    </Link>
                  </div>
                </details>
                {repositoryContext.number ? (
                  <>
                    <span>/</span>
                    <Link href={`/${repositoryContext.owner}/${repositoryContext.repository}/pulls/${repositoryContext.number}/overview`}>
                      #{repositoryContext.number}
                    </Link>
                  </>
                ) : null}
              </>
            ) : null}
          </nav>
        </div>

        <div className="header-actions">
          <TextInput
            aria-label="Jump to pull request"
            className="jump-input"
            leadingVisual={SearchIcon}
            placeholder="Jump to a pull request…"
            size="small"
            value={jumpText}
            onChange={(e) => setJumpText(e.target.value)}
            onKeyDown={handleJump}
          />
          <Link href="/tasks/task_fixture_waiting" style={{textDecoration: 'none'}}>
            <Button leadingVisual={InboxIcon} size="small" variant="invisible">
              Tasks
            </Button>
          </Link>
          <IconButton aria-label="Notifications" icon={BellIcon} size="small" variant="invisible" />
          <Avatar
            alt="Signed in as Jerry"
            size={28}
            src={createSvgAvatar('JR')}
          />
        </div>
      </header>
      <main className="app-main">{children}</main>
    </div>
  )
}
