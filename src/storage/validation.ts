import { z } from 'zod'
import { categories, type PlannerData, type Task } from '../domain/types'

const minutes = (min = 0, max = 1440) =>
  z.number().int().min(min).max(max).multipleOf(5, 'Use a multiple of five minutes.')

const taskSchema = z.strictObject({
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/, 'Use a valid task ID.'),
  title: z
    .string()
    .min(1, 'Enter a title.')
    .max(100)
    .refine(value => value === value.trim(), 'Remove spaces around the title.'),
  date: z.iso
    .date()
    .refine(
      value => value >= '1900-01-01' && value <= '2100-12-31',
      'Choose a date from 1900 through 2100.',
    ),
  category: z.enum(categories),
  priority: z.enum(['high', 'medium', 'low']),
  duration: minutes(5),
  start: minutes(0, 1435).nullable(),
  locked: z.boolean(),
  earliest: minutes(0, 1435).nullable(),
  deadline: minutes(5).nullable(),
  done: z.boolean(),
  notes: z.string().max(2000),
}) satisfies z.ZodType<Task>

const schema = z.strictObject({
  version: z.literal(1, 'This planner uses an unsupported backup version.'),
  tasks: z.array(taskSchema),
  hours: z.strictObject({
    start: minutes(0, 1435),
    end: minutes(5),
    gap: minutes(0, 60),
  }),
  sample: z.boolean(),
}) satisfies z.ZodType<PlannerData>

// The grid contains only 288 cells per date. Track occupied cells to check
// overlaps in linear time without reordering the task queue.
function checkSchedule(tasks: Task[]) {
  const ids = new Set<string>()
  const dates = new Map<string, Map<number, string>>()
  for (const task of tasks) {
    const { id, title, date, start, duration, locked } = task
    if (ids.has(id)) throw new Error(`“${title}” has a duplicate task ID.`)
    ids.add(id)

    const earliest = task.earliest ?? 0
    const deadline = task.deadline ?? 1440
    if (earliest + duration > deadline) {
      throw new Error(`“${title}” needs a longer time window.`)
    }
    if (start === null) {
      if (locked) throw new Error(`Set a start time before locking “${title}”.`)
      continue
    }
    if (start < earliest || start + duration > deadline) {
      throw new Error(`“${title}” must fit within its time window and finish by midnight.`)
    }

    const busy = dates.get(date) ?? new Map<number, string>()
    for (let minute = start; minute < start + duration; minute += 5) {
      const other = busy.get(minute)
      if (other) throw new Error(`“${title}” overlaps “${other}” on ${date}.`)
      busy.set(minute, title)
    }
    dates.set(date, busy)
  }
}

// Parse once before any asynchronous database work. Zod returns a separate
// object, so edits while a save is queued cannot change the checked snapshot.
export function readPlanner(value: unknown): PlannerData {
  const result = schema.safeParse(value)
  if (!result.success) {
    const issue = result.error.issues[0]!
    const [section, index, field] = issue.path
    const location =
      section === 'tasks' && typeof index === 'number'
        ? `Task ${index + 1}${field ? ` (${String(field)})` : ''}`
        : issue.path.map(String).join('.') || 'Planner'
    throw new Error(`${location} — ${issue.message}`)
  }
  const { tasks, hours } = result.data
  if (hours.end - hours.start < 60) {
    throw new Error('Choose planning hours at least one hour apart.')
  }
  checkSchedule(tasks)
  return result.data
}

export function validateData(data: PlannerData): void {
  readPlanner(data)
}

export function parseBackup(text: string): PlannerData {
  let value: unknown
  try {
    value = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    throw new Error('The file is not valid JSON. Choose a Dayform backup.')
  }
  return readPlanner(value)
}
