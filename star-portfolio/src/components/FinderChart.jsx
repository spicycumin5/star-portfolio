import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { CONSTELLATIONS } from '../data/constellations'
import { findStar, goToSky, skyChart } from '../utils/sky'
import styles from './FinderChart.module.css'

// Sky units from the star to the chart's rim.
const RADIUS = 26
// Tick marks around the rim, like a finder scope's setting circle.
const RIM_TICKS = Array.from({ length: 36 }, (_, i) => i * 10)

function colorForCategory(category) {
  return CONSTELLATIONS[category]?.color || `var(--cat-${category}, var(--gold))`
}

/**
 * A circular finder chart: the patch of the home sky around one work's
 * star, its constellation drawn in, the star itself under a reticle.
 * Clicking it returns to the sky with the camera centered on the star.
 */
export default function FinderChart({ works, work, className = '' }) {
  const navigate = useNavigate()
  const workId = work.id

  const data = useMemo(() => {
    const { star: target, entry } = findStar(works, work)
    if (!target) return null
    const { layout } = skyChart(works)
    const near = (p, pad = 0) => Math.hypot(p.x - target.x, p.y - target.y) < RADIUS + pad
    return {
      target,
      entry,
      stars: layout.stars.filter((s) => s !== target && near(s, 2)),
      ghosts: layout.ghosts.filter((g) => near(g, 2)),
      lines: layout.lines.filter((l) => near(l.from, RADIUS) || near(l.to, RADIUS)),
      labels: layout.labels.filter((l) => near(l, -4)),
    }
  }, [works, work])

  if (!data) return null
  const { target, entry, stars, ghosts, lines, labels } = data
  const { x, y } = target
  const category = target.work.category
  const color = colorForCategory(category)
  const clipId = `finder-clip-${workId}`

  function locate() {
    goToSky(navigate, { x, y, zoom: 1.25, focusId: workId, filter: category })
  }

  return (
    <figure className={`${styles.finder} ${className}`} style={{ '--cat-color': color }}>
      <button
        type="button"
        className={styles.chartButton}
        onClick={locate}
        // The caption's "Locate in sky" is the keyboard stop; this is
        // just a bigger target for the pointer.
        tabIndex={-1}
        aria-hidden="true"
      >
        <svg
          viewBox={`${x - RADIUS - 6} ${y - RADIUS - 6} ${(RADIUS + 6) * 2} ${(RADIUS + 6) * 2}`}
          className={styles.svg}
          aria-hidden="true"
        >
          <defs>
            <clipPath id={clipId}>
              <circle cx={x} cy={y} r={RADIUS} />
            </clipPath>
          </defs>

          <circle cx={x} cy={y} r={RADIUS} className={styles.field} />

          <g clipPath={`url(#${clipId})`}>
            {/* Graticule */}
            <circle cx={x} cy={y} r={RADIUS / 2} className={styles.grid} />
            <line x1={x - RADIUS} y1={y} x2={x + RADIUS} y2={y} className={styles.grid} />
            <line x1={x} y1={y - RADIUS} x2={x} y2={y + RADIUS} className={styles.grid} />

            {lines.map((l) => (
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

            {ghosts.map((g) => (
              <circle key={g.key} cx={g.x} cy={g.y} r={0.45} className={styles.ghost} />
            ))}

            {stars.map((s) => (
              <circle
                key={s.key ?? s.work.id}
                cx={s.x}
                cy={s.y}
                r={Math.max(s.size, 0.55)}
                className={`${styles.star} ${s.work.category === category ? styles.starOwn : ''}`}
              />
            ))}

            {labels.map((l) => (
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

          {/* The work itself: a sparkle under a reticle. */}
          <g transform={`translate(${x} ${y})`}>
            <circle r={4.2} className={styles.pulse} />
            <circle r={4.2} className={styles.reticle} />
            <path d="M0,-7.5 V-5.2 M0,5.2 V7.5 M-7.5,0 H-5.2 M5.2,0 H7.5" className={styles.reticle} />
            <path
              d="M2.2,0 L0.55,0.55 L0,2.2 L-0.55,0.55 L-2.2,0 L-0.55,-0.55 L0,-2.2 L0.55,-0.55 Z"
              className={styles.target}
            />
          </g>

          {/* Rim: setting-circle ticks, and N up / E left as on a sky chart. */}
          <circle cx={x} cy={y} r={RADIUS} className={styles.rim} />
          {RIM_TICKS.map((deg) => {
            const a = (deg * Math.PI) / 180
            const long = deg % 90 === 0
            const r1 = RADIUS + 0.6
            const r2 = RADIUS + (long ? 2.6 : 1.4)
            return (
              <line
                key={deg}
                x1={x + Math.sin(a) * r1}
                y1={y - Math.cos(a) * r1}
                x2={x + Math.sin(a) * r2}
                y2={y - Math.cos(a) * r2}
                className={styles.tick}
              />
            )
          })}
          <text x={x} y={y - RADIUS - 3.6} className={styles.compass}>N</text>
          <text x={x - RADIUS - 4} y={y + 1} className={styles.compass}>E</text>
        </svg>
      </button>

      <figcaption className={styles.caption}>
        <span className={styles.captionHead}>Finder chart</span>
        {entry && <span className={styles.designation}>{entry.designation}</span>}
        <button type="button" className={styles.locate} onClick={locate}>
          Locate in sky →
        </button>
      </figcaption>
    </figure>
  )
}
