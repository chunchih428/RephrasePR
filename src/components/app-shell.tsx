'use client'

import {
  BellIcon,
  InboxIcon,
  SearchIcon,
} from '@primer/octicons-react'
import {Avatar, Button, IconButton, TextInput} from '@primer/react'
import Link from 'next/link'
import {usePathname} from 'next/navigation'
import type {ReactNode} from 'react'

import {fixtureWorkspaceHref} from '@/fixtures/workspace'
import {createSvgAvatar} from '@/fixtures/github/avatar'
import {StackIcon} from '@/components/github/ui'

export function AppShell({children}: {children: ReactNode}) {
  const pathname = usePathname()
  const isWorkspace = pathname.includes('/pulls/184')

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
          {isWorkspace ? (
            <nav className="header-breadcrumb" aria-label="Repository breadcrumb">
              <span>/</span>
              <Link href="/repositories">octo-labs</Link>
              <span>/</span>
              <Link href="/octo-labs/checkout-platform/pulls">checkout-platform</Link>
              <span>/</span>
              <Link href={fixtureWorkspaceHref}>#184</Link>
            </nav>
          ) : null}
        </div>

        <div className="header-actions">
          <TextInput
            aria-label="Jump to pull request"
            className="jump-input"
            leadingVisual={SearchIcon}
            placeholder="Jump to a pull request…"
            size="small"
          />
          <Button leadingVisual={InboxIcon} size="small" variant="invisible">
            Tasks
          </Button>
          <IconButton aria-label="Notifications" icon={BellIcon} size="small" variant="invisible" />
          <Avatar
            alt="Signed in as Jerry"
            size={28}
            src={createSvgAvatar('J', '#0969da')}
          />
        </div>
      </header>
      <main className="app-main">{children}</main>
    </div>
  )
}
