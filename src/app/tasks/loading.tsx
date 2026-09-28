import {LoadingSkeletonView} from '@/components/github/connection-states'

export default function TasksLoading() {
  return (
    <div className="page-width">
      <LoadingSkeletonView label="Opening background task…" />
    </div>
  )
}
