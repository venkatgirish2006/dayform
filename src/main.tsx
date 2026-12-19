import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter/index.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import './styles.css'
import App from './App'
import { dayKey, sampleData } from './domain/day'
import { openStore } from './storage'

const root = createRoot(document.getElementById('root')!)
async function start() {
  try {
    const store = await openStore()
    const record = await store.load()
    const data = record?.data ?? sampleData(dayKey())
    const revision = record?.revision ?? (await store.save(data, 0))
    root.render(<App store={store} initial={data} revision={revision} />)
  } catch (e) {
    root.render(
      <main className="fallback card">
        <h1>Couldn’t open this planner</h1>
        <p>{(e as Error).message}</p>
        <p>Check that your browser allows site storage. Reload to try again.</p>
        <button className="btn primary" onClick={() => location.reload()}>
          Reload
        </button>
      </main>,
    )
  }
}
void start()
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(e => console.warn('Offline mode unavailable', e))
}
