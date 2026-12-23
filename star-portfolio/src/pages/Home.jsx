import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import WorkLogList from '../components/WorkLogList'
import ConstellationView from '../components/ConstellationView'
import Eyepiece from '../components/Eyepiece'
import { WORKS } from '../data/works'
import { usePageMeta } from '../hooks/usePageMeta'
import { useDescent } from '../hooks/useDescent'
import styles from './Home.module.css'

const NUMBER_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten']
// "Five bodies logged tonight" — one body per discipline actually present
// in the data, so the log never disagrees with the sky below it.
const BODY_COUNT = new Set(WORKS.map((w) => w.category)).size
const BODY_COUNT_WORD = NUMBER_WORDS[BODY_COUNT] ?? String(BODY_COUNT)

const DISCIPLINES = [
  { label: 'All', category: 'all' },
  { label: 'Music', category: 'music' },
  { label: 'Art', category: 'art' },
  { label: 'Video', category: 'video' },
  { label: 'Write', category: 'writing' },
  { label: 'Code', category: 'code' },
]

const pad = (n) => String(n).padStart(2, '0')

// View toggle + discipline filter. In the log view it sits in the page
// column above the list; in the constellation view it floats over the sky
// as a HUD (see .hud) and the filter doubles as "fly to this constellation".
function Toolbar({ view, setView, activeFilter, setActiveFilter, hud }) {
  return (
    <section
      className={`${styles.toolbar} ${hud ? styles.hud : ''}`}
      data-descent-part={hud ? '' : undefined}
    >
      <div className={styles.toolbarMain}>
        <p className={styles.filterLabel}>Choose a constellation</p>
        <div className={styles.filterBar}>
          {DISCIPLINES.map((d) => (
            <button
              key={d.category}
              className={`${styles.filterBtn} ${activeFilter === d.category ? styles.filterActive : ''}`}
              onClick={() => setActiveFilter(d.category)}
              aria-pressed={activeFilter === d.category}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>

      {/* A labeled two-way switch: the filled side is the current view. */}
      <div className={styles.viewToggle} role="group" aria-label="View" data-view={view}>
        <span className={styles.viewThumb} aria-hidden="true" />
        <button
          className={`${styles.viewBtn} ${styles.viewBtnLog} ${view === 'log' ? styles.viewActive : ''}`}
          onClick={() => setView('log')}
          aria-pressed={view === 'log'}
        >
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <rect x="3" y="5" width="18" height="1.6" rx="0.8" />
            <rect x="3" y="11.2" width="18" height="1.6" rx="0.8" />
            <rect x="3" y="17.4" width="18" height="1.6" rx="0.8" />
          </svg>
          Logs
        </button>
        <button
          className={`${styles.viewBtn} ${styles.viewBtnSky} ${view === 'constellation' ? styles.viewActive : ''}`}
          onClick={() => setView('constellation')}
          aria-pressed={view === 'constellation'}
        >
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 2 L14.5 9.5 L22 12 L14.5 14.5 L12 22 L9.5 14.5 L2 12 L9.5 9.5 Z" />
          </svg>
          Sky
        </button>
      </div>
    </section>
  )
}

export default function Home() {
  usePageMeta()
  // The filter lives in the URL (?filter=code) so a filtered view can be
  // shared or bookmarked — e.g. sending just the code work to a recruiter.
  const [searchParams, setSearchParams] = useSearchParams()
  const requested = searchParams.get('filter')
  const activeFilter = DISCIPLINES.some((d) => d.category === requested) ? requested : 'all'
  const setActiveFilter = (category) =>
    setSearchParams(category === 'all' ? {} : { filter: category }, { replace: true })
  // Home unmounts when navigating into a work and remounts on return, so
  // the chosen view is stashed in sessionStorage — otherwise "back" would
  // always land back on the width-based default instead of wherever the
  // visitor actually was. Constellation hit-targets get cramped on small
  // touch screens, so that's still the fallback default there.
  const [view, setView] = useState(() => {
    if (typeof window === 'undefined') return 'constellation'
    // A link to one piece (?plate=) opens over the log.
    if (searchParams.has('plate')) return 'log'
    const saved = sessionStorage.getItem('homeView')
    if (saved === 'log' || saved === 'constellation') return saved
    return window.innerWidth < 700 ? 'log' : 'constellation'
  })

  useEffect(() => {
    sessionStorage.setItem('homeView', view)
  }, [view])
  // Logged once at mount — the moment this page happened to be opened,
  // not a ticking clock.
  const [loggedAt] = useState(() => new Date())
  const logDate = `${pad(loggedAt.getMonth() + 1)}.${pad(loggedAt.getDate())}.${loggedAt.getFullYear()}`
  const logTime = `${pad(loggedAt.getHours())}:${pad(loggedAt.getMinutes())}`

  const filtered =
    activeFilter === 'all'
      ? WORKS
      : WORKS.filter((w) => w.category === activeFilter)

  // Switching views runs as a View Transition: the toolbar holds still,
  // the gold thumb slides across the switch, and the page cross-fades
  // (the sky zooms in from a little closer; the log rises into place).
  // Browsers without the API, or visitors who prefer reduced motion,
  // just switch instantly.
  const switchView = (next) => {
    if (next === view) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!document.startViewTransition || reduce) {
      setView(next)
      return
    }
    const root = document.documentElement
    root.dataset.viewSwitch = next === 'log' ? 'to-log' : 'to-sky'
    const transition = document.startViewTransition(() => flushSync(() => setView(next)))
    transition.finished.finally(() => {
      delete root.dataset.viewSwitch
    })
  }

  const toolbarProps = { view, setView: switchView, activeFilter, setActiveFilter }

  // Arriving from a work page ("Locate in sky", or "Back"): skip the
  // hero. { toSky } brings the sky — already aimed at the star — into
  // view; { toWork } scrolls the log list to that entry. The state is
  // cleared afterwards so a reload starts at the top as usual.
  const location = useLocation()
  const navigate = useNavigate()
  const skyRef = useRef(null)
  const pageRef = useRef(null)
  const heroRef = useRef(null)
  useDescent(pageRef, heroRef, view)
  useEffect(() => {
    const { toSky, toWork } = location.state || {}
    if (!toSky && toWork == null) return undefined
    // From the log's own constellation glyphs, Home is already mounted
    // in the log view: switch first, and this runs again once the sky
    // (which reads the stored camera as it mounts) is on the page.
    if (toSky && view !== 'constellation') {
      setView('constellation')
      return undefined
    }
    const id = requestAnimationFrame(() => {
      const target = toSky
        ? skyRef.current
        : document.querySelector(`[data-work-id="${Number(toWork)}"]`)
      // Instant: a smooth scroll down the whole hero reads as a detour.
      target?.scrollIntoView({ block: toSky ? 'start' : 'center', behavior: 'instant' })
      navigate(`${location.pathname}${location.search}`, { replace: true, state: null })
    })
    return () => cancelAnimationFrame(id)
  }, [location, navigate, view])

  return (
    <div className={styles.page} ref={pageRef}>
      {/* Hero */}
      <section className={styles.hero} ref={heroRef}>
        <h1 className={styles.identityName}>Kyumin Han</h1>

        {/* Not a chart — a logbook page. What's charted below is the
            real sky; this is just the entry written the night it was
            observed, the way an astronomer's notebook always reads
            plainer than the atlas it's building toward. */}
        <div className={styles.log}>
          <p className={styles.logLine}>Observation Log</p>
          <p className={styles.logLine}>
            <span className={styles.logLabel}>Date</span>{logDate}
          </p>
          <p className={styles.logLine}>
            <span className={styles.logLabel}>Time</span>{logTime}
          </p>
          <p className={styles.logLine}>
            <span className={styles.logLabel}>Seeing</span>Clear, no moon
          </p>
          <p className={styles.logLine}>
            <span className={styles.logLabel}>R.A. / Dec</span>
            18<span className={styles.unit}>h</span> 36<span className={styles.unit}>m</span>{' '}
            <span className={styles.sep}>·</span> +38<span className={styles.unit}>°</span> 47<span className={styles.unit}>′</span>
          </p>
          <p className={styles.logLine}>
            {BODY_COUNT_WORD} {BODY_COUNT === 1 ? 'body' : 'bodies'} logged tonight. Full chart follows below.
          </p>
        </div>

        {/* A telescope touring the sky below — anchored to the right on
            wide screens, where it balances the log's left-anchored
            column; beneath the log on narrow ones. It shows what the
            stars are before the visitor has to scroll to find out. */}
        <div className={styles.eyepieceSlot}>
          <Eyepiece works={WORKS} />
        </div>

        <div className={styles.divider}>Scroll to explore</div>
      </section>

      {view === 'log' ? (
        <>
          <Toolbar {...toolbarProps} />
          <section className={styles.content}>
            <WorkLogList works={filtered} />
          </section>
        </>
      ) : (
        /* The sky takes the whole viewport, edge to edge, with the toolbar
           floating over it. ConstellationView's root is the 100svh window. */
        <section className={styles.skySection} ref={skyRef}>
          <Toolbar {...toolbarProps} hud />
          {/* Scales and brightens into place as the hero is scrolled
              away (see useDescent). */}
          <div className={styles.skyStage} data-descent-part>
            <ConstellationView works={WORKS} activeFilter={activeFilter} />
          </div>
        </section>
      )}
    </div>
  )
}
