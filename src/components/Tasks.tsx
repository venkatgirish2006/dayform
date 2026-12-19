import { useState } from 'react'
import { ArrowUpRight, Flag, Plus, Search, X, CheckCheck, ChevronDown } from 'lucide-react'
import { byStart, dayKey, dayLabel, durationLabel, timeLabel } from '../domain/day'
import { categories, type Category, type Task } from '../domain/types'
import { CheckTask, Lock } from './shared'

interface Props {
  tasks: Task[]
  create: () => void
  edit: (t: Task) => void
  toggle: (t: Task) => void
  plan: (day: string) => void
  category: Category | ''
  setCategory: (c: Category | '') => void
}

const filters = ['All', 'Scheduled', 'In queue', 'Completed'] as const
function status(task: Task) {
  return task.done ? 'Completed' : task.start === null ? 'In queue' : 'Scheduled'
}
export default function Tasks({ tasks, create, edit, toggle, plan, category, setCategory }: Props) {
  const [query, setQuery] = useState('')
  const [view, setView] = useState<(typeof filters)[number]>('All')
  const search = query.trim().toLowerCase()
  const matches = tasks.filter(
    t =>
      (!category || t.category === category) && (t.title + ' ' + t.notes).toLowerCase().includes(search),
  )
  const selected = matches.filter(t => view === 'All' || view === status(t)).sort(byStart)
  const groups = new Map<string, Task[]>()
  for (const t of selected) {
    if (!groups.has(t.date)) groups.set(t.date, [])
    groups.get(t.date)!.push(t)
  }
  const today = dayKey()
  const dates = [...groups.keys()].sort(
    (a, b) =>
      Number(a < today) - Number(b < today) || (a < today ? b.localeCompare(a) : a.localeCompare(b)),
  )
  return (
    <>
      <div className="page-head row spread">
        <h1>Tasks</h1>
        <button className="btn primary" onClick={create}>
          <Plus size={18} />
          New task
        </button>
      </div>
      <div className="all-tasks">
        <div className="task-tools row spread">
          <div role="group" aria-label="Filter by status" className="status-tabs row">
            {filters.map(f => (
              <button key={f} className="row" aria-pressed={view === f} onClick={() => setView(f)}>
                {f}
                <span>{f === 'All' ? matches.length : matches.filter(t => status(t) === f).length}</span>
              </button>
            ))}
          </div>
          <div className="row search-tools">
            <div className="search row">
              <Search size={16} />
              <input
                aria-label="Search tasks"
                placeholder="Search tasks or notes"
                value={query}
                onChange={e => setQuery(e.target.value)}
              />
              {query && (
                <button aria-label="Clear search" onClick={() => setQuery('')}>
                  <X size={15} />
                </button>
              )}
            </div>
            <div className={'select-category row ' + category}>
              {category && <span className="dot" />}
              {category || 'All categories'}
              <ChevronDown size={14} />
              <select
                aria-label="Filter by category"
                value={category}
                onChange={e => setCategory(e.target.value as Category | '')}
              >
                <option value="">All categories</option>
                {categories.map(c => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>
        </div>
        {dates.length === 0 && (
          <div className="empty">
            <CheckCheck size={24} />
            <strong>{tasks.length ? 'No matching tasks' : 'No tasks yet'}</strong>
            {tasks.length ? (
              <button
                onClick={() => {
                  setCategory('')
                  setView('All')
                  setQuery('')
                }}
              >
                Clear filters
              </button>
            ) : (
              <button onClick={create}>Add a task</button>
            )}
          </div>
        )}
        {dates.map(d => (
          <section className="task-group" key={d}>
            <div className="row group-head">
              <h2>
                <button className="row" onClick={() => plan(d)}>
                  {d === today ? 'Today' : dayLabel(d, true)}
                  <ArrowUpRight size={15} />
                </button>
              </h2>
              <span>
                {groups.get(d)!.length} {groups.get(d)!.length === 1 ? 'task' : 'tasks'}
              </span>
            </div>
            {groups.get(d)!.map(t => (
              <div key={t.id} className={'row task-row ' + t.category + (t.done ? ' done' : '')}>
                <CheckTask task={t} toggle={toggle} />
                <button onClick={() => edit(t)}>
                  <span className="name row">
                    <strong>{t.title}</strong>
                    <Lock task={t} />
                  </span>
                  <span className="tag row">
                    <span className="dot" />
                    {t.category}
                  </span>
                  <span className={'priority row ' + t.priority}>
                    <Flag size={13} />
                    {t.priority}
                  </span>
                  <span className="task-when">
                    {t.start === null ? (t.done ? 'Completed' : 'In queue') : timeLabel(t.start)}
                  </span>
                  <span className="task-length">{durationLabel(t.duration)}</span>
                </button>
              </div>
            ))}
          </section>
        ))}
      </div>
    </>
  )
}
