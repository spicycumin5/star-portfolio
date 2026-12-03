// Captures a small gallery of screenshots for each live code project's
// site into public/images/sites/:
//
//   <id>.jpg     first screen, desktop (also the work's `image` / cover)
//   <id>-2.jpg   scrolled one screen down  (skipped if the page is short)
//   <id>-3.jpg   scrolled two screens down (skipped if the page is short)
//   <id>-m.jpg   first screen on a phone-sized viewport
//   <id>-s<n>.jpg  extra shots from CAPTURE_STEPS below
//
// Afterwards it prints a ready-to-paste `shots:` array for each site.
//
//   node scripts/capture-sites.mjs           # only sites with no cover yet
//   node scripts/capture-sites.mjs --force   # recapture everything
//   node scripts/capture-sites.mjs 8 30      # just these ids

import { mkdir, access, unlink } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { WORKS } from '../src/data/works.js'
import { parseGithubUrl } from '../src/utils/embeds.js'

// Extra shots of a particular page or state, per work id. Each step may
// navigate (`path`, relative to the site), `click` a selector, then
// `wait` ms before capturing. Example:
//   47: [{ path: '/about', caption: 'About page' }],
const CAPTURE_STEPS = {
  8: [{ click: 'text=Moments', caption: 'Saved moments' }],
  9: [{ click: 'text=Get Started', wait: 2500, caption: 'Getting started' }],
  31: [
    { click: 'button:has-text("Shows")', caption: 'Shows, with the live request log' },
    { click: 'text=System Design Labs', caption: 'System design labs' },
  ],
  38: [
    { click: 'text=Show the tab →', wait: 1800, caption: 'The Close Friends tab' },
    { click: 'text=Play recap →', wait: 2500, caption: 'Sunday recap' },
  ],
  39: [
    { click: 'button:has-text("Ear Trainer")', caption: 'Ear trainer' },
    { click: 'button:has-text("Guitar")', caption: 'Guitar view' },
  ],
  42: [
    { path: '#/genesis/1', wait: 2500, caption: 'A chapter: map, people and timeline' },
    { path: '#/people', wait: 2500, caption: 'People' },
    { path: '#/places', wait: 2500, caption: 'Places' },
  ],
  47: [
    { click: 'text=Load demo multitrack', wait: 4000, caption: 'Mixing the demo multitrack' },
    { click: 'button:has-text("Ear Training")', caption: 'Ear training' },
  ],
  48: [
    { path: '#/simulator', wait: 2000, caption: 'Virtual camera simulator' },
    { path: '#/scenarios', caption: 'Scenario recipes' },
    { path: '#/edit', caption: 'Edit lab' },
  ],
  49: [
    { path: '#/unit/2/derivative-grapher', wait: 2000, caption: 'Derivative grapher' },
    { path: '#/unit/5/optimization', wait: 2000, caption: 'Optimization: the open box' },
    { path: '#/unit/1/limit-explorer', wait: 2000, caption: 'Limit explorer' },
  ],
  50: [
    { click: 'text=Open the archive', caption: 'The private RealMoji archive' },
    { click: 'text=See a deleted RealMoji', caption: 'A deleted RealMoji, still kept' },
    { click: 'text=See old reactions', caption: 'Old reactions return above the feed' },
  ],
}

const OUT_DIR = fileURLToPath(new URL('../public/images/sites/', import.meta.url))
const args = process.argv.slice(2)
const force = args.includes('--force')
const onlyIds = args.filter((a) => /^\d+$/.test(a)).map(Number)

const exists = (path) => access(path).then(() => true, () => false)
const SETTLE_MS = 2500

const targets = WORKS.filter(
  (w) =>
    w.category === 'code' &&
    w.link &&
    w.link !== '#' &&
    !parseGithubUrl(w.link) &&
    (onlyIds.length === 0 || onlyIds.includes(w.id))
)

await mkdir(OUT_DIR, { recursive: true })

// Uses the locally installed Chrome, so no browser download is needed.
const browser = await chromium.launch({ channel: 'chrome' })
const desktop = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
  colorScheme: 'dark',
})
const mobile = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  colorScheme: 'dark',
})

async function open(context, url) {
  const page = await context.newPage()
  await page.goto(url, { waitUntil: 'load', timeout: 45000 })
  // Sites that keep a connection open never go idle, so cap the wait.
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
  // Let entrance animations settle before capturing.
  await page.waitForTimeout(SETTLE_MS)
  return page
}

// Scrolls the window, or the tallest scrollable element when the app
// scrolls inside a container instead.
async function scrollTo(page, y) {
  return page.evaluate((top) => {
    const candidates = [document.scrollingElement, ...document.querySelectorAll('*')]
    let el = document.scrollingElement
    let best = el.scrollHeight - el.clientHeight
    for (const c of candidates) {
      if (!c) continue
      const room = c.scrollHeight - c.clientHeight
      const style = c === document.scrollingElement ? null : getComputedStyle(c)
      if (style && !/(auto|scroll)/.test(style.overflowY)) continue
      if (room > best) {
        best = room
        el = c
      }
    }
    el.scrollTop = top
    return { room: best, at: el.scrollTop }
  }, y)
}

const summary = []

for (const work of targets) {
  const cover = `${OUT_DIR}${work.id}.jpg`
  if (!force && onlyIds.length === 0 && (await exists(cover))) {
    console.log(`skip  ${work.id} ${work.title} (exists)`)
    continue
  }

  const shots = []
  const shot = (name, caption, kind = 'desktop') =>
    shots.push({ src: `/images/sites/${name}`, caption, kind })

  // ── Desktop: cover, then a couple of screens further down ──
  try {
    const page = await open(desktop, work.link)
    const first = await page.screenshot({ path: cover, type: 'jpeg', quality: 82 })
    shot(`${work.id}.jpg`, 'Landing')

    let prev = first
    for (const n of [2, 3]) {
      const file = `${OUT_DIR}${work.id}-${n}.jpg`
      const { room, at } = await scrollTo(page, 900 * (n - 1))
      await page.waitForTimeout(800)
      const buf = room > 200 && at > 0 ? await page.screenshot({ type: 'jpeg', quality: 82 }) : null
      // Skip a frame the page couldn't scroll to, or one identical to the last.
      if (!buf || buf.equals(prev)) {
        await unlink(file).catch(() => {})
        break
      }
      await page.screenshot({ path: file, type: 'jpeg', quality: 82 })
      shot(`${work.id}-${n}.jpg`, n === 2 ? 'Further down' : 'Further still')
      prev = buf
    }

    // ── Extra shots of particular pages or states ──
    for (const [i, step] of (CAPTURE_STEPS[work.id] || []).entries()) {
      const name = `${work.id}-s${i + 1}.jpg`
      try {
        await scrollTo(page, 0)
        if (step.path) await page.goto(new URL(step.path, work.link).href, { waitUntil: 'load' })
        if (step.click) await page.click(step.click, { timeout: 8000 })
        await page.waitForTimeout(step.wait ?? 1200)
        await scrollTo(page, 0)
        await page.screenshot({ path: `${OUT_DIR}${name}`, type: 'jpeg', quality: 82 })
        shot(name, step.caption)
      } catch (err) {
        console.log(`fail  ${work.id} step ${i + 1} (${step.caption}): ${err.message.split('\n')[0]}`)
      }
    }
    await page.close()
    console.log(`ok    ${work.id} ${work.title} (desktop ×${shots.length})`)
  } catch (err) {
    console.log(`fail  ${work.id} ${work.title}: ${err.message.split('\n')[0]}`)
    continue
  }

  // ── Phone-sized viewport ──
  try {
    const page = await open(mobile, work.link)
    const name = `${work.id}-m.jpg`
    await page.screenshot({ path: `${OUT_DIR}${name}`, type: 'jpeg', quality: 72 })
    shot(name, 'On a phone', 'mobile')
    await page.close()
  } catch (err) {
    console.log(`fail  ${work.id} ${work.title} (mobile): ${err.message.split('\n')[0]}`)
  }

  summary.push({ work, shots })
}

await browser.close()

if (summary.length) {
  console.log('\n── shots to paste into src/data/works.js ──')
  for (const { work, shots } of summary) {
    console.log(`\n// ${work.id} ${work.title}`)
    console.log(
      'shots: [\n' +
        shots
          .map((s) => `  { src: '${s.src}', caption: '${s.caption}', kind: '${s.kind}' },`)
          .join('\n') +
        '\n],'
    )
  }
}
