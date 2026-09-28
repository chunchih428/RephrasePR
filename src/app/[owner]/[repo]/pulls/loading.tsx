import {LoadingSkeletonView} from '@/components/github/connection-states'

export default function PullRequestRouteLoading() {
  return (
    <div className="page-width">
      <LoadingSkeletonView label="Opening pull request workspace…" />
    </div>
  )
}
