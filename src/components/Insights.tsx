import {
  ArrowUpRight,
  CalendarRange,
  CalendarDays,
  ChartNoAxesColumn,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Inbox,
} from 'lucide-react'
import { dayKey, durationLabel as duration } from '../domain/day'
import { activityScale, offsetDay, percentageLabels, weekReport } from '../domain/insights'
import type { Task } from '../domain/types'
import './insights.css'

type Report = ReturnType<typeof weekReport>
type Props = {
  tasks: Task[]
  date: string
  onDate: (date: string) => void
  onPlan: (date: string) => void
}

function taskCount(count: number) {
  return count + (count === 1 ? ' task' : ' tasks')
}

function label(day: string, options: Intl.DateTimeFormatOptions) {
  return new Date(day + 'T00:00:00Z').toLocaleDateString('en-US', { ...options, timeZone: 'UTC' })
}

function rangeLabel(first: string, last: string) {
  const from = label(first, {
    month: 'short',
    day: 'numeric',
    year: first.slice(0, 4) !== last.slice(0, 4) ? 'numeric' : undefined,
  })
  const to =
    first.slice(0, 7) === last.slice(0, 7)
      ? Number(last.slice(-2)) + ', ' + last.slice(0, 4)
      : label(last, { month: 'short', day: 'numeric', year: 'numeric' })
  return from + ' – ' + to
}

const firstDay = '1900-01-01'
const lastDay = '2100-12-31'

function WeekSummary({ report }: { report: Report }) {
  return (
    <dl className="ins-summary">
      <div>
        <dt>
          <CircleCheck size={16} /> Completed
        </dt>
        <dd>
          <strong>{report.done}</strong> <span>of {taskCount(report.count)}</span>
        </dd>
      </div>
      <div>
        <dt>
          <CalendarDays size={16} /> Scheduled
        </dt>
        <dd>
          <strong>{duration(report.scheduledMinutes)}</strong> <span>{taskCount(report.scheduled)}</span>
        </dd>
      </div>
      <div>
        <dt>
          <Inbox size={16} /> In queue
        </dt>
        <dd>
          <strong>{duration(report.queuedMinutes)}</strong> <span>{taskCount(report.queued)}</span>
        </dd>
      </div>
    </dl>
  )
}

function Activity({ report, date, onDate, onPlan }: Omit<Props, 'tasks'> & { report: Report }) {
  const scale = activityScale(Math.max(...report.days.map(day => day.minutes)))
  const selected = report.days.find(day => day.date === date)!
  return (
    <section className="ins-activity ins-card" aria-labelledby="ins-activity">
      <div className="ins-chart-header">
        <h2 id="ins-activity">Daily activity</h2>
        <div className="ins-key">
          <span>
            <i className="ins-dot ins-done" />
            Completed
          </span>
          <span>
            <i className="ins-dot ins-open" />
            Open
          </span>
        </div>
      </div>
      <p className="ins-subtitle">Estimated time across scheduled and queued tasks.</p>
      <div className="ins-plot" role="group" aria-label="Select a day for details">
        <div className="ins-axis" aria-hidden="true">
          {scale.map(value => (
            <div key={value}>
              <span>{duration(value)}</span>
            </div>
          ))}
        </div>
        {report.days.map(day => {
          const name = label(day.date, { weekday: 'long', month: 'long', day: 'numeric' })
          const description =
            name +
            ' · ' +
            duration(day.doneMinutes) +
            ' completed · ' +
            duration(day.minutes - day.doneMinutes) +
            ' open'
          return (
            <button
              key={day.date}
              className="ins-day"
              disabled={day.date < firstDay || day.date > lastDay}
              aria-pressed={day.date === date}
              aria-label={description}
              onKeyDown={event => {
                if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
                const adjacent =
                  event.key === 'ArrowLeft'
                    ? event.currentTarget.previousElementSibling
                    : event.currentTarget.nextElementSibling
                if (adjacent instanceof HTMLButtonElement && !adjacent.disabled) {
                  event.preventDefault()
                  adjacent.focus()
                  adjacent.click()
                }
              }}
              onClick={() => onDate(day.date)}
            >
              <span className="ins-column" aria-hidden="true">
                {day.minutes > 0 && (
                  <span className="ins-bar" style={{ height: (day.minutes / scale[0]!) * 100 + '%' }}>
                    <span className="ins-height">{duration(day.minutes)}</span>
                    <span
                      className="ins-done"
                      style={{ height: (day.doneMinutes / day.minutes) * 100 + '%' }}
                    />
                  </span>
                )}
              </span>
              <span className="ins-weekday">
                {label(day.date, { weekday: 'short' })}
                <strong>{Number(day.date.slice(-2))}</strong>
              </span>
            </button>
          )
        })}
      </div>
      <div className="ins-detail">
        <div aria-live="polite" aria-atomic="true">
          <h3>{label(date, { weekday: 'long', month: 'short', day: 'numeric' })}</h3>
          <p>
            {selected.count
              ? selected.done +
                ' of ' +
                selected.count +
                ' done · ' +
                duration(selected.minutes) +
                ' total'
              : 'No tasks for this day'}
            {selected.queued > 0 && ' · ' + duration(selected.queuedMinutes) + ' in queue'}
          </p>
        </div>
        <button className="ins-link" onClick={() => onPlan(date)}>
          Open day <ArrowUpRight size={16} />
        </button>
      </div>
    </section>
  )
}

function Breakdown({ report }: { report: Report }) {
  const labels = percentageLabels(report.breakdown.map(item => item.minutes))
  return (
    <section className="ins-breakdown ins-card" aria-labelledby="ins-category">
      <h2 id="ins-category">Time by category</h2>
      <p className="ins-subtitle">Share of the weekly estimate.</p>
      <div className="ins-ring">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          {report.breakdown.map(({ category, share }, i) => {
            const start = report.breakdown.slice(0, i).reduce((sum, c) => sum + c.share, 0)
            // Separate adjacent arcs, without deleting tiny categories.
            const gap = share === 1 ? 0 : Math.min(0.65, share * 25)
            return (
              share > 0 && (
                <circle
                  key={category}
                  className={'ins-' + category}
                  cx="50"
                  cy="50"
                  r="43"
                  pathLength="100"
                  stroke="currentColor"
                  fill="none"
                  strokeWidth="8"
                  strokeDasharray={share * 100 - gap + ' 100'}
                  strokeDashoffset={-start * 100}
                />
              )
            )
          })}
        </svg>
        <div>
          <strong>{duration(report.minutes)}</strong>
          <span>Total time</span>
        </div>
      </div>
      <ul className="ins-rows">
        {report.breakdown.map(({ category, minutes, share }, i) => (
          <li key={category}>
            <i className={'ins-dot ins-' + category} />
            <span>{category}</span>
            <strong>{duration(minutes)}</strong>
            <span>{share > 0 && !labels[i] ? '<1' : labels[i]}%</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function Insights({ tasks, date, onDate, onPlan }: Props) {
  const report = weekReport(tasks, date)
  const start = report.days[0]!.date
  const end = report.days[6]!.date
  const today = dayKey()
  const current = today >= start && today <= end
  const next = offsetDay(date, 7)
  return (
    <div className="ins-page">
      <header className="ins-header">
        <h1>Insights</h1>
        <div className="ins-nav">
          {!current && (
            <button className="ins-this" onClick={() => onDate(today)}>
              This week
            </button>
          )}
          <div className="ins-range">
            <button
              aria-label="Previous week"
              disabled={start <= firstDay}
              onClick={() => onDate(offsetDay(date, -7))}
            >
              <ChevronLeft size={18} />
            </button>
            <span aria-live="polite">
              <CalendarRange size={15} /> {rangeLabel(start, end)}
            </span>
            <button
              aria-label="Next week"
              disabled={end >= lastDay}
              onClick={() => onDate(next > lastDay ? lastDay : next)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </header>
      {report.count ? (
        <div className="ins-body">
          <WeekSummary report={report} />
          <div className="ins-grid">
            <Activity report={report} date={date} onDate={onDate} onPlan={onPlan} />
            <Breakdown report={report} />
          </div>
        </div>
      ) : (
        <section className="ins-empty">
          <div>
            <ChartNoAxesColumn size={32} />
          </div>
          <h2>No tasks this week</h2>
          <p>Add a task to see how your time is divided across days and categories.</p>
          <button onClick={() => onPlan(date)}>
            Open planner <ArrowUpRight size={16} />
          </button>
        </section>
      )}
    </div>
  )
}
