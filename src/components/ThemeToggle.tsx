import { useEffect, useLayoutEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'

const themeKey = 'dayform.theme'
const modes = { light: Sun, dark: Moon }
type Mode = keyof typeof modes

export function ThemeToggle() {
  const [theme, setTheme] = useState<Mode>(() =>
    document.documentElement.dataset.theme === 'light' ? 'light' : 'dark',
  )
  const next = theme === 'light' ? 'dark' : 'light'
  const Icon = modes[next]

  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.theme = theme
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', getComputedStyle(root).backgroundColor)
  }, [theme])

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === themeKey || event.key === null)
        setTheme(event.newValue === 'light' ? 'light' : 'dark')
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  function choose(mode: Mode) {
    setTheme(mode)
    try {
      localStorage.setItem(themeKey, mode)
    } catch {
      // Still allow switching for this visit if preference storage is unavailable.
    }
  }

  return (
    <>
      <div className="theme-choice" role="group" aria-label="Appearance">
        {(['light', 'dark'] as const).map(mode => {
          const ModeIcon = modes[mode]
          return (
            <button
              key={mode}
              type="button"
              className="row"
              onClick={() => choose(mode)}
              aria-label={mode === theme ? `${mode} mode` : `Switch to ${mode} mode`}
              aria-pressed={mode === theme}
            >
              <ModeIcon size={15} />
              {mode === 'light' ? 'Light' : 'Dark'}
            </button>
          )
        })}
      </div>
      <button
        className="theme-compact icon-btn"
        type="button"
        title={`Switch to ${next} mode`}
        aria-label={`Switch to ${next} mode`}
        onClick={() => choose(next)}
      >
        <Icon size={18} />
      </button>
    </>
  )
}
