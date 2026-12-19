import { useState } from 'react'
import { ArrowUpRight, ListFilter, Plus, Search } from 'lucide-react'
import { byStart, dayKey, dayLabel, durationLabel, timeLabel } from '../domain/day'
import { categories, type Task } from '../domain/types'
import { CheckTask, Lock } from './shared'

interface Props {
  tasks: Task[]
  create: () => void
  edit: (t: Task) => void
  toggle: (t: Task) => void
  plan: (day: string) => void
}

export default function Tasks({ tasks, create, edit, toggle, plan }: Props) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All')
  const [category, setCategory] = useState('')
  const results = tasks
    .filter(t => {
      const fits =
        filter === 'All' ||
        (filter === 'Completed' ? t.done : !t.done && (filter === 'In queue') === (t.start === null))
      return (
        fits &&
        (!category || t.category === category) &&
        (t.title + ' ' + t.notes).toLowerCase().includes(query.toLowerCase().trim())
      )
    })
    .sort((a, b) => a.date.localeCompare(b.date) || byStart(a, b))
  const groups = new Map<string, Task[]>()
  for (const t of results) {
    if (!groups.has(t.date)) groups.set(t.date, [])
    groups.get(t.date)!.push(t)
  }
  const today = dayKey()
  const dates = Array.from(groups.keys()).sort(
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
      <div className="card all-tasks">
        <div className="filters row">
          <div className="search">
            <Search size={17} />
            <input
              type="search"
              placeholder="Search tasks and notes"
              aria-label="Search tasks"
              value={query}
              onChange={e => setQuery(e.target.value)}
            />
          </div>
          <div className="row">
            <ListFilter size={18} />
            <select
              aria-label="Filter by status"
              value={filter}
              onChange={e => setFilter(e.target.value)}
            >
              {['All', 'Scheduled', 'In queue', 'Completed'].map(name => (
                <option key={name}>{name}</option>
              ))}
            </select>
            <select
              aria-label="Filter by category"
              value={category}
              onChange={e => setCategory(e.target.value)}
            >
              <option value="">All categories</option>
              {categories.map(c => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>
        {!results.length && (
          <div className="empty">
            <Search size={26} />
            <strong>{tasks.length ? 'No matching tasks' : 'No tasks yet'}</strong>
            {tasks.length ? (
              <button
                onClick={() => {
                  setCategory('')
                  setQuery('')
                  setFilter('All')
                }}
              >
                Clear filters
              </button>
            ) : (
              <button onClick={create}>Add a task</button>
            )}
          </div>
        )}
        {dates.map(date => (
          <section key={date}>
            <h2>
              <button className="row" onClick={() => plan(date)}>
                {date === today ? 'Today' : dayLabel(date, true)}
                <ArrowUpRight size={15} />
              </button>
            </h2>
            {groups.get(date)!.map(t => (
              <div className={'task-row row ' + t.category + (t.done ? ' done' : '')} key={t.id}>
                <CheckTask task={t} toggle={toggle} />
                <button onClick={() => edit(t)} className="row">
                  <strong>{t.title}</strong>
                  <Lock task={t} />
                  <span className="tag">{t.category}</span>
                  <span className="task-when">
                    {t.start === null ? (t.done ? 'Done' : 'In queue') : timeLabel(t.start)} ·{' '}
                    {durationLabel(t.duration)}
                  </span>
                </button>
              </div>
            ))}
          </section>
        ))}
      </div>
    </>
  )
}
