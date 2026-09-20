import {ProductRoutePlaceholder} from '@/components/product-route-placeholder'

export default async function PullRequestsPage({
  params,
}: {
  params: Promise<{owner: string; repo: string}>
}) {
  const {owner, repo} = await params
  return (
    <ProductRoutePlaceholder
      eyebrow={`${owner} / ${repo}`}
      title="Pull requests"
      description="Repository synchronization is outside Slice 0. Open the fixture PR to continue the coded design."
    />
  )
}
