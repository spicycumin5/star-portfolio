import { useId } from 'react'
import { CONSTELLATIONS } from '../data/constellations'
import styles from './Scope.module.css'

// Sky units from the center of the eyepiece to its rim, and a margin
// around it for the rim ticks and compass letters.
const RADIUS = 26
const PAD = 6
const RIM_TICKS = Array.from({ length: 36 }, (_, i) => i * 10)

export function colorForCategory(category) {
  return CONSTELLATIONS[category]?.color || `var(--cat-${category}, var(--gold))`
}

/**
 * The view through a telescope: the home sky moving under a round field,
 * with a work's image exposed over it. Drawing only; whoever holds it
 * decides where it points (`slew`, from useSlew) and what's exposed.
 * With `clear`, the chart steps back while an image is up, so the piece
 * can be seen properly rather than as a ghost behind the stars.
 *
 * `plates`: [{ image, slot?, zoom?, top? }]. `zoom` enlarges an image past
 * the rim (to push baked-in bars out of view); `top` crops from the top.
 */
export default function Scope({
  layout,
  slew,
  category,
  plates,
  plateIndex,
  exposed,
  monthSlots,
  clear = false,
}) {
  // Two scopes can share a page, so their clip paths need their own ids.
  const id = useId().replace(/:/g, '')
  const clipId = `scope-clip-${id}`
  const maskId = `scope-mask-${id}`
  const plate = plates[plateIndex] ?? null

  return (
    <svg
      viewBox={`${-RADIUS - PAD} ${-RADIUS - PAD} ${(RADIUS + PAD) * 2} ${(RADIUS + PAD) * 2}`}
      className={`${styles.svg} ${clear && exposed ? styles.clear : ''}`}
      style={{ '--cat-color': colorForCategory(category) }}
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clipId}>
          <circle r={RADIUS} />
        </clipPath>
        <radialGradient id={`${maskId}-gradient`}>
          <stop offset={clear ? 0.9 : 0.55} stopColor="#fff" />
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
              x={-RADIUS * (p.zoom ?? 1)}
              y={-RADIUS * (p.zoom ?? 1)}
              width={RADIUS * 2 * (p.zoom ?? 1)}
              height={RADIUS * 2 * (p.zoom ?? 1)}
              preserveAspectRatio={`xMidY${p.top ? 'Min' : 'Mid'} slice`}
              mask={`url(#${maskId})`}
              className={`${styles.plate} ${i === plateIndex && exposed ? styles.plateVisible : ''}`}
            />
          ) : null
        )}

        {/* The sky, moved under a fixed eyepiece. */}
        <g
          ref={slew.skyRef}
          className={styles.chart}
          transform={`translate(${-slew.camRef.current.x} ${-slew.camRef.current.y})`}
        >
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
      <g className={`${styles.crosshair} ${slew.settled ? styles.locked : ''}`}>
        {slew.settled && !exposed && <circle r={4.2} className={styles.pulse} />}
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
  )
}
