import { useEffect, useState } from 'react'
import { Pause, Play, RotateCcw, Timer, ChevronDown } from 'lucide-react'
import type { useFocusTimer } from '../domain/focus'
import { Modal } from './shared'

export type TimerControl = ReturnType<typeof useFocusTimer>
const formatClock = (s: number) =>
  String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0')

export function useTimerTitle(timer: TimerControl) {
  const stamp = formatClock(timer.seconds)
  const title =
    timer.state === 'running'
      ? stamp + ' · Focus · Dayform'
      : timer.state === 'finished'
        ? 'Session complete · Dayform'
        : 'Dayform · Daily planner'
  useEffect(() => {
    document.title = title
  }, [title])
}

export function Focus({ timer }: { timer: TimerControl }) {
  const [open, setOpen] = useState(false)
  const [length, setLength] = useState(String(timer.minutes))
  const running = timer.state === 'running'
  const finished = timer.state === 'finished'
  const label = { ready: 'Start focus', running: 'Pause', paused: 'Resume', finished: 'Restart' }[
    timer.state
  ]
  const stamp = formatClock(timer.seconds)
  return (
    <section className={'focus ' + timer.state} aria-label="Focus timer">
      <button
        className="focus-title row"
        aria-label="Set focus duration"
        title="Set focus duration"
        onClick={() => {
          setLength(String(timer.minutes))
          setOpen(true)
        }}
      >
        <Timer size={15} />
        {finished ? 'Session complete' : 'Focus timer'}
        <ChevronDown size={14} />
      </button>
      <div role="timer" aria-label="Time remaining" className="countdown">
        {stamp}
      </div>
      <div className="focus-actions row">
        <button className="start-focus row" onClick={running ? timer.pause : timer.start}>
          {running ? <Pause size={12} fill="currentColor" /> : <Play size={12} fill="currentColor" />}
          {label}
        </button>
        <button
          className="icon-btn reset"
          disabled={timer.state === 'ready'}
          aria-label="Reset timer"
          title="Reset timer"
          onClick={timer.reset}
        >
          <RotateCcw size={15} />
        </button>
      </div>
      <span className="sr-only" role="status">
        {finished ? 'Focus session complete' : ''}
      </span>
      <div
        className="elapsed"
        style={{ width: 100 - (timer.seconds / (timer.minutes * 60)) * 100 + '%' }}
      />
      {open && (
        <Modal title="Focus timer" onClose={() => setOpen(false)}>
          <form
            className="form-stack"
            onSubmit={e => {
              e.preventDefault()
              timer.setMinutes(Number(length))
              setOpen(false)
            }}
          >
            <label>
              Session length (minutes)
              <input
                type="number"
                data-focus
                min="1"
                max="120"
                step="1"
                value={length}
                required
                onChange={e => setLength(e.target.value)}
              />
            </label>
            <div className="presets row">
              {[5, 15, 25, 45, 60].map(n => (
                <button
                  type="button"
                  key={n}
                  aria-pressed={n === Number(length)}
                  onClick={() => setLength(String(n))}
                >
                  {n}m
                </button>
              ))}
            </div>
            {(running || timer.state === 'paused') && (
              <p className="muted">Changing the duration resets this session.</p>
            )}
            <footer className="row">
              <button type="button" className="btn secondary push" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button className="btn primary">Set duration</button>
            </footer>
          </form>
        </Modal>
      )}
    </section>
  )
}
