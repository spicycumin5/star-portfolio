import { forwardRef, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { DIVE_EVENT, SKY_CAMERA_EVENT } from '../hooks/useStarfield'
import { useSkyCamera } from '../hooks/useSkyCamera'
import { buildLayout } from './skyLayout'
import { buildCatalog } from './starCatalog'
import { CONSTELLATIONS, WORLD, HOME_CAMERA } from '../data/constellations'
import { sourceName } from '../data/site'
import { playStarFlare } from '../utils/starFlare'
import styles from './ConstellationView.module.css'

// Essays live off-site, so the strip says where a click will take you
// instead of a generic "View".
function actionLabel(work) {
  if (work.category === 'writing' && work.link) {
    const source = sourceName(work.link)
    return source ? `Read on ${source} ↗` : 'Read ↗'
  }
  return 'View →'
}

// The catalogue panel's footer: "Click to view →", "Click to read on …".
function clickHint(work) {
  const label = actionLabel(work)
  return `Click to ${label.charAt(0).toLowerCase()}${label.slice(1)}`
}

const CATEGORY_COLORS = {
  music: 'var(--cat-music)',
  art: 'var(--cat-art)',
  video: 'var(--cat-video)',
  writing: 'var(--cat-writing)',
  code: 'var(--cat-code)',
}

function colorForCategory(category) {
  return CONSTELLATIONS[category]?.color || CATEGORY_COLORS[category] || 'var(--gold)'
}

// How long the click-to-dive zoom runs before the route changes.
const DIVE_MS = 800
// Matches .line's stroke-width (screen px) in ConstellationView.module.css.
const LINE_WIDTH_PX = 0.75
// Below this width the sky is small enough that drifting stars slide into
// each other's (already enlarged) tap targets, so parallax is off there.
// Same cutoff Home uses to default to the log view on small screens.
const NARROW_MAX_WIDTH = 700
// The camera shows this many sky units across at zoom 1 (landscape).
const BASE_VIEW = 160
// How far the visitor can zoom out / in (1 = BASE_VIEW across).
const ZOOM_RANGE = [0.45, 1.8]
// Factor per click of the zoom buttons.
const ZOOM_STEP = 1.35
// Edge markers stay this far inside the frame: clear of the HUD at the
// top, the hover strip at the bottom, and the window edges at the sides.
const MARKER_INSET = { top: 128, right: 28, bottom: 104, left: 28 }
// ...and never closer than this to the window's actual edge.
const MARKER_EDGE = 12
// Focusing a star that's off-screen flies the camera to it; "on-screen"
// means at least this many px inside the frame.
const FOCUS_INSET_PX = 40
// The catalogue panel sits this far (px, each axis) off its star.
const LOG_GAP = 22
// Its leader line stops this short of the star's center.
const LOG_LEADER_TRIM = 9
// The drag prompt bows out after this long on screen, dragged or not.
const HINT_MS = 15000

const canHoverNow = () =>
  typeof window !== 'undefined' &&
  window.innerWidth >= NARROW_MAX_WIDTH &&
  window.matchMedia('(hover: hover) and (pointer: fine)').matches

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

export default function ConstellationView({ works, activeFilter }) {
  const navigate = useNavigate()
  const [hovered, setHovered] = useState(null)
  const [selectedId, setSelectedId] = useState(null)
  const [burstingId, setBurstingId] = useState(null)
  const [diveOrigin, setDiveOrigin] = useState(null)
  const [narrow] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < NARROW_MAX_WIDTH
  )
  const [reducedMotion] = useState(prefersReducedMotion)
  const [hintHidden, setHintHidden] = useState(() => {
    try {
      return Boolean(sessionStorage.getItem('skyHintSeen'))
    } catch {
      return false
    }
  })

  const [skyInView, setSkyInView] = useState(false)

  const layout = useMemo(
    () => buildLayout(works, CONSTELLATIONS, { narrow }),
    [works, narrow]
  )
  const { stars, ghosts, lines, labels, anchors, field, revealDuration } = layout
  const catalog = useMemo(() => buildCatalog(stars, CONSTELLATIONS, WORLD), [stars])

  // Pointer devices get the catalogue panel beside the hovered star;
  // touch and narrow screens keep the bottom strip (it carries the
  // tap-to-confirm button).
  const [canHover] = useState(canHoverNow)
  // The star the panel describes. Unlike `hovered` it isn't cleared on
  // mouse-out, so the panel keeps its content while it fades away.
  const [logStar, setLogStar] = useState(null)
  const showStar = useCallback((star) => {
    setHovered(star)
    if (star) setLogStar(star)
  }, [])

  const containerRef = useRef(null)
  const svgRef = useRef(null)
  const vignetteRef = useRef(null)
  const lineRefs = useRef([])
  const fieldRefs = useRef([])
  const labelRefs = useRef([])
  const starRefs = useRef([])
  // The camera window last written to the svg (see onFrame).
  const drawnRef = useRef(null)
  const markerRefs = useRef([])
  const chevronRefs = useRef([])
  const zoomInRef = useRef(null)
  const zoomOutRef = useRef(null)
  const markerSizes = useRef([])
  // Line width in viewBox units for the reveal trace — see the line JSX.
  const revealStrokeRef = useRef(0)
  const logRef = useRef(null)
  const logStarRef = useRef(null)
  const logSizeRef = useRef(null)

  // Pin the catalogue panel beside its star: up and to the right by
  // default, flipping left / below when that would leave the frame (or
  // slide under the HUD), with a leader line from its nearest corner to
  // the star like an annotation on a chart.
  const placeLog = useCallback((cam, view) => {
    const el = logRef.current
    const star = logStarRef.current
    const size = logSizeRef.current
    if (!el || !star || !size || !view) return
    const { scale, cw, ch } = view
    const d = 1 + (star.depth ?? 0)
    const px = (star.x - cam.x) * d * scale + cw / 2
    const py = (star.y - cam.y) * d * scale + ch / 2
    const { w, h } = size

    const toLeft = px + LOG_GAP + w > cw - MARKER_EDGE
    const below = py - LOG_GAP - h < MARKER_INSET.top
    let left = toLeft ? px - LOG_GAP - w : px + LOG_GAP
    let top = below ? py + LOG_GAP : py - LOG_GAP - h
    left = Math.min(Math.max(left, MARKER_EDGE), Math.max(cw - MARKER_EDGE - w, MARKER_EDGE))
    top = Math.min(Math.max(top, MARKER_EDGE), Math.max(ch - MARKER_EDGE - h, MARKER_EDGE))
    el.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`

    // Leader: from the corner facing the star, toward it.
    const cx = toLeft ? w : 0
    const cy = below ? 0 : h
    const dx = px - (left + cx)
    const dy = py - (top + cy)
    const len = Math.max(Math.hypot(dx, dy) - LOG_LEADER_TRIM, 0)
    el.style.setProperty('--lead-x', `${cx}px`)
    el.style.setProperty('--lead-y', `${cy}px`)
    el.style.setProperty('--lead-len', `${len}px`)
    el.style.setProperty('--lead-angle', `${Math.atan2(dy, dx)}rad`)
  }, [])

  // 'pending' (hidden, waiting to scroll into view) → 'revealing' → 'done'
  const [reveal, setReveal] = useState(() => {
    if (prefersReducedMotion()) return 'done'
    try {
      return sessionStorage.getItem('skyRevealed') ? 'done' : 'pending'
    } catch {
      return 'done'
    }
  })

  // ── Camera ──
  // Every frame the camera moves, write the new window onto the world:
  // the svg's viewBox (the layout stays in literal world coordinates),
  // each parallax group's offset, each line's
  // endpoints (SVG lines have no CSS-settable geometry), the edge markers
  // pointing at whatever's off-screen, and a nudge to the background
  // starfield so it drifts along as the deepest layer.
  const onFrame = useCallback(
    (cam, view) => {
      const svg = svgRef.current
      const container = containerRef.current
      if (!svg || !container) return
      const { vw, vh, scale, cw, ch, swipeable, dockProgress } = view

      container.classList.toggle(styles.swipeable, swipeable)
      if (vignetteRef.current) vignetteRef.current.style.opacity = dockProgress

      // Scrolling the page also lands here, with the camera standing
      // still: leave the svg alone then, or it repaints for nothing.
      const drawn = drawnRef.current
      if (
        drawn &&
        drawn.stars === stars &&
        drawn.x === cam.x &&
        drawn.y === cam.y &&
        drawn.vw === vw &&
        drawn.cw === cw &&
        drawn.ch === ch
      ) {
        return
      }
      drawnRef.current = { stars, x: cam.x, y: cam.y, vw, cw, ch }

      svg.setAttribute('viewBox', `${cam.x - vw / 2} ${cam.y - vh / 2} ${vw} ${vh}`)

      // Parallax, written straight to each group. (Not through CSS
      // variables on the svg: every element inside would inherit them and
      // be restyled on every frame.)
      const shift = (el, dx, dy) => el?.setAttribute('transform', `translate(${dx} ${dy})`)
      field.forEach(({ follow }, i) =>
        shift(fieldRefs.current[i], (cam.x - HOME_CAMERA.x) * follow, (cam.y - HOME_CAMERA.y) * follow)
      )
      const applyDepth = (items, refs) =>
        items.forEach(({ x, y, depth }, i) => {
          if (depth) shift(refs.current[i], (x - cam.x) * depth, (y - cam.y) * depth)
        })
      applyDepth(labels, labelRefs)
      applyDepth(stars, starRefs)

      for (let i = 0; i < lines.length; i++) {
        const el = lineRefs.current[i]
        if (!el) continue
        const { from, to } = lines[i]
        const fd = from.depth ?? 0
        const td = to.depth ?? 0
        el.setAttribute('x1', from.x + (from.x - cam.x) * fd)
        el.setAttribute('y1', from.y + (from.y - cam.y) * fd)
        el.setAttribute('x2', to.x + (to.x - cam.x) * td)
        el.setAttribute('y2', to.y + (to.y - cam.y) * td)
      }

      // Edge markers: where the ray from the frame's center toward each
      // constellation leaves the (inset) frame.
      const left = MARKER_INSET.left
      const top = MARKER_INSET.top
      const right = cw - MARKER_INSET.right
      const bottom = ch - MARKER_INSET.bottom
      const rcx = (left + right) / 2
      const rcy = (top + bottom) / 2
      const hx = (right - left) / 2
      const hy = (bottom - top) / 2
      for (let i = 0; i < labels.length; i++) {
        const el = markerRefs.current[i]
        if (!el) continue
        const label = labels[i]
        const px = (label.x - cam.x) * scale + cw / 2
        const py = (label.y - cam.y) * scale + ch / 2
        const inside = px >= left && px <= right && py >= top && py <= bottom
        if (inside || hx <= 0 || hy <= 0) {
          el.classList.add(styles.markerHidden)
          continue
        }
        el.classList.remove(styles.markerHidden)
        const dx = px - rcx
        const dy = py - rcy
        const t = Math.min(hx / Math.max(Math.abs(dx), 1e-6), hy / Math.max(Math.abs(dy), 1e-6))
        // Keep the whole label inside the frame (its size is static, so
        // measure it once rather than forcing layout every frame).
        let size = markerSizes.current[i]
        if (!size) size = markerSizes.current[i] = { w: el.offsetWidth, h: el.offsetHeight }
        const mx = Math.min(Math.max(rcx + dx * t, MARKER_EDGE + size.w / 2), cw - MARKER_EDGE - size.w / 2)
        const my = Math.min(Math.max(rcy + dy * t, top), ch - MARKER_EDGE - size.h / 2)
        el.style.transform = `translate(${mx}px, ${my}px) translate(-50%, -50%)`
        const chevron = chevronRefs.current[i]
        if (chevron) chevron.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`
      }

      placeLog(cam, view)

      if (zoomInRef.current) zoomInRef.current.disabled = cam.zoom >= ZOOM_RANGE[1] - 1e-3
      if (zoomOutRef.current) zoomOutRef.current.disabled = cam.zoom <= ZOOM_RANGE[0] + 1e-3

      window.dispatchEvent(
        new CustomEvent(SKY_CAMERA_EVENT, {
          detail: { x: (cam.x - HOME_CAMERA.x) * scale, y: (cam.y - HOME_CAMERA.y) * scale },
        })
      )
    },
    [field, stars, lines, labels, placeLog]
  )

  const camera = useSkyCamera({
    containerRef,
    world: WORLD,
    initial: HOME_CAMERA,
    baseView: BASE_VIEW,
    zoomRange: ZOOM_RANGE,
    reducedMotion,
    onFrame,
  })

  // A new star in the panel: measure it (its size only changes with its
  // content) and place it now — a still camera won't run onFrame.
  useLayoutEffect(() => {
    logStarRef.current = logStar
    const el = logRef.current
    if (!el || !logStar) return
    logSizeRef.current = { w: el.offsetWidth, h: el.offsetHeight }
    placeLog(camera.get(), camera.view())
  }, [logStar, camera, placeLog])

  // Arriving from a work page's "Locate in sky": the camera already
  // starts on the star (see FinderChart); point it out by opening its
  // entry until the visitor starts exploring on their own.
  useEffect(() => {
    let focusId
    try {
      focusId = Number(sessionStorage.getItem('skyFocus'))
    } catch {
      return undefined
    }
    const star = focusId && stars.find((s) => s.work.id === focusId)
    if (!star) {
      if (focusId) sessionStorage.removeItem('skyFocus')
      return undefined
    }
    let shown = false
    const clear = () => {
      if (shown) setHovered((h) => (h === star ? null : h))
    }
    // After the camera has measured itself and the page has scrolled.
    // Consumed here rather than on read, so StrictMode's double effect
    // run in development doesn't eat it.
    const showId = setTimeout(() => {
      shown = true
      showStar(star)
      try {
        sessionStorage.removeItem('skyFocus')
      } catch {
        // Nothing to clean up then.
      }
    }, 450)
    const hideId = setTimeout(clear, 6000)
    const off = camera.onInteract(clear)
    return () => {
      clearTimeout(showId)
      clearTimeout(hideId)
      off?.()
    }
    // Once per arrival, not whenever the layout recomputes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Keep the sky still while a star is hovered, focused or selected, so
  // it doesn't drift out from under the cursor mid-read.
  useEffect(() => {
    camera.hold(Boolean(hovered))
  }, [camera, hovered])

  // The background field should settle back to rest once the sky is gone.
  useEffect(
    () => () =>
      window.dispatchEvent(new CustomEvent(SKY_CAMERA_EVENT, { detail: { x: 0, y: 0 } })),
    []
  )

  // The drag prompt appears once the sky is on screen, and the first real
  // drag (or HINT_MS in view) retires it for the session.
  useEffect(() => {
    if (hintHidden) return undefined
    const observer = new IntersectionObserver(
      ([entry]) => setSkyInView(entry.isIntersecting),
      { threshold: 0.6 }
    )
    observer.observe(containerRef.current)
    return () => observer.disconnect()
  }, [hintHidden])

  useEffect(() => {
    if (hintHidden || !skyInView) return undefined
    const retire = () => {
      setHintHidden(true)
      try {
        sessionStorage.setItem('skyHintSeen', '1')
      } catch {
        // Then it just shows again next visit.
      }
    }
    const id = setTimeout(retire, HINT_MS)
    const off = camera.onPan(retire)
    return () => {
      clearTimeout(id)
      off()
    }
  }, [camera, hintHidden, skyInView])

  // Choosing a constellation in the HUD flies the camera to it; "All"
  // returns home. Not on mount: the camera has its own idea of where to
  // start (wherever the visitor left it).
  // Compared against the last filter rather than a "first run" flag, so
  // StrictMode's double effect run doesn't count as a change.
  const prevFilterRef = useRef(activeFilter)
  useEffect(() => {
    if (prevFilterRef.current === activeFilter) return
    prevFilterRef.current = activeFilter
    // Keeps whatever zoom the visitor has chosen.
    const target = activeFilter === 'all' ? HOME_CAMERA : anchors[activeFilter]
    if (target) camera.flyTo({ x: target.x, y: target.y })
  }, [activeFilter, anchors, camera])

  // ── Reveal ──
  useEffect(() => {
    if (reveal !== 'pending') return undefined
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        revealStrokeRef.current = LINE_WIDTH_PX / camera.view().scale
        setReveal('revealing')
      },
      { threshold: 0.3 }
    )
    observer.observe(containerRef.current)
    return () => observer.disconnect()
  }, [reveal, camera])

  useEffect(() => {
    if (reveal !== 'revealing') return undefined
    try {
      sessionStorage.setItem('skyRevealed', '1')
    } catch {
      // Without storage the reveal just replays next time — harmless.
    }
    const id = setTimeout(() => setReveal('done'), revealDuration * 1000)
    return () => clearTimeout(id)
  }, [reveal, revealDuration])

  // Home fades its hero/HUD while a dive is underway (see Home.module.css);
  // make sure that flag never outlives this view.
  useEffect(() => () => delete document.documentElement.dataset.diving, [])

  const hoveredCategory = hovered?.work.category ?? null

  const isDimmed = (category) => activeFilter !== 'all' && category !== activeFilter
  const isHighlighted = (category) => activeFilter !== 'all' && category === activeFilter

  // On touch devices there's no hover preview, so a tap selects (shows the
  // strip) instead of navigating immediately — a second tap, or the strip's
  // "View" button, confirms. Mouse clicks (which already had a hover
  // preview) and keyboard Enter (which already had a focus preview)
  // navigate right away.
  function handleSelect(star, viaButton = false) {
    const { work } = star
    if (burstingId) return
    const hasHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches
    if (!hasHover && !viaButton && selectedId !== work.id) {
      setSelectedId(work.id)
      showStar(star)
      return
    }
    if (work.category === 'writing' && work.link) {
      window.open(work.link, '_blank', 'noreferrer')
      return
    }
    setBurstingId(work.id)
    if (reducedMotion) {
      navigate(`/work/${work.id}`)
      return
    }

    // Dive: zoom the sky in on the clicked star (where the camera has it
    // right now) while the background starfield warps toward the same
    // screen point and the star flares into a glow that fills the screen.
    // Then hand off to the work page, which fades in out of that glow
    // (the starfield plays its arrival burst behind it).
    const origin = camera.project(star.x, star.y, star.depth)
    camera.freeze()
    setDiveOrigin(origin)
    document.documentElement.dataset.diving = ''
    const rect = containerRef.current.getBoundingClientRect()
    const screen = { x: rect.left + origin.x, y: rect.top + origin.y }
    window.dispatchEvent(new CustomEvent(DIVE_EVENT, { detail: { ...screen, duration: DIVE_MS } }))
    const flare = playStarFlare({
      ...screen,
      color: colorForCategory(work.category),
      duration: DIVE_MS,
    })
    setTimeout(() => {
      navigate(`/work/${work.id}`)
      flare.reveal()
    }, DIVE_MS)
  }

  function handleStarClick(star) {
    // A drag that happens to end on a star is not a click on it.
    if (camera.consumeDragged()) return
    handleSelect(star)
  }

  function handleStarFocus(star) {
    showStar(star)
    if (!camera.isInView(star.x, star.y, star.depth, FOCUS_INSET_PX)) {
      camera.flyTo({ x: star.x, y: star.y }, 600)
    }
  }

  const revealClass =
    reveal === 'pending' ? styles.revealPending : reveal === 'revealing' ? styles.revealing : ''

  const homeView = BASE_VIEW / (HOME_CAMERA.zoom ?? 1)
  const initialViewBox = `${HOME_CAMERA.x - homeView / 2} ${HOME_CAMERA.y - (homeView * 9) / 32} ${homeView} ${(homeView * 9) / 16}`

  return (
    <div
      className={`${styles.sky} ${diveOrigin ? styles.skyDiving : ''}`}
      ref={containerRef}
      tabIndex={0}
      role="region"
      aria-label="Sky chart. Drag or use the arrow keys to pan; pinch or use plus and minus to zoom."
    >
      <svg
        ref={svgRef}
        viewBox={initialViewBox}
        preserveAspectRatio="none"
        className={`${styles.svg} ${revealClass} ${diveOrigin ? styles.diving : ''}`}
        style={{
          ...(diveOrigin ? { transformOrigin: `${diveOrigin.x}px ${diveOrigin.y}px` } : null),
        }}
      >
        {/* Deep field: decorative dust at two distances behind the chart. */}
        {field.map((layer, i) => (
          <g key={layer.follow} ref={(el) => (fieldRefs.current[i] = el)} className={styles.field}>
            {layer.paths.map((p) => (
              <path
                key={p.width}
                d={p.d}
                className={styles.fieldDots}
                style={{ strokeWidth: p.width, strokeOpacity: p.opacity }}
              />
            ))}
          </g>
        ))}

        <g>
          {lines.map(({ key, from, to, category, revealDelay }, i) => (
            <line
              key={key}
              ref={(el) => (lineRefs.current[i] = el)}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              // The reveal traces each line with pathLength="1" dashes,
              // which non-scaling-stroke would measure in screen px
              // instead. So while revealing, the stroke goes back to
              // viewBox units, with a width converted to match.
              pathLength={reveal === 'revealing' ? 1 : undefined}
              vectorEffect={reveal === 'revealing' ? undefined : 'non-scaling-stroke'}
              style={{
                '--cat-color': colorForCategory(category),
                '--reveal-delay': `${revealDelay}s`,
                strokeWidth: reveal === 'revealing' ? revealStrokeRef.current : undefined,
              }}
              className={`${styles.line} ${isDimmed(category) ? styles.dimmed : ''} ${
                isHighlighted(category) ? styles.lineHighlighted : ''
              } ${hoveredCategory === category ? styles.lineActive : ''}`}
            />
          ))}
        </g>

        {labels.map((label, i) => (
          <g key={label.category} ref={(el) => (labelRefs.current[i] = el)}>
            <text
              x={label.x}
              y={label.y}
              style={{
                '--cat-color': colorForCategory(label.category),
                '--reveal-delay': `${label.revealDelay}s`,
              }}
              className={`${styles.clusterLabel} ${
                isDimmed(label.category) ? styles.dimmed : ''
              } ${isHighlighted(label.category) ? styles.clusterLabelActive : ''} ${
                hoveredCategory === label.category ? styles.clusterLabelHover : ''
              }`}
            >
              {label.text}
            </text>
            {label.name && (
              <text
                x={label.x}
                y={label.y + 3.4}
                style={{ '--reveal-delay': `${label.revealDelay + 0.3}s` }}
                className={`${styles.clusterName} ${
                  isDimmed(label.category) ? styles.dimmed : ''
                } ${
                  isHighlighted(label.category) || hoveredCategory === label.category
                    ? styles.clusterNameActive
                    : ''
                }`}
              >
                {label.name}
              </text>
            )}
          </g>
        ))}

        {ghosts.map((ghost) => (
          <circle
            key={ghost.key}
            cx={ghost.x}
            cy={ghost.y}
            r={0.45}
            style={{ '--reveal-delay': `${ghost.revealDelay}s` }}
            className={`${styles.ghost} ${isDimmed(ghost.category) ? styles.dimmed : ''}`}
          />
        ))}

        {stars.map((star, i) => {
          const { work, x, y, size, accent, twinkleDur, twinkleDelay, revealDelay, kind } = star
          return (
            <g key={work.id} ref={(el) => (starRefs.current[i] = el)}>
              <g
                className={`${styles.starGroup} ${kind === 'outlier' ? styles.outlier : ''} ${
                  isDimmed(work.category) ? styles.dimmed : ''
                } ${burstingId === work.id ? styles.bursting : ''}`}
                transform={`translate(${x} ${y})`}
                style={{
                  '--cat-color': colorForCategory(work.category),
                  '--reveal-delay': `${revealDelay}s`,
                }}
                onClick={() => handleStarClick(star)}
                onMouseEnter={() => showStar(star)}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => handleStarFocus(star)}
                onBlur={() => setHovered(null)}
                tabIndex={0}
                role="button"
                aria-label={
                  work.category === 'writing' && work.link
                    ? `Read ${work.title} (opens in a new tab)`
                    : `View ${work.title}`
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    handleSelect(star, true)
                  }
                }}
              >
                <circle r={7} className={styles.hitArea} />
                <circle r={3.2} className={styles.glow} />
                <circle
                  r={size}
                  className={`${styles.star} ${accent ? styles.starAccent : ''}`}
                  style={{
                    '--twinkle-dur': `${twinkleDur}s`,
                    '--twinkle-delay': `${twinkleDelay}s`,
                  }}
                />
                <path
                  d="M2.6,0 L0.65,0.65 L0,2.6 L-0.65,0.65 L-2.6,0 L-0.65,-0.65 L0,-2.6 L0.65,-0.65 Z"
                  className={styles.starShape}
                />
              </g>
            </g>
          )
        })}
      </svg>

      {/* Fades the frame's edges once the sky fills the viewport, so the
          screen reads as a window rather than a bordered chart. */}
      <div className={styles.vignette} ref={vignetteRef} aria-hidden="true" />

      {/* Edge markers: one per constellation, shown only while it's
          off-screen, sitting on the frame edge in its direction. */}
      {labels.map((label, i) => (
        <button
          key={label.category}
          type="button"
          ref={(el) => (markerRefs.current[i] = el)}
          className={`${styles.marker} ${styles.markerHidden} ${
            isDimmed(label.category) ? styles.markerDimmed : ''
          }`}
          style={{ '--cat-color': colorForCategory(label.category) }}
          onClick={() => camera.flyTo(anchors[label.category])}
          aria-label={`Fly to ${label.text}`}
        >
          <svg
            viewBox="0 0 10 10"
            className={styles.chevron}
            ref={(el) => (chevronRefs.current[i] = el)}
            aria-hidden="true"
          >
            <path d="M3 1.5 L7.5 5 L3 8.5" />
          </svg>
          <span>{label.text}</span>
        </button>
      ))}

      {/* Touch only: swipes here always move the sky, so leaving it for
          the top of the page needs a control of its own. */}
      <button
        type="button"
        className={`${styles.toTop} ${hovered && !canHover ? styles.zoomHidden : ''}`}
        onClick={() => window.scrollTo({ top: 0 })}
        aria-label="Back to top of page"
      >
        <span aria-hidden="true">↑</span> Top
      </button>

      <div
        className={`${styles.zoom} ${hovered && !canHover ? styles.zoomHidden : ''}`}
        role="group"
        aria-label="Zoom"
      >
        <button
          type="button"
          ref={zoomOutRef}
          className={styles.zoomButton}
          onClick={() => camera.zoomBy(1 / ZOOM_STEP)}
          aria-label="Zoom out"
          title="Zoom out (−)"
        >
          −
        </button>
        <button
          type="button"
          ref={zoomInRef}
          className={styles.zoomButton}
          onClick={() => camera.zoomBy(ZOOM_STEP)}
          aria-label="Zoom in"
          title="Zoom in (+)"
        >
          +
        </button>
      </div>

      {/* Steps aside while a star's entry is open. */}
      <div
        className={`${styles.hint} ${
          skyInView && !hintHidden && !hovered && !diveOrigin ? styles.hintVisible : ''
        }`}
        aria-hidden="true"
      >
        <span className={styles.hintTrack}>
          <svg viewBox="0 0 24 24" className={styles.hintHand}>
            <path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11V4a1.5 1.5 0 0 1 3 0v7V5.5a1.5 1.5 0 0 1 3 0V12V8.5a1.5 1.5 0 0 1 3 0V15a6.5 6.5 0 0 1-6.5 6.5h-1.2a6.5 6.5 0 0 1-5-2.4L3.6 14.600a1.6 1.6 0 0 1 2.400-2.100L8 14.500" />
          </svg>
        </span>
        Drag across the sky to explore
      </div>

      {canHover && logStar && (
        <CatalogEntry
          ref={logRef}
          star={logStar}
          entry={catalog.get(logStar.work.id)}
          visible={Boolean(hovered) && !diveOrigin && !burstingId}
        />
      )}

      <div className={`${styles.strip} ${hovered && !canHover ? styles.stripVisible : ''}`}>
        <span className={styles.stripCategory}>✦ {hovered?.work.category ?? ''}</span>
        <span className={styles.stripTitle}>{hovered?.work.title ?? ''}</span>
        {hovered?.work.desc && <span className={styles.stripDesc}>{hovered.work.desc}</span>}
        {hovered && (
          <button
            type="button"
            className={styles.stripView}
            onClick={() => handleSelect(hovered, true)}
          >
            {actionLabel(hovered.work)}
          </button>
        )}
      </div>
    </div>
  )
}

// ── Catalogue entry ──
// The hover preview: a page from an observer's star catalogue for the
// work under the cursor. Purely visual (the star's own aria-label already
// names the work) and never in the pointer's way. Positioned from the
// parent's camera frame via the forwarded ref.
const CatalogEntry = forwardRef(function CatalogEntry({ star, entry, visible }, ref) {
  const { work } = star
  if (!entry) return null
  const { ra, dec } = entry
  return (
    <aside
      ref={ref}
      className={`${styles.log} ${visible ? styles.logVisible : ''}`}
      style={{ '--cat-color': colorForCategory(work.category) }}
      aria-hidden="true"
    >
      <div className={styles.logCard}>
        <header className={styles.logHead}>
          <span>Catalogue entry</span>
          <span className={styles.logDesignation}>{entry.designation}</span>
        </header>

        {work.image && (
          <figure className={styles.logPlate}>
            <img src={work.image} alt="" loading="eager" decoding="async" />
            <span className={styles.logReticle} />
            <figcaption>Plate {String(work.id).padStart(3, '0')}</figcaption>
          </figure>
        )}

        <p className={styles.logTitle}>{work.title}</p>

        <dl className={styles.logRows}>
          <div>
            <dt>Object class</dt>
            <dd>{entry.className}</dd>
          </div>
          <div>
            <dt>Constellation</dt>
            <dd>{entry.constellation}</dd>
          </div>
          {entry.epoch && (
            <div>
              <dt>Epoch</dt>
              <dd>{entry.epoch}</dd>
            </div>
          )}
          <div>
            <dt>R.A. / Dec</dt>
            <dd>
              {ra.h}<span className={styles.logUnit}>h</span> {ra.m}
              <span className={styles.logUnit}>m</span> <span className={styles.logSep}>·</span>{' '}
              {dec.sign}{dec.d}<span className={styles.logUnit}>°</span> {dec.m}
              <span className={styles.logUnit}>′</span>
            </dd>
          </div>
          <div>
            <dt>App. mag</dt>
            <dd>{entry.magnitude}</dd>
          </div>
          {entry.extras.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
          {work.desc && (
            <div>
              <dt>Notes</dt>
              <dd className={styles.logNotes}>{work.desc}</dd>
            </div>
          )}
          {work.tags?.length > 0 && (
            <div>
              <dt>Spectra</dt>
              <dd className={styles.logMuted}>{work.tags.join(' · ')}</dd>
            </div>
          )}
        </dl>

        <footer className={styles.logFoot}>{clickHint(work)}</footer>
      </div>
    </aside>
  )
})
