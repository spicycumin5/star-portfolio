import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { goToSky, skyChart } from '../utils/sky'
import styles from './ConstellationGlyph.module.css'

// Sky units of margin around the figure.
const PAD = 6

/**
 * One discipline's constellation, drawn small beside its section of the
 * log: the same stars, lines and empty slots as the sky, so the list
 * reads as a key to it. `activeId` puts a reticle on that work's star;
 * hovering a star reports it through `onHover` so the row can light up
 * in return. Clicking flies to the constellation (or the star) in the sky.
 */
export default function ConstellationGlyph({ works, category, name, activeId, onHover }) {
  const navigate = useNavigate()

  const data = useMemo(() => {
    const { layout } = skyChart(works)
    const stars = layout.stars.filter((s) => s.work.category === category)
    if (!stars.length) return null
    const ghosts = layout.ghosts.filter((g) => g.category === category)
    const lines = layout.lines.filter((l) => l.category === category)
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
    ;[...stars, ...ghosts].forEach(({ x, y }) => {
      minX = Math.min(minX, x)
      maxX = Math.max(maxX, x)
      minY = Math.min(minY, y)
      maxY = Math.max(maxY, y)
    })
    // Square, so every glyph sits in the same box whatever its shape.
    const side = Math.max(maxX - minX, maxY - minY) + PAD * 2
    const cx = (minX + maxX) / 2
    const cy = (minY + maxY) / 2
    return {
      stars,
      ghosts,
      lines,
      anchor: layout.anchors[category] ?? { x: cx, y: cy },
      viewBox: `${cx - side / 2} ${cy - side / 2} ${side} ${side}`,
      unit: side / 60,
    }
  }, [works, category])

  if (!data) return null
  const { stars, ghosts, lines, anchor, viewBox, unit } = data
  const active = stars.find((s) => s.work.id === activeId)

  const locateConstellation = () =>
    goToSky(navigate, { x: anchor.x, y: anchor.y, zoom: 1.1, filter: category })
  const locateStar = (star) =>
    goToSky(navigate, { x: star.x, y: star.y, zoom: 1.25, focusId: star.work.id, filter: category })

  return (
    <figure className={styles.glyph}>
      <svg viewBox={viewBox} className={styles.svg} aria-hidden="true" onClick={locateConstellation}>
        {lines.map((l) => (
          <line
            key={l.key}
            x1={l.from.x}
            y1={l.from.y}
            x2={l.to.x}
            y2={l.to.y}
            className={`${styles.line} ${
              active && (l.from === active || l.to === active) ? styles.lineActive : ''
            }`}
          />
        ))}
        {ghosts.map((g) => (
          <circle key={g.key} cx={g.x} cy={g.y} r={0.6 * unit} className={styles.ghost} />
        ))}
        {stars.map((s) => (
          <g key={s.key}>
            <circle
              cx={s.x}
              cy={s.y}
              r={Math.max(s.size * 1.15, 0.75) * unit}
              className={`${styles.star} ${s.kind === 'outlier' ? styles.outlier : ''} ${
                s === active ? styles.starActive : ''
              }`}
            />
            {/* A generous invisible hit area — the dots themselves are tiny. */}
            <circle
              cx={s.x}
              cy={s.y}
              r={3.2 * unit}
              className={styles.hit}
              onMouseEnter={() => onHover?.(s.work.id)}
              onMouseLeave={() => onHover?.(null)}
              onClick={(e) => {
                e.stopPropagation()
                locateStar(s)
              }}
            >
              <title>{s.work.title}</title>
            </circle>
          </g>
        ))}
        {active && (
          <g transform={`translate(${active.x} ${active.y}) scale(${unit})`} className={styles.marker}>
            <circle r={3.6} className={styles.pulse} />
            <circle r={3.6} className={styles.reticle} />
            <path d="M0,-6.4 V-4.4 M0,4.4 V6.4 M-6.4,0 H-4.4 M4.4,0 H6.4" className={styles.reticle} />
          </g>
        )}
      </svg>
      <figcaption className={styles.caption}>
        <span className={styles.name}>{name}</span>
        <button type="button" className={styles.locate} onClick={locateConstellation}>
          Locate in sky →
        </button>
      </figcaption>
    </figure>
  )
}
