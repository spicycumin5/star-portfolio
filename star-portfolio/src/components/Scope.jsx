import { useEffect, useId, useRef } from 'react'
import { CONSTELLATIONS } from '../data/constellations'
import styles from './Scope.module.css'

// Sky units from the center of the eyepiece to its rim, and the margin
// around it for the scale.
const RADIUS = 30
const PAD = 2
const TICKS = Array.from({ length: 72 }, (_, i) => i * 5)

export function colorForCategory(category) {
  return CONSTELLATIONS[category]?.color || `var(--cat-${category}, var(--gold))`
}

/**
 * The view through a telescope: the home sky moving under a round field,
 * with a work's image coming into focus over it, drawn as a
 * chart circle. Drawing only; whoever holds it decides where it points (`slew`,
 * from useSlew) and what's exposed. With `clear`, the chart steps back
 * while an image is up, so the piece can be seen properly rather than as
 * a ghost behind the stars.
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
  const plate = plates[plateIndex] ?? null

  // The last image seen, to throw out of focus as the scope swings away
  // from a work whose own plates are already gone.
  const lastRef = useRef(null)
  useEffect(() => {
    if (exposed && plate) lastRef.current = plate
  }, [exposed, plate])
  const last = lastRef.current
  const parting = !exposed && last && !plates.some((p) => p.image === last.image) ? last : null

  const image = (p, className) => (
    <img
      key={p.image}
      src={p.image}
      alt=""
      draggable={false}
      className={`${styles.plate} ${className}`}
      style={{ '--zoom': p.zoom ?? 1, objectPosition: p.top ? 'top' : undefined }}
    />
  )

  return (
    <span className={`${styles.scope} ${clear ? styles.clear : ''} ${exposed ? styles.exposed : ''}`}>
      {/* Plain images rather than svg ones: Safari can't blur those. */}
      <span className={styles.view}>
        {parting && <span className={styles.parting}>{image(parting, styles.plateVisible)}</span>}
        <span
          className={`${styles.focus} ${slew.blur ? styles.refocus : ''}`}
          style={{ '--blur': slew.blur }}
        >
          {/* Only the plates either side of the current one are mounted, so
              a year collection doesn't load all twelve at once, and the
              next is already there (at zero opacity) to fade in. */}
          {plates.map((p, i) =>
            Math.abs(i - plateIndex) <= 1
              ? image(p, i === plateIndex && exposed ? styles.plateVisible : '')
              : null
          )}
        </span>
      </span>

      <svg
        viewBox={`${-RADIUS - PAD} ${-RADIUS - PAD} ${(RADIUS + PAD) * 2} ${(RADIUS + PAD) * 2}`}
        className={styles.svg}
        style={{ '--cat-color': colorForCategory(category) }}
        aria-hidden="true"
      >
        <defs>
          <clipPath id={clipId}>
            <circle r={RADIUS} />
          </clipPath>
        </defs>

        <g clipPath={`url(#${clipId})`}>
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

        {/* The edge: a hairline, and outside it a scale that useSlew turns
            as the scope swings. */}
        <circle r={RADIUS} className={styles.rim} />
        <g ref={slew.ringRef}>
          {TICKS.map((deg) => (
            <line
              key={deg}
              y1={-RADIUS - (deg % 30 === 0 ? 0.1 : 0.9)}
              y2={-RADIUS - 1.9}
              transform={`rotate(${deg})`}
              className={styles.tick}
            />
          ))}
        </g>
      </svg>
    </span>
  )
}
