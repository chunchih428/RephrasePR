import {notFound} from 'next/navigation'

import {HostedGenerationStarter} from '@/components/agent-tasks/hosted-generation-starter'

export default async function StartHostedGenerationPage({
  searchParams,
}: {
  searchParams: Promise<{reviewRoundId?: string}>
}) {
  const {reviewRoundId} = await searchParams
  if (!reviewRoundId || !/^[A-Za-z0-9_.:-]{1,128}$/.test(reviewRoundId)) notFound()
  return <HostedGenerationStarter reviewRoundId={reviewRoundId} />
}
