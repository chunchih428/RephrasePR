import {ProductRoutePlaceholder} from '@/components/product-route-placeholder'

export default async function OverviewPage({
  params,
}: {
  params: Promise<{owner: string; repo: string; number: string}>
}) {
  const {owner, repo, number} = await params
  return (
    <ProductRoutePlaceholder
      eyebrow={`${owner} / ${repo} · PR #${number}`}
      title="Review history overview"
      description="The first coded pass focuses on the core Review Stack workspace. Round history cards will be added after its interaction model is validated."
    />
  )
}
