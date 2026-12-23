import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Scope, { colorForCategory } from './Scope'
import Coordinates from './Coordinates'
import { useSlew } from '../hooks/useSlew'
import { goToSky, skyChart } from '../utils/sky'
import styles from './LogTelescope.module.css'

// Quick enough to keep up with someone reading down the log, slow enough
// to feel the weight of it.
const slewMs = (dist) => Math.min(Math.max(dist * 14, 650), 1300)
// Year collections turn through their monthly pieces at this pace.
const MONTH_MS = 1900

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * The telescope beside the log. It points at whichever entry is being
 * read, and the work itself comes up in the lens; pieces with no picture
 * show their line instead. While the visitor is still passing entries by
 * (`waiting`) it holds where it is, dimmed. Looking closer goes to the piece's own page.
 */
export default function LogTelescope({ works, work, plates, waiting }) {
  const navigate = useNavigate()
  const reduceMotion = useMemo(prefersReducedMotion, [])
  const { layout, catalog } = skyChart(works)
  const star = layout.stars.find((s) => s.work === work)
  const entry = catalog.get(work.id)

  const slew = useSlew(star, slewMs, reduceMotion)
  const [month, setMonth] = useState({ work, index: 0 })
  const [hovering, setHovering] = useState(false)
  const [loaded, setLoaded] = useState(() => new Set())

  // Belongs to one work: a new one starts from its first plate.
  const plateIndex = month.work === work ? month.index % plates.length : 0
  const plate = plates[plateIndex]
  const ready = Boolean(plate.image) && loaded.has(plate.image)
  const exposed = slew.settled && ready

  // Fetched only once the scope comes to rest, so running down the log
  // doesn't load every image it passes. For a year, the next month too: it
  // has to be in before the plates turn, or the view would drop out.
  const next = plates[(plateIndex + 1) % plates.length]
  useEffect(() => {
    if (!slew.settled) return undefined
    const images = [plate.image, next.image].filter(Boolean).map((src) => {
      const img = new Image()
      img.onload = () => setLoaded((s) => (s.has(src) ? s : new Set(s).add(src)))
      img.src = src
      return img
    })
    return () => images.forEach((img) => (img.onload = null))
  }, [slew.settled, plate.image, next.image])

  const paused = hovering || reduceMotion
  const nextReady = loaded.has(next.image)
  useEffect(() => {
    if (!exposed || !nextReady || paused || plates.length < 2) return undefined
    const id = setTimeout(() => setMonth({ work, index: plateIndex + 1 }), MONTH_MS)
    return () => clearTimeout(id)
  }, [exposed, nextReady, paused, plates.length, plateIndex, work])

  const months = plates[0].month ? work.months.map((m) => Boolean(m.image)) : null

  return (
    <figure
      className={`${styles.telescope} ${waiting ? styles.waiting : ''}`}
      style={{ '--cat-color': colorForCategory(work.category) }}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
    >
      {/* The whole lens is a pointer target; "Look closer" below is the
          keyboard stop. */}
      <Link to={plate.href} className={styles.lens} tabIndex={-1} aria-hidden="true">
        <Scope
          layout={layout}
          slew={slew}
          category={work.category}
          plates={plate.image ? plates : []}
          plateIndex={plateIndex}
          exposed={exposed}
          monthSlots={months}
          clear
        />
        {!plate.image && work.desc && (
          <span className={`${styles.line} ${slew.settled ? styles.lineVisible : ''} ${
              slew.settled && slew.blur ? styles.lineRefocus : ''
            }`}>
            <span>{work.desc}</span>
          </span>
        )}
      </Link>

      <figcaption className={styles.caption}>
        <span className={styles.designation}>{entry?.designation}</span>
        <span className={styles.title}>{plate.title}</span>
        {entry && (
          <span className={styles.readout}>
            <Coordinates slew={slew} className={styles.coords} />
            <span className={styles.mag}>mag {entry.magnitude}</span>
          </span>
        )}
        <span className={styles.actions}>
          <Link to={plate.href} className={styles.action}>
            Look closer
          </Link>
          {star && (
            <button
              type="button"
              className={`${styles.action} ${styles.locate}`}
              onClick={() => goToSky(navigate, { x: star.x, y: star.y, zoom: 1.25, focusId: work.id })}
            >
              Find in sky
            </button>
          )}
        </span>
      </figcaption>
    </figure>
  )
}
