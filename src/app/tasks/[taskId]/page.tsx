import {ProductRoutePlaceholder} from '@/components/product-route-placeholder'

export default async function TaskPage({params}: {params: Promise<{taskId: string}>}) {
  const {taskId} = await params
  return (
    <ProductRoutePlaceholder
      eyebrow={`Task ${taskId}`}
      title="Agent task timeline"
      description="This route will show event milestones rather than fake percentage progress when task contracts are introduced in Slice 3."
    />
  )
}
