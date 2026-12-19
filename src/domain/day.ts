import type { Category, PlannerData, Task } from './types'

const pad = (n: number) => String(n).padStart(2, '0')
export const dayKey = (d = new Date()) =>
  [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-')

export const dayDate = (key: string) => new Date(key + 'T12:00:00')
export function offsetDate(key: string, count: number) {
  const date = dayDate(key)
  date.setDate(date.getDate() + count)
  return dayKey(date)
}
export const dayLabel = (key: string, weekday = false) =>
  dayDate(key).toLocaleDateString('en-US', {
    weekday: weekday ? 'long' : undefined,
    month: weekday ? 'long' : 'short',
    day: 'numeric',
    year: dayDate(key).getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
  })
export function durationLabel(minutes: number) {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return [hours ? hours + 'h' : '', rest || !hours ? rest + 'm' : ''].filter(Boolean).join(' ')
}
export function timeLabel(minutes: number, suffix = true) {
  const hour = Math.floor(minutes / 60) % 24
  return (hour % 12 || 12) + ':' + pad(minutes % 60) + (suffix ? (hour < 12 ? ' AM' : ' PM') : '')
}
export const timeRange = (start: number, duration: number) =>
  timeLabel(start, Math.floor(start / 720) !== Math.floor((start + duration) / 720)) +
  ' – ' +
  timeLabel(start + duration)
export const inputTime = (m: number) => pad(Math.floor(m / 60)) + ':' + pad(m % 60)
export function parseTime(text: string) {
  const [h, m] = text.split(':').map(Number)
  return h * 60 + m
}
export const byStart = (a: Task, b: Task) => (a.start ?? 1440) - (b.start ?? 1440)
export const total = (tasks: Task[]) => tasks.reduce((sum, task) => sum + task.duration, 0)
export function newTask(date: string, start: number | null = null): Task {
  return {
    id: crypto.randomUUID(),
    title: '',
    category: 'Work',
    date,
    duration: Math.min(30, 1440 - (start ?? 0)),
    start,
    locked: false,
    priority: 'medium',
    earliest: null,
    deadline: null,
    notes: '',
    done: false,
  }
}

export function sampleData(day: string): PlannerData {
  const tasks: Task[] = []
  function add(
    title: string,
    category: Category,
    start: number | null,
    duration: number,
    overrides: Partial<Task> = {},
  ) {
    tasks.push({
      ...newTask(day),
      id: 'sample-' + tasks.length,
      title,
      category,
      duration,
      start,
      ...overrides,
    })
  }
  add('Morning walk', 'Health', 480, 45, { done: true, priority: 'low' })
  add('Design portfolio update', 'Work', 540, 90, {
    priority: 'high',
    notes: 'Write up the research and design process for the case study.',
  })
  add('Team stand-up', 'Work', 645, 30, { locked: true })
  add('Read a chapter', 'Learning', 690, 45)
  add('Lunch with Maya', 'Personal', 765, 60, { locked: true })
  add('Practice SQL queries', 'Learning', 870, 60)
  add('Review project proposal', 'Work', null, 45, { priority: 'high', deadline: 990 })
  add('Pick up groceries', 'Personal', null, 30, {
    earliest: 960,
    notes: 'Tomatoes, rice, spinach, milk.',
  })
  add('Watch design lecture', 'Learning', null, 60, { priority: 'medium' })
  add('Evening yoga', 'Health', null, 30, { earliest: 1020, priority: 'low' })
  // Seed the selected calendar week so a first visit can explore Insights.
  const monday = offsetDate(day, -((dayDate(day).getDay() + 6) % 7))
  const focus = [
    'Plan the sprint',
    'Build search filters',
    'Write a case study',
    'Polish the landing page',
    'Review open issues',
    'Update résumé',
    'Plan the week',
  ]
  const study = [
    'Learn database joins',
    'Practice graph problems',
    'Watch a TypeScript talk',
    'Read about browser storage',
    'Prepare interview answers',
    'Read a novel',
    'Try a new recipe',
  ]
  for (let i = 0; i < 7; i++) {
    const date = offsetDate(monday, i)
    if (date === day || date < '1900-01-01' || date > '2100-12-31') continue
    const done = date < day
    add(i % 2 ? 'Morning run' : 'Yoga practice', 'Health', 480, i % 2 ? 45 : 30, { date, done })
    add(focus[i], i > 4 ? 'Personal' : 'Work', 540, [90, 120, 90, 150, 90, 60, 45][i], { date, done })
    add(study[i], i === 6 ? 'Personal' : 'Learning', 825, [45, 75, 50, 60, 90, 30, 60][i], {
      date,
      done: done && i % 3 !== 1,
    })
    if (i < 5)
      add(i % 2 ? 'Project sync' : 'Pair programming', 'Work', 960, i % 2 ? 30 : 75, {
        date,
        done,
        locked: true,
      })
  }
  return { version: 1, sample: true, tasks, hours: { start: 480, end: 1140, gap: 5 } }
}
