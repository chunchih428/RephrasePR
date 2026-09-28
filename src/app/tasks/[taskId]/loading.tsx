import {LoadingSkeletonView} from '@/components/github/connection-states'

export default function AgentTaskLoading() {
  return (
    <div className="page-width">
      <LoadingSkeletonView label="Opening background generation…" />
    </div>
  )
}
