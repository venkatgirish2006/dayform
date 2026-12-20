import { useState } from 'react'
import {
  CalendarDays,
  ChartNoAxesColumn,
  ChevronLeft,
  ChevronRight,
  CloudOff,
  HardDrive,
  ListChecks,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Keyboard,
  Check,
} from 'lucide-react'
import { dayKey, dayDate, offsetDate, dayLabel } from '../domain/day'
import { categories, type Category, type Task } from '../domain/types'
import { Modal } from './shared'
import { ThemeToggle } from './ThemeToggle'

const tabs = { Planner: CalendarDays, Tasks: ListChecks, Insights: ChartNoAxesColumn }
export type Tab = keyof typeof tabs

function Month({ date, tasks, pick }: { date: string; tasks: Task[]; pick: (d: string) => void }) {
  const [first, setFirst] = useState(date.slice(0, 7) + '-01')
  const month = dayDate(first)
  const offset = (month.getDay() + 6) % 7
  const lastDay = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const days = Array.from({ length: Math.ceil((offset + lastDay) / 7) * 7 }, (_, i) =>
    offsetDate(first, i - offset),
  )
  const marked = new Set(tasks.map(t => t.date))
  function step(n: number) {
    setFirst(dayKey(new Date(month.getFullYear(), month.getMonth() + n, 1, 12)))
  }
  return (
    <section className="month-grid" aria-label="Calendar">
      <div className="month-title row">
        <h2>{month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</h2>
        <button
          className="icon-btn push"
          disabled={first === '1900-01-01'}
          onClick={() => step(-1)}
          aria-label="Previous month"
        >
          <ChevronLeft size={15} />
        </button>
        <button
          className="icon-btn"
          disabled={first === '2100-12-01'}
          onClick={() => step(1)}
          aria-label="Next month"
        >
          <ChevronRight size={15} />
        </button>
      </div>
      <div className="days">
        {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(w => (
          <span aria-hidden="true" key={w}>
            {w[0]}
          </span>
        ))}
        {days.map(d => (
          <button
            key={d}
            aria-label={dayLabel(d, true)}
            aria-pressed={date === d}
            disabled={d < '1900-01-01' || d > '2100-12-31'}
            aria-current={d === dayKey() ? 'date' : undefined}
            className={
              (d.slice(0, 7) === first.slice(0, 7) ? '' : 'outside ') + (marked.has(d) ? 'marked' : '')
            }
            onClick={() => {
              setFirst(d.slice(0, 7) + '-01')
              pick(d)
            }}
          >
            {Number(d.slice(-2))}
          </button>
        ))}
      </div>
    </section>
  )
}

type Props = {
  tab: Tab
  switchTab: (tab: Tab) => void
  date: string
  pick: (date: string) => void
  tasks: Task[]
  category: Category | ''
  filter: (c: Category | '') => void
  collapsed: boolean
  collapse: () => void
  settings: () => void
  conflict: boolean
  busy: boolean
}

export function Sidebar({
  tab,
  switchTab,
  date,
  pick,
  tasks,
  category,
  filter,
  collapsed,
  collapse,
  settings,
  conflict,
  busy,
}: Props) {
  const [help, showHelp] = useState(false)
  return (
    <header className="sidebar">
      <div className="brand-line row">
        <button className="brand row" aria-label="Dayform" onClick={() => pick(dayKey())}>
          <img src="./mark.svg" alt="" width="32" height="32" />
          <span>Dayform</span>
        </button>
        <button
          className="icon-btn push collapse"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          onClick={collapse}
        >
          {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
        </button>
      </div>
      <nav aria-label="Main">
        {(Object.keys(tabs) as Tab[]).map(key => {
          const Icon = tabs[key]
          return (
            <button
              className="side-button row"
              key={key}
              aria-current={tab === key ? 'page' : undefined}
              aria-label={key}
              title={key}
              onClick={() => switchTab(key)}
            >
              <Icon size={18} />
              <span>{key}</span>
            </button>
          )
        })}
      </nav>
      <Month key={date} date={date} tasks={tasks} pick={pick} />
      <section className="categories" aria-label="Browse tasks by category">
        <h2 className="eyebrow">Categories</h2>
        {categories.map(c => (
          <button
            key={c}
            className={'row ' + c}
            aria-pressed={tab === 'Tasks' && category === c}
            onClick={() => filter(tab === 'Tasks' && category === c ? '' : c)}
          >
            <span className="dot" />
            {c}
            {tab === 'Tasks' && category === c && <Check size={14} className="push" />}
          </button>
        ))}
      </section>
      <div className="side-bottom">
        <ThemeToggle />
        <button
          className="side-button row help"
          title="Keyboard shortcuts"
          aria-label="Keyboard shortcuts"
          onClick={() => showHelp(true)}
        >
          <Keyboard size={18} />
          <span>Shortcuts</span>
        </button>
        <button
          className="side-button row"
          title="Settings and exports"
          aria-label="Settings"
          onClick={settings}
        >
          <Settings size={18} />
          <span>Settings</span>
        </button>
        <div className="saved row" role="status" title="Planner data is stored on this device">
          {conflict ? <CloudOff size={14} /> : <HardDrive size={14} />}
          <span>{conflict ? 'Reload needed' : busy ? 'Saving…' : 'Saved locally'}</span>
        </div>
      </div>
      {help && (
        <Modal title="Keyboard shortcuts" onClose={() => showHelp(false)}>
          <dl className="shortcuts">
            {[
              ['N', 'New task'],
              ['T', 'Jump to today'],
              ['← →', 'Previous or next day in Planner'],
              ['A', 'Auto-plan in Planner'],
              ['1 2 3', 'Planner, Tasks or Insights'],
              ['Esc', 'Close a dialog'],
            ].map(([key, label]) => (
              <div className="row spread" key={key}>
                <dt>{label}</dt>
                <dd>
                  <kbd>{key}</kbd>
                </dd>
              </div>
            ))}
          </dl>
        </Modal>
      )}
    </header>
  )
}
