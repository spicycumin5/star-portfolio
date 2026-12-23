import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CONSTELLATIONS } from '../data/constellations'
import Coordinates from './Coordinates'
import { useSlew } from '../hooks/useSlew'
import { skyChart } from '../utils/sky'
import Scope, { colorForCategory } from './Scope'
import styles from './Eyepiece.module.css'

// How long the scope rests on each work, and how long the plate takes
// to fade back out before it slews to the next one.
const HOLD_MS = 5200
const FADE_OUT_MS = 650
// Year collections flip through their monthly pieces at this pace, and
// rest a little longer on the last one before moving on.
const MONTH_MS = 1700
const LAST_MONTH_MS = 2600
// Slew time grows with distance, within these bounds.
const SLEW_MIN_MS = 1200
const SLEW_MAX_MS = 2400
const slewMs = (dist) => Math.min(Math.max(dist * 18, SLEW_MIN_MS), SLEW_MAX_MS)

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
  const [leaving, setLeaving] = useState(false)
  const [hovering, setHovering] = useState(false)
  const [focused, setFocused] = useState(false)
  const [hidden, setHidden] = useState(false)

  const target = targets[index]
  const plates = useMemo(() => (target ? platesFor(target.work) : []), [target])

  const slew = useSlew(target?.star, slewMs, reduceMotion)
  const { settled } = slew

  useEffect(() => {
    setLeaving(false)
    setPlateIndex(0)
  }, [target])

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
        <Scope
          layout={layout}
          slew={slew}
          category={category}
          plates={plates}
          plateIndex={plateIndex}
          exposed={plateVisible}
          monthSlots={monthSlots}
        />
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
        <Coordinates slew={slew} className={styles.coords} />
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
