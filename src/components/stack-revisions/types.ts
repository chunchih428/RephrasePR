export type StackRevisionValidation = 'verified'

export interface StackRevisionSummary {
  id: string
  revisionNumber: number
  title: string
  generator: string
  createdBy: string
  createdAt: string
  createdElapsed: string
  validation: StackRevisionValidation
  unitCount: number
  hierarchySummary: string
  reviewActivityCount: number
}
