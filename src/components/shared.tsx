import { useEffect, useId, useRef, type ReactNode } from 'react'
import {
  BookOpen,
  BriefcaseBusiness,
  Check,
  Coffee,
  Dumbbell,
  Footprints,
  GraduationCap,
  Heart,
  House,
  Leaf,
  LockKeyhole,
  MonitorPlay,
  PencilRuler,
  ShoppingBasket,
  Users,
  X,
} from 'lucide-react'
import type { Task } from '../domain/types'

const iconRules: [RegExp, typeof Leaf][] = [
  [/walk|jog|run\b/, Footprints],
  [/yoga|meditat/, Leaf],
  [/exercise|gym/, Dumbbell],
  [/team|meeting|call|stand-up/, Users],
  [/design|draw/, PencilRuler],
  [/lunch|coffee|breakfast/, Coffee],
  [/grocer/, ShoppingBasket],
  [/read|book/, BookOpen],
  [/watch|lecture/, MonitorPlay],
]
const fallback = { Work: BriefcaseBusiness, Personal: House, Learning: GraduationCap, Health: Heart }

export function TaskIcon({ task, size = 19 }: { task: Task; size?: number }) {
  const title = task.title.toLowerCase()
  const Icon = iconRules.find(([pattern]) => pattern.test(title))?.[1] ?? fallback[task.category]
  return <Icon size={size} aria-hidden="true" />
}
export function CheckTask({ task, toggle }: { task: Task; toggle: (t: Task) => void }) {
  return (
    <button
      type="button"
      className={'check-task' + (task.done ? ' checked' : '')}
      role="checkbox"
      aria-checked={task.done}
      aria-label={(task.done ? 'Reopen ' : 'Complete ') + task.title}
      onClick={() => toggle(task)}
    >
      {task.done && <Check size={13} strokeWidth={3.2} />}
    </button>
  )
}
export function Lock({ task }: { task: Task }) {
  return task.locked ? (
    <span className="lock" title="Fixed time" aria-label="Fixed time">
      <LockKeyhole size={14} />
    </span>
  ) : null
}
export function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
}) {
  const label = useId()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    dialog.querySelector<HTMLElement>('[data-focus]')?.focus()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      aria-labelledby={label}
      onCancel={event => {
        event.preventDefault()
        onClose()
      }}
      onClick={event => {
        if (event.target === ref.current) onClose()
      }}
    >
      <div className="modal-content">
        <header className="row spread">
          <h2 id={label}>{title}</h2>
          <button type="button" aria-label="Close" className="icon-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
export function Summary({ tasks }: { tasks: Task[] }) {
  const count = tasks.filter(t => t.done).length
  const pct = tasks.length ? Math.round((count * 100) / tasks.length) : 0
  return (
    <section className="summary" aria-label="Daily progress">
      <div className="row spread">
        <h2>Daily progress</h2>
        <b>{pct}%</b>
      </div>
      <div className="meter" role="progressbar" aria-label="Task completion" aria-valuenow={pct}>
        <div style={{ width: pct + '%' }} />
      </div>
      <div className="summary-count">
        {count} of {tasks.length} tasks completed
      </div>
    </section>
  )
}
export function ErrorText({ message }: { message: string }) {
  return message ? (
    <p role="alert" className="error">
      {message}
    </p>
  ) : null
}
