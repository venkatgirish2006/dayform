export const categories = ['Work', 'Personal', 'Health', 'Learning'] as const
export type Category = (typeof categories)[number]
export type Priority = 'high' | 'medium' | 'low'
export interface Task {
  id: string
  title: string
  date: string // local YYYY-MM-DD
  category: Category
  priority: Priority
  duration: number // minutes, in multiples of 5
  start: number | null // minutes since local midnight, null means in queue
  locked: boolean // fixed start
  earliest: number | null // inclusive, optional
  deadline: number | null // latest finish, inclusive
  done: boolean
  notes: string
}
export interface Hours {
  start: number
  end: number
  gap: number // desired free minutes between blocks
}
export interface PlannerData {
  version: 1
  tasks: Task[]
  hours: Hours
  sample: boolean
}
