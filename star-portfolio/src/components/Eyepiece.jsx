import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CONSTELLATIONS } from '../data/constellations'
import { skyChart } from '../utils/sky'
import styles from './Eyepiece.module.css'

// Sky units from the center of the eyepiece to its rim, and a margin
// around it for the rim ticks and compass letters.
const RADIUS = 26
const PAD = 6
const RIM_TICKS = Array.from({ length: 36 }, (_, i) => i * 10)

// How long the scope rests on each work, and how long the plate takes
// to fade back out before it slews to the next one.
const HOLD_MS = 5200
const FADE_OUT_MS = 650
// Year collections flip through their monthly pieces at this pace, and
// rest a little longer on the last one before moving on.
const MONTH_MS = 1700
const LAST_MONTH_MS = 2600
// Slew time grows with distance, within these bounds.
const SLEW_MIN_MS = 900
const SLEW_MAX_MS = 1800

function colorForCategory(category) {
  return CONSTELLATIONS[category]?.color || `var(--cat-${category}, var(--gold))`
}

const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * What the eyepiece tours: any works marked `featured`, otherwise one per
 * constellation, picked at random from those with a cover image (or from
 * all of them, for disciplines without images). Picked once per mount,
 * so each visit, and each return to the home page, tours a fresh set.
 */
function pickTargets(works) {
  const featured = works.filter((w) => w.featured)
  if (featured.length) return featured
  return Object.keys(CONSTELLATIONS)
    .map((category) => {
      const items = works.filter((w) => w.category === category)
      const withImage = items.filter((w) => w.image)
      const pool = withImage.length ? withImage : items
      return pool[Math.floor(Math.random() * pool.length)]
    })
    .filter(Boolean)
}

/** Writing opens its essay directly, as in the log list. */
function workHref(work) {
  return work.category === 'writing' && work.link ? work.link : `/work/${work.id}`
}

/**
 * The images exposed while the scope rests on a work: each monthly piece
 * of a year collection (with its slot in the year, for the rim dial),
 * otherwise just the cover.
 */
function platesFor(work) {
  const months = (work.months || [])
    .map((m, slot) => (m.image ? { image: m.image, month: m.month, slot } : null))
    .filter(Boolean)
  if (months.length) return months
  return work.image ? [{ image: work.image }] : []
}

function WorkLink({ href, children, ...props }) {
  if (href.startsWith('/')) {
    return (
      <Link to={href} {...props}>
        {children}
      </Link>
    )
  }
  return (
    <a href={href} target="_blank" rel="noreferrer" {...props}>
      {children}
    </a>
  )
}

/**
 * "Now observing": a telescope eyepiece on the hero that slews from one
 * work's star to the next across the real home sky, holding on each
 * while its cover fades in like a photographic plate. It previews what
 * the sky below is made of before the visitor has scrolled at all.
 */
export default function Eyepiece({ works }) {
  const reduceMotion = useMemo(prefersReducedMotion, [])
  const { layout, catalog } = skyChart(works)

  const targets = useMemo(() => {
    const byWork = new Map(layout.stars.map((s) => [s.work, s]))
    return pickTargets(works)
      .map((work) => ({ work, star: byWork.get(work), entry: catalog.get(work.id) }))
      .filter((t) => t.star)
  }, [works, layout, catalog])

  const [index, setIndex] = useState(0)
  const [plateIndex, setPlateIndex] = useState(0)
  const [settled, setSettled] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [hovering, setHovering] = useState(false)
  const [focused, setFocused] = useState(false)
  const [hidden, setHidden] = useState(false)

  const skyRef = useRef(null)
  // Where the scope is pointing right now, in sky units. Starts a little
  // off the first target so the first thing it does is find it.
  const camRef = useRef(null)
  if (!camRef.current && targets[0]) {
    const { x, y } = targets[0].star
    camRef.current = reduceMotion ? { x, y } : { x: x - 18, y: y + 12 }
  }

  const target = targets[index]
  const plates = useMemo(() => (target ? platesFor(target.work) : []), [target])

  const applyCam = () => {
    const { x, y } = camRef.current
    skyRef.current?.setAttribute('transform', `translate(${-x} ${-y})`)
  }

  // ── Slew to the current target ──
  useEffect(() => {
    if (!target) return undefined
    setSettled(false)
    setLeaving(false)
    setPlateIndex(0)
    const from = { ...camRef.current }
    const to = { x: target.star.x, y: target.star.y }
    const dist = Math.hypot(to.x - from.x, to.y - from.y)
    if (reduceMotion || dist < 0.01) {
      camRef.current = to
      applyCam()
      setSettled(true)
      return undefined
    }
    const duration = Math.min(Math.max(dist * 12, SLEW_MIN_MS), SLEW_MAX_MS)
    let start = null
    let raf = requestAnimationFrame(function step(t) {
      if (start === null) start = t
      const k = easeInOutCubic(Math.min((t - start) / duration, 1))
      camRef.current = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k }
      applyCam()
      if (k < 1) raf = requestAnimationFrame(step)
      else setSettled(true)
    })
    return () => cancelAnimationFrame(raf)
    // Only a new target starts a slew.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, reduceMotion])

  // ── Tour: flip through the plates, hold, fade out, move on ──
  const paused = hovering || focused || hidden
  useEffect(() => {
    if (!settled || paused || reduceMotion) return undefined
    if (plateIndex < plates.length - 1) {
      const flip = setTimeout(() => setPlateIndex((i) => i + 1), MONTH_MS)
      return () => clearTimeout(flip)
    }
    if (targets.length < 2) return undefined
    let next
    const hold = setTimeout(
      () => {
        setLeaving(true)
        next = setTimeout(() => setIndex((i) => (i + 1) % targets.length), FADE_OUT_MS)
      },
      plates.length > 1 ? LAST_MONTH_MS : HOLD_MS
    )
    return () => {
      clearTimeout(hold)
      clearTimeout(next)
      setLeaving(false)
    }
  }, [settled, paused, reduceMotion, targets.length, plateIndex, plates.length])

  // No point touring a background tab.
  useEffect(() => {
    const onVisibility = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  // Warm the next plate (the next month, or the next work's first) so
  // it's ready by the time it's shown.
  useEffect(() => {
    const upcoming =
      plates[plateIndex + 1]?.image ??
      platesFor(targets[(index + 1) % targets.length]?.work ?? {})[0]?.image
    if (upcoming) new Image().src = upcoming
  }, [index, plateIndex, plates, targets])

  if (!target) return null

  const step = (dir) => setIndex((i) => (i + dir + targets.length) % targets.length)
  const { work, entry } = target
  const category = work.category
  const color = colorForCategory(category)
  const plate = plates[plateIndex] ?? null
  const plateVisible = settled && !leaving && Boolean(plate)
  // A monthly piece links to its own page; anything else to the work.
  const href = plate?.month ? `/work/${work.id}/${plate.month.toLowerCase()}` : workHref(work)
  const monthSlots = plates[0]?.month ? (work.months || []).map((m) => Boolean(m.image)) : null
  const clipId = 'eyepiece-clip'
  const maskId = 'eyepiece-plate-mask'

  return (
    <figure
      className={styles.eyepiece}
      style={{ '--cat-color': color }}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      // Only keyboard focus pauses the tour: a mouse click on ‹ › also
      // focuses the button, and shouldn't stop it for good.
      onFocus={(e) => setFocused(e.target.matches(':focus-visible'))}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false)
      }}
    >
      {/* The whole circle is a pointer target; the title link below is
          the keyboard stop. */}
      <WorkLink href={href} className={styles.scope} tabIndex={-1} aria-hidden="true">
        <svg
          viewBox={`${-RADIUS - PAD} ${-RADIUS - PAD} ${(RADIUS + PAD) * 2} ${(RADIUS + PAD) * 2}`}
          className={styles.svg}
          aria-hidden="true"
        >
          <defs>
            <clipPath id={clipId}>
              <circle r={RADIUS} />
            </clipPath>
            <radialGradient id={`${maskId}-gradient`}>
              <stop offset="0.55" stopColor="#fff" />
              <stop offset="1" stopColor="#000" />
            </radialGradient>
            <mask id={maskId}>
              <circle r={RADIUS} fill={`url(#${maskId}-gradient)`} />
            </mask>
          </defs>

          <circle r={RADIUS} className={styles.field} />

          <g clipPath={`url(#${clipId})`}>
            {/* The plate: the work itself, exposed behind its star, with the
                chart still drawn over it. */}
            {/* Only the plates either side of the current one are mounted,
                so a year collection doesn't load all twelve at once, and the
                next is already there (at zero opacity) to fade in. */}
            {plates.map((p, i) =>
              Math.abs(i - plateIndex) <= 1 ? (
                <image
                  key={p.image}
                  href={p.image}
                  x={-RADIUS}
                  y={-RADIUS}
                  width={RADIUS * 2}
                  height={RADIUS * 2}
                  preserveAspectRatio="xMidYMid slice"
                  mask={`url(#${maskId})`}
                  className={`${styles.plate} ${i === plateIndex && plateVisible ? styles.plateVisible : ''}`}
                />
              ) : null
            )}

            {/* The sky, moved under a fixed eyepiece. */}
            <g ref={skyRef} transform={`translate(${-camRef.current.x} ${-camRef.current.y})`}>
              {layout.lines.map((l) => (
                <line
                  key={l.key}
                  x1={l.from.x}
                  y1={l.from.y}
                  x2={l.to.x}
                  y2={l.to.y}
                  className={`${styles.line} ${l.category === category ? styles.lineOwn : ''}`}
                  style={{ '--line-color': colorForCategory(l.category) }}
                />
              ))}
              {layout.ghosts.map((g) => (
                <circle key={g.key} cx={g.x} cy={g.y} r={0.45} className={styles.ghost} />
              ))}
              {layout.stars.map((s) => (
                <circle
                  key={s.key}
                  cx={s.x}
                  cy={s.y}
                  r={Math.max(s.size, 0.55)}
                  className={`${styles.star} ${s.work.category === category ? styles.starOwn : ''}`}
                  style={{ '--twinkle-dur': `${s.twinkleDur}s`, '--twinkle-delay': `${s.twinkleDelay}s` }}
                />
              ))}
              {layout.labels.map((l) => (
                <text
                  key={l.category}
                  x={l.x}
                  y={l.y}
                  className={`${styles.label} ${l.category === category ? styles.labelOwn : ''}`}
                  style={{ '--line-color': colorForCategory(l.category) }}
                >
                  {l.text}
                </text>
              ))}
            </g>

            {/* Graticule, like a reticle etched in the glass. */}
            <circle r={RADIUS / 2} className={styles.grid} />
            <line x1={-RADIUS} y1={0} x2={RADIUS} y2={0} className={styles.grid} />
            <line x1={0} y1={-RADIUS} x2={0} y2={RADIUS} className={styles.grid} />
          </g>

          {/* Crosshair on the target; it locks on once the scope settles. */}
          <g className={`${styles.crosshair} ${settled ? styles.locked : ''}`}>
            {settled && !plateVisible && <circle r={4.2} className={styles.pulse} />}
            <circle r={4.2} className={styles.reticle} />
            <path d="M0,-7.5 V-5.2 M0,5.2 V7.5 M-7.5,0 H-5.2 M5.2,0 H7.5" className={styles.reticle} />
          </g>

          {/* For a year collection: a dial of its twelve months, January
              at the top, running clockwise; the piece showing is lit. */}
          {monthSlots && (
            <g className={styles.dial}>
              {monthSlots.map((filled, slot) => {
                const a = (slot * 30 * Math.PI) / 180
                const r = RADIUS - 2
                const current = plate?.slot === slot
                return (
                  <circle
                    key={slot}
                    cx={Math.sin(a) * r}
                    cy={-Math.cos(a) * r}
                    r={current ? 0.85 : 0.45}
                    className={`${styles.dialDot} ${filled ? styles.dialFilled : ''} ${
                      current ? styles.dialCurrent : ''
                    }`}
                  />
                )
              })}
            </g>
          )}

          <circle r={RADIUS} className={styles.rim} />
          {RIM_TICKS.map((deg) => {
            const a = (deg * Math.PI) / 180
            const long = deg % 90 === 0
            const r1 = RADIUS + 0.6
            const r2 = RADIUS + (long ? 2.6 : 1.4)
            return (
              <line
                key={deg}
                x1={Math.sin(a) * r1}
                y1={-Math.cos(a) * r1}
                x2={Math.sin(a) * r2}
                y2={-Math.cos(a) * r2}
                className={styles.tick}
              />
            )
          })}
          <text x={0} y={-RADIUS - 3.6} className={styles.compass}>N</text>
          <text x={-RADIUS - 4} y={1} className={styles.compass}>E</text>
        </svg>
      </WorkLink>

      <figcaption className={styles.caption}>
        <span className={styles.head}>
          Now observing
          {entry && <span className={styles.designation}>{entry.designation}</span>}
        </span>
        <WorkLink href={href} className={styles.title}>
          {plate?.month ? `${plate.month} ${work.year}` : work.title}
          <span className={styles.arrow} aria-hidden="true">
            {href.startsWith('/') ? ' →' : ' ↗'}
          </span>
        </WorkLink>
        <span className={styles.meta}>
          {entry?.className ?? category} · {work.year}
          {plates.length > 1 ? (
            <> · plate {String(plateIndex + 1).padStart(2, '0')}/{String(plates.length).padStart(2, '0')}</>
          ) : (
            entry && <> · mag {entry.magnitude}</>
          )}
        </span>
        {targets.length > 1 && (
          <span className={styles.controls}>
            <button type="button" className={styles.stepBtn} onClick={() => step(-1)} aria-label="Previous work">
              ‹
            </button>
            <span className={styles.counter} aria-hidden="true">
              {String(index + 1).padStart(2, '0')} / {String(targets.length).padStart(2, '0')}
            </span>
            <button type="button" className={styles.stepBtn} onClick={() => step(1)} aria-label="Next work">
              ›
            </button>
          </span>
        )}
      </figcaption>
    </figure>
  )
}
