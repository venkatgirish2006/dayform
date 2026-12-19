import { useEffect, useRef, useState, type DragEvent } from 'react'
import {
  ArrowDownUp,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Flag,
  GripVertical,
  Inbox,
  ListTodo,
  Plus,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react'
import {
  dayDate,
  dayKey,
  dayLabel,
  durationLabel,
  offsetDate,
  timeLabel,
  timeRange,
  total,
} from '../domain/day'
import { makeTimeline } from '../domain/timeline'
import type { Hours, Task } from '../domain/types'
import { CheckTask, Lock, Summary, TaskIcon } from './shared'

interface Props {
  date: string
  hours: Hours
  tasks: Task[]
  go: (date: string) => void
  create: (m?: number) => void
  edit: (task: Task) => void
  toggle: (task: Task) => void
  move: (task: Task, m: number | null) => void
  auto: () => void
  settings: () => void
  sample: boolean
  clear: () => void
}

export function DateBar({ date, go, create }: Pick<Props, 'date' | 'go' | 'create'>) {
  const calendar = useRef<HTMLInputElement>(null)
  const today = date === dayKey()
  return (
    <div className="page-head row spread">
      <div className="date-nav row">
        <div className="date-picker">
          <h1>
            <button
              onClick={() => {
                const input = calendar.current
                if (!input) return
                if (typeof input.showPicker === 'function') input.showPicker()
                else {
                  input.focus()
                  input.click()
                }
              }}
              aria-label={'Choose date, ' + dayLabel(date, true)}
            >
              <span className="long-date">{dayLabel(date, true)}</span>
              <span className="short-date">
                {dayDate(date).toLocaleDateString('en-US', {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                })}
              </span>
              <ChevronDown size={18} />
            </button>
          </h1>
          <input
            tabIndex={-1}
            ref={calendar}
            type="date"
            aria-label="Jump to date"
            value={date}
            min="1900-01-01"
            max="2100-12-31"
            onChange={e => {
              if (e.target.value && e.target.validity.valid) go(e.target.value)
            }}
          />
        </div>
        <div className="stepper row">
          <button
            aria-label="Previous day"
            disabled={date === '1900-01-01'}
            onClick={() => go(offsetDate(date, -1))}
          >
            <ChevronLeft size={16} />
          </button>
          <button className="today" disabled={today} onClick={() => go(dayKey())}>
            Today
          </button>
          <button
            aria-label="Next day"
            disabled={date === '2100-12-31'}
            onClick={() => go(offsetDate(date, 1))}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
      <button className="btn primary new-task" onClick={() => create()} aria-label="New task">
        <Plus size={18} />
        <span>New task</span>
      </button>
    </div>
  )
}

const transferKey = 'application/dayform-task'
function drag(event: DragEvent, task: Task) {
  event.dataTransfer.setData(transferKey, task.id)
  event.dataTransfer.effectAllowed = 'move'
}
function transferred(event: DragEvent, tasks: Task[]) {
  const id = event.dataTransfer.getData(transferKey)
  return tasks.find(t => t.id === id && !t.locked && !t.done)
}

function Timeline({ tasks, hours, create, toggle, edit, move, settings, date }: Props) {
  const { blocks, ticks, position, start, end, minuteAt } = makeTimeline(tasks, hours)
  const [now, setNow] = useState(() => new Date())
  const [target, setTarget] = useState<number | null>(null)
  const minute = now.getHours() * 60 + now.getMinutes()
  const showNow = dayKey(now) === date && minute > start && minute < end
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000)
    return () => clearInterval(timer)
  }, [])
  const hit = (e: DragEvent | React.MouseEvent) =>
    minuteAt(e.clientY - e.currentTarget.getBoundingClientRect().top)
  return (
    <section className="card schedule" aria-label="Daily schedule">
      <div className="card-head row">
        <CalendarDays size={20} />
        <h2>Schedule</h2>
        <span className="muted planned">{durationLabel(total(blocks))} planned</span>
        <button
          className="icon-btn push"
          aria-label="Planning hours"
          title="Planning hours"
          onClick={settings}
        >
          <SlidersHorizontal size={17} />
        </button>
      </div>
      <div
        className="timeline"
        style={{ height: position(end) }}
        onClick={e => {
          if (e.target === e.currentTarget) create(hit(e))
        }}
        onDragOver={e => {
          if (e.dataTransfer.types.includes(transferKey)) {
            e.preventDefault()
            setTarget(hit(e))
          }
        }}
        onDragLeave={e => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setTarget(null)
        }}
        onDrop={e => {
          e.preventDefault()
          setTarget(null)
          const task = transferred(e, tasks)
          if (task) move(task, hit(e))
        }}
      >
        {ticks.map(t => (
          <div className="tick" key={t} style={{ top: position(t) }}>
            <span>{timeLabel(t)}</span>
          </div>
        ))}
        {blocks.map(t => {
          const height = position(t.start + t.duration) - position(t.start)
          return (
            <div
              key={t.id}
              className={
                'event row ' + t.category + (height < 63 ? ' compact' : '') + (t.done ? ' done' : '')
              }
              style={{ top: position(t.start) + 3, height: height - 6 }}
              draggable={!t.locked && !t.done}
              onDragStart={e => drag(e, t)}
            >
              <button className="event-main row" onClick={() => edit(t)}>
                <span className="item-icon">
                  <TaskIcon task={t} />
                </span>
                <span className="item-text">
                  <strong>{t.title}</strong>
                  <small>{timeRange(t.start, t.duration)}</small>
                </span>
                <Lock task={t} />
              </button>
              <CheckTask task={t} toggle={toggle} />
            </div>
          )
        })}
        {!blocks.length && (
          <button className="open-day" onClick={() => create(hours.start)}>
            <Plus size={16} /> Add your first time block
          </button>
        )}
        {showNow && (
          <div
            className="now-line"
            aria-label={'Current time ' + timeLabel(minute)}
            style={{ top: position(minute) }}
          />
        )}
        {target !== null && (
          <div className="drop-line" style={{ top: position(target) }}>
            {timeLabel(target)}
          </div>
        )}
      </div>
    </section>
  )
}

const ranks = { high: 0, medium: 1, low: 2 }
function Queue({ tasks, auto, move, edit, toggle, create }: Props) {
  const [sort, setSort] = useState('added')
  const [over, setOver] = useState(false)
  const queue = tasks.filter(t => t.start === null && !t.done)
  if (sort === 'priority') queue.sort((a, b) => ranks[a.priority] - ranks[b.priority])
  if (sort === 'short') queue.sort((a, b) => a.duration - b.duration)
  if (sort === 'due') queue.sort((a, b) => (a.deadline ?? 1441) - (b.deadline ?? 1441))
  return (
    <section
      className={'card queue' + (over ? ' over' : '')}
      onDragOver={e => {
        if (e.dataTransfer.types.includes(transferKey)) {
          e.preventDefault()
          setOver(true)
        }
      }}
      onDragLeave={e => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false)
      }}
      onDrop={e => {
        e.preventDefault()
        setOver(false)
        const task = transferred(e, tasks)
        if (task && task.start !== null) move(task, null)
      }}
    >
      <div className="card-head row">
        <ListTodo size={20} />
        <h2>Task queue</h2>
        <span className="count">{queue.length}</span>
        <div className="sort icon-btn push" title="Sort queue">
          <ArrowDownUp size={17} />
          <select aria-label="Sort queue" value={sort} onChange={e => setSort(e.target.value)}>
            <option value="added">Date added</option>
            <option value="priority">Priority</option>
            <option value="short">Shortest first</option>
            <option value="due">Deadline</option>
          </select>
        </div>
      </div>
      <div className="queue-list">
        {queue.map(t => (
          <div
            key={t.id}
            className={'queue-item row ' + t.category}
            draggable
            onDragStart={e => drag(e, t)}
          >
            <GripVertical className="grip" size={16} />
            <CheckTask task={t} toggle={toggle} />
            <button className="queue-edit" onClick={() => edit(t)}>
              <strong>{t.title}</strong>
              <span className="queue-meta row">
                <span className="tag">{t.category}</span>
                <span className="row">
                  <Clock3 size={13} />
                  {durationLabel(t.duration)}
                </span>
                {t.priority === 'high' && (
                  <span className="row high" title="High priority">
                    <Flag size={13} fill="currentColor" />
                    High
                  </span>
                )}
              </span>
            </button>
          </div>
        ))}
        {!queue.length && (
          <div className="empty">
            <Inbox size={28} />
            <strong>Queue is clear</strong>
            <span>Add a task to plan it here.</span>
          </div>
        )}
      </div>
      <div className="queue-footer">
        <button className="add-queue row" onClick={() => create()}>
          <Plus size={16} />
          Add to queue
        </button>
        <button className="btn auto" onClick={auto}>
          <Sparkles size={17} />
          Auto-plan
        </button>
      </div>
    </section>
  )
}

export default function Planner(props: Props) {
  const [queue, setQueue] = useState(false)
  const count = props.tasks.filter(t => !t.done && t.start === null).length
  return (
    <>
      <DateBar {...props} />
      <div className={'planner-layout' + (queue ? ' show-queue' : '')}>
        <div className="segmented mobile-switch">
          <button aria-pressed={!queue} onClick={() => setQueue(false)}>
            Schedule
          </button>
          <button aria-pressed={queue} onClick={() => setQueue(true)}>
            Task queue ({count})
          </button>
        </div>
        <Timeline {...props} />
        <aside>
          <Summary tasks={props.tasks} />
          <Queue {...props} />
          {props.sample && (
            <div className="sample-note">
              Includes sample tasks. <button onClick={props.clear}>Remove samples</button>
            </div>
          )}
        </aside>
      </div>
    </>
  )
}
