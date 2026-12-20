// Local: npx playwright install chromium && npm run build && npm run test:e2e
// Deployed: BASE_URL=https://example.org/dayform/ npm run test:e2e
// Optionally set CHROMIUM_PATH to a compatible Chromium executable.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { buffer } from 'node:stream/consumers'
import { chromium } from 'playwright'
import { preview } from 'vite'

async function checkWidth(page, view, width) {
  const [client, content] = await page.evaluate(async () => {
    await document.fonts.ready
    return [document.documentElement.clientWidth, document.documentElement.scrollWidth]
  })
  assert.ok(client <= width, `${view} ignores the ${width}px viewport`)
  assert.ok(content <= client, `${view} overflows by ${content - client}px at ${width}px`)
}

async function checkTheme(page, theme) {
  const next = theme === 'dark' ? 'light' : 'dark'
  await page.getByRole('button', { name: `Switch to ${next} mode`, exact: true }).waitFor()
  const { active, scheme, background, chrome } = await page.evaluate(() => {
    const root = document.documentElement
    const style = getComputedStyle(root)
    // Normalize the browser toolbar color to the same RGB format as computed CSS.
    const swatch = document.createElement('div')
    swatch.style.color = document.querySelector('meta[name="theme-color"]').content
    return {
      active: root.dataset.theme,
      scheme: style.colorScheme,
      background: style.backgroundColor,
      chrome: swatch.style.color,
    }
  })
  assert.equal(active, theme)
  assert.equal(scheme, theme, 'Native controls should follow the active theme')
  assert.equal(chrome, background, 'Browser toolbar should match the app background')
  return background
}

async function smoke(browser, url, width, height) {
  const desktop = width > 600
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile: !desktop,
    hasTouch: !desktop,
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(15_000)
  const button = name => page.getByRole('button', { name, exact: true })
  const task = 'Collect the library books'

  try {
    const response = await page.goto(url)
    assert.ok(response?.ok(), `Could not load ${url} (HTTP ${response?.status()})`)
    assert.match(await page.title(), /Dayform/i)
    await button('Dayform').waitFor()
    await button('New task').waitFor()
    await checkWidth(page, 'Planner', width)
    const dark = await checkTheme(page, 'dark')
    await button('Switch to light mode').click()
    assert.notEqual(await checkTheme(page, 'light'), dark)
    await checkWidth(page, 'Light planner', width)
    if (!desktop) {
      await page.getByRole('button', { name: /^Task queue \(\d+\)$/ }).click()
      await checkWidth(page, 'Task queue', width)
    }
    await button('Auto-plan').waitFor()

    if (desktop) {
      await button('New task').click()
      const dialog = page.getByRole('dialog', { name: 'New task' })
      await dialog.getByLabel('Task name').fill(task)
      await dialog.getByRole('button', { name: 'Add task', exact: true }).click()
      await dialog.waitFor({ state: 'hidden' })

      const queued = page
        .getByRole('complementary', { name: 'Day tools' })
        .getByText(task, { exact: true })
      const scheduled = page
        .getByRole('region', { name: 'Daily schedule' })
        .getByText(task, { exact: true })
      await queued.waitFor()
      await button('Auto-plan').click()
      const plan = page.getByRole('dialog', { name: 'Auto-plan' })
      await plan.getByRole('heading', { name: /^Proposed changes/ }).waitFor()
      await plan.getByText(task, { exact: true }).waitFor()
      await plan.getByRole('button', { name: 'Apply plan' }).click()
      await scheduled.waitFor()
      await button('Undo').click()
      await queued.waitFor()
      assert.equal(await scheduled.count(), 0, 'Undo must remove the new time block')

      // The first visit lets people try real actions without sacrificing their own tasks.
      await button('Remove samples').click()
      await page.getByRole('dialog').getByRole('button', { name: 'Remove samples' }).click()
      await page.getByText('Samples removed', { exact: true }).waitFor()
      await queued.waitFor()
      assert.equal(await page.getByText('Morning walk', { exact: true }).count(), 0)

      // The first visit installs the worker. A navigation after activation
      // ensures it controls this page even if clients.claim() isn't enabled.
      await page.waitForFunction(
        async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated',
        undefined,
        { timeout: 30_000 },
      )
      await page.reload()
    }

    await button('Tasks').click()
    await page.getByRole('heading', { name: 'Tasks', exact: true }).waitFor()
    await checkTheme(page, 'light')
    if (desktop) await page.getByText(task, { exact: true }).waitFor()
    await checkWidth(page, 'Tasks', width)
    await button('Insights').click()
    await page.getByRole('heading', { name: 'Insights', exact: true }).waitFor()
    await checkWidth(page, 'Insights', width)
    if (!desktop) await button('Switch to dark mode').click()
    await button('Planner').click()
    await page.getByRole('heading', { name: 'Schedule', exact: true }).waitFor()

    if (desktop) {
      await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
      await context.setOffline(true)
      const offline = await page.reload()
      assert.ok(offline?.fromServiceWorker(), 'Offline navigation must use the service worker')
      await button('Tasks').click()
      await page.getByText(task, { exact: true }).waitFor()
    }
    await checkTheme(page, desktop ? 'light' : 'dark')
    assert.deepEqual(errors, [], 'Unexpected errors in the app')
    console.log(
      `Passed theme switching at ${width}×${height}${desktop ? ' including persistence and offline reload' : ''}`,
    )
  } finally {
    await context.close()
  }
}

async function checkPlannerTools(browser, url) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: 'UTC' })
  const page = await context.newPage()
  page.setDefaultTimeout(15_000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const button = name => page.getByRole('button', { name, exact: true })
  const timer = page.getByRole('timer', { name: 'Time remaining' })
  const date = page.getByLabel('Jump to date')

  try {
    // A controlled leap week tests month boundaries without real-time sleeps.
    await page.clock.install({ time: new Date('2028-02-28T10:00:00Z') })
    await page.goto(url)
    await button('Set focus duration').click()
    await button('5m').click()
    await button('Set duration').click()
    await button('Start focus').click()
    await button('Collapse sidebar').click()
    await button('Switch to light mode').click()
    await checkTheme(page, 'light')
    await button('Expand sidebar').click()
    await page.keyboard.press('3')
    await page.getByRole('heading', { name: 'Insights', exact: true }).waitFor()
    await page.clock.fastForward(65_000)
    await page.keyboard.press('1')
    await button('Pause').click()
    await button('Resume').waitFor()
    const paused = await timer.innerText()
    assert.match(paused, /^03:\d{2}$/, 'Focus must keep counting on the Insights tab')
    await page.reload()
    await button('Resume').waitFor()
    await page.clock.fastForward(10_000)
    assert.equal(await timer.innerText(), paused)
    await button('Reset timer').click()
    await button('Start focus').waitFor()
    assert.equal(await timer.innerText(), '05:00')

    await button('Next month').click()
    await button('Wednesday, March 1').click()
    assert.equal(await date.inputValue(), '2028-03-01')
    await page.keyboard.press('ArrowLeft')
    assert.equal(await date.inputValue(), '2028-02-29')
    await page.keyboard.press('t')
    assert.equal(await date.inputValue(), '2028-02-28')
    for (const [shortcut, name] of [
      ['n', 'New task'],
      ['a', 'Auto-plan'],
    ]) {
      await page.keyboard.press(shortcut)
      const dialog = page.getByRole('dialog', { name })
      await dialog.waitFor()
      await page.keyboard.press('Escape')
      await dialog.waitFor({ state: 'hidden' })
    }

    await page.keyboard.press('2')
    await page.getByRole('heading', { name: 'Tasks', exact: true }).waitFor()
    await button('Health').click()
    const category = page.getByLabel('Filter by category')
    assert.equal(await category.inputValue(), 'Health')
    await page.getByText('Morning walk', { exact: true }).waitFor()
    assert.equal(await page.getByText('Team stand-up', { exact: true }).count(), 0)
    await category.selectOption('Work')
    await page.getByText('Team stand-up', { exact: true }).waitFor()
    assert.equal(await button('Work').getAttribute('aria-pressed'), 'true')
    assert.deepEqual(errors, [], 'Unexpected planner errors')
    console.log('Passed focus timer, keyboard shortcuts, calendar navigation and category filters')
  } finally {
    await context.close()
  }
}

async function checkDataRecovery(browser, url) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  context.setDefaultTimeout(15_000)
  const errors = []
  context.on('page', tab => tab.on('pageerror', error => errors.push(error.message)))
  const page = await context.newPage()
  const button = name => page.getByRole('button', { name, exact: true })
  const backup = 'Download full backup (.json)'

  async function download(name) {
    const [file] = await Promise.all([page.waitForEvent('download'), button(name).click()])
    return buffer(await file.createReadStream())
  }
  async function upload(bytes) {
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      button('Restore from backup').click(),
    ])
    await chooser.setFiles({ name: 'backup.json', mimeType: 'application/json', buffer: bytes })
  }

  try {
    await page.goto(url)
    const date = await page.getByLabel('Jump to date').inputValue()
    await button('Settings').click()
    const bytes = await download(backup)
    const original = JSON.parse(bytes.toString())
    const today = original.tasks.filter(task => task.date === date)
    const calendar = (await download('Export this day to calendar (.ics)')).toString()
    const events = calendar.match(/BEGIN:VEVENT/g) ?? []
    assert.ok(events.length > 0, 'Calendar must contain events')
    assert.equal(events.length, today.filter(task => task.start !== null).length)
    await button('Cancel').click()

    await button('Remove samples').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Remove samples' }).click()
    await page.getByText('Samples removed', { exact: true }).waitFor()
    await button('Settings').click()
    await upload(Buffer.from('{"version":'))
    await page
      .getByRole('alert')
      .filter({ hasText: /not valid JSON/ })
      .waitFor()
    assert.deepEqual(JSON.parse((await download(backup)).toString()).tasks, [])

    await upload(bytes)
    await button('Replace planner').click()
    await page.getByText('Backup restored', { exact: true }).waitFor()
    await page.reload()
    await button('Settings').click()
    assert.deepEqual(JSON.parse((await download(backup)).toString()), original)
    await button('Cancel').click()

    // Both tabs begin at the restored revision. Only the first edit may commit.
    const other = await context.newPage()
    await other.goto(url)
    const [first, second] = today.filter(task => !task.done)
    const checkbox = (tab, name) => tab.getByRole('checkbox', { name, exact: true })
    await checkbox(other, 'Complete ' + second.title).waitFor()
    // Appearance should sync immediately without writing a new planner revision.
    await other.getByRole('button', { name: 'Switch to light mode', exact: true }).click()
    await checkTheme(page, 'light')
    await checkbox(page, 'Complete ' + first.title).click()
    await checkbox(page, 'Reopen ' + first.title).waitFor()
    await checkbox(other, 'Complete ' + second.title).click()
    const conflict = other.getByRole('dialog', { name: 'A newer version is saved' })
    await conflict.getByRole('button', { name: 'Reload' }).click()
    await checkbox(other, 'Reopen ' + first.title).waitFor()
    await checkbox(other, 'Complete ' + second.title).waitFor()
    assert.deepEqual(errors, [], 'Unexpected errors during recovery')
    console.log('Passed backup restore, invalid JSON, calendar export and stale-tab protection')
  } finally {
    await context.close()
  }
}

let server
let browser
try {
  let url = process.env.BASE_URL
  if (!url) {
    assert.ok(existsSync('dist/index.html'), 'Run npm run build before the local smoke test')
    server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
    url = server.resolvedUrls.local[0]
  }
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  await smoke(browser, url, 1440, 900)
  await smoke(browser, url, 390, 844)
  await checkPlannerTools(browser, url)
  await checkDataRecovery(browser, url)
} finally {
  await browser?.close()
  await server?.close()
}
