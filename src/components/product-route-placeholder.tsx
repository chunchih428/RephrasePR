'use client'

import {ArrowLeftIcon, BeakerIcon, GitPullRequestIcon} from '@primer/octicons-react'
import {Button, Heading, Label, Text} from '@primer/react'
import Link from 'next/link'

import {fixtureWorkspaceHref} from '@/fixtures/workspace'
import {Octicon} from '@/components/octicon'

export function ProductRoutePlaceholder({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string
  title: string
  description: string
}) {
  return (
    <div className="placeholder-page page-width review-workspace-width">
      <div className="placeholder-icon"><Octicon icon={BeakerIcon} size={24} /></div>
      <Label variant="accent">Slice 0 route</Label>
      <Text className="eyebrow">{eyebrow}</Text>
      <Heading as="h1" className="placeholder-title">{title}</Heading>
      <Text className="placeholder-copy">{description}</Text>
      <div className="button-row">
        <Button as={Link} href="/" leadingVisual={ArrowLeftIcon}>Dashboard</Button>
        <Button as={Link} href={fixtureWorkspaceHref} leadingVisual={GitPullRequestIcon} variant="primary">
          Open fixture PR
        </Button>
      </div>
    </div>
  )
}
