import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { getSourceHost, getSpotifyEmbedUrl, getVideoEmbedUrl } from '../utils/embeds'
import styles from './QuickLook.module.css'

const SWIPE_MIN = 50 // px sideways before a swipe turns to the next piece

const isDraft = (text) => !text?.trim() || /^\s*TODO/i.test(text)

function Player({ src, title, className }) {
  return (
    <iframe
      src={src}
      title={title}
      className={className}
      allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
      allowFullScreen
    />
  )
}

// The piece itself. Keyed by plate in the parent, so the chosen screenshot
// resets and a playing video stops when the visitor moves on.
function Visual({ plate }) {
  const { work, month } = plate
  const shots = !month && work.shots?.length ? work.shots : null
  const [active, setActive] = useState(0)

  const video = !month && getVideoEmbedUrl(work.link)
  if (video) return <Player src={video} title={plate.title} className={styles.video} />

  if (!plate.image) {
    return (
      <div className={styles.epigraph}>
        <p>{plate.desc || plate.title}</p>
      </div>
    )
  }

  const shot = shots?.[active]
  return (
    <>
      <img
        key={shot?.src ?? plate.image}
        src={shot?.src ?? plate.image}
        alt={shot?.caption ? `${plate.title}: ${shot.caption}` : plate.title}
        className={styles.image}
        draggable={false}
      />
      {shots?.length > 1 && (
        <div className={styles.shots} role="group" aria-label="Screenshots">
          {shots.map((s, i) => (
            <button
              key={s.src}
              type="button"
              className={styles.shot}
              onClick={() => setActive(i)}
              aria-pressed={i === active}
              aria-label={s.caption || `Screenshot ${i + 1}`}
            >
              <img src={s.src} alt="" decoding="async" />
            </button>
          ))}
        </div>
      )}
    </>
  )
}

/**
 * One piece held up over the page: the piece, a short note, and the
 * ways on from it. Arrow keys, the buttons or a sideways swipe move to
 * the next; Escape, the backdrop or the browser's Back put it down.
 */
export default function QuickLook({ plate, index, count, neighbors, onStep, onClose }) {
  const dialogRef = useRef(null)
  const scrollRef = useRef(null)
  const touchRef = useRef(null)
  const { work, month } = plate

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()
    // Hold the page still behind, without it shifting as its scrollbar goes.
    const root = document.documentElement
    const gutter = window.innerWidth - root.clientWidth
    root.style.overflow = 'hidden'
    root.style.paddingRight = `${gutter}px`
    // Nor should a sideways swipe be read as the browser's own Back.
    root.style.overscrollBehaviorX = 'none'
    return () => {
      root.style.overflow = ''
      root.style.paddingRight = ''
      root.style.overscrollBehaviorX = ''
    }
  }, [])

  // Each piece starts from its top, with the ones either side ready.
  useEffect(() => {
    scrollRef.current.scrollTop = 0
    neighbors.forEach((p) => {
      if (p.image) new Image().src = p.image
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plate.id])

  function handleKey(e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      onStep(e.key === 'ArrowRight' ? 1 : -1)
    }
  }

  function handleTouchStart(e) {
    // A second finger means a pinch, and a strip of screenshots scrolls
    // sideways itself; neither turns the page.
    const single = e.touches.length === 1 && !e.target.closest('[role="group"]')
    touchRef.current = single ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null
  }

  function handleTouchEnd(e) {
    const start = touchRef.current
    touchRef.current = null
    // While zoomed in, a swipe is for looking around the piece.
    if (!start || (window.visualViewport?.scale ?? 1) > 1.05) return
    const dx = e.changedTouches[0].clientX - start.x
    const dy = e.changedTouches[0].clientY - start.y
    if (Math.abs(dx) > SWIPE_MIN && Math.abs(dx) > Math.abs(dy) * 1.5) onStep(dx < 0 ? 1 : -1)
  }

  const spotify = getSpotifyEmbedUrl(month ? month.playlist : work.link)
  const note = month ? null : work.category === 'code' ? work.built : work.body
  // A picture-less piece already shows its line where the picture would be.
  const hasVisual = Boolean(plate.image)
  const link = !month && work.link && work.link !== '#' ? work.link : null
  const linkLabel =
    work.category === 'writing' ? `Read on ${getSourceHost(link)}` : work.linkLabel || 'View project'

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      style={{ '--accent': `var(--cat-${plate.category}, var(--gold))` }}
      aria-label="Quick look"
      onKeyDown={handleKey}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      // The browser can still insist on closing it; follow along.
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className={styles.panel}>
        <div className={styles.bar}>
          <button type="button" className={styles.control} onClick={() => onStep(-1)} aria-label="Previous piece">
            ←
          </button>
          <span className={styles.count}>
            {index + 1} / {count}
          </span>
          <button type="button" className={styles.control} onClick={() => onStep(1)} aria-label="Next piece">
            →
          </button>
          <button
            type="button"
            className={`${styles.control} ${styles.close}`}
            onClick={onClose}
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <div className={styles.scroll} ref={scrollRef}>
          <div className={styles.piece} key={plate.id}>
            <div className={styles.visual}>
              <Visual plate={plate} />
            </div>

            <div className={styles.notes}>
              <p className={styles.kind}>
                {plate.category}
                {!month && <span className={styles.year}> {work.year}</span>}
              </p>
              <h2 className={styles.title} aria-live="polite">{plate.title}</h2>
              {hasVisual && plate.desc && <p className={styles.desc}>{plate.desc}</p>}
              {!isDraft(note) && <p className={styles.body}>{note}</p>}
              {spotify && (
                <Player
                  src={spotify}
                  title={month ? `${plate.title} playlist` : `Listen to ${plate.title}`}
                  className={styles.audio}
                />
              )}
              <div className={styles.links}>
                {link && (
                  <a href={link} target="_blank" rel="noreferrer" className={styles.primary}>
                    {linkLabel} ↗
                  </a>
                )}
                <Link to={plate.href} state={{ calm: true }} className={styles.secondary}>
                  Full entry →
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  )
}
