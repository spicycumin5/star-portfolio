import { useEffect, useRef, useState } from 'react'
import { parseGithubUrl, getSourceHost } from '../utils/embeds'
import styles from './CodeLinkCard.module.css'

// A work's gallery: its `shots` when given, else just its cover `image`.
function getShots(work) {
  if (Array.isArray(work.shots) && work.shots.length) return work.shots
  return work.image ? [{ src: work.image }] : []
}

export default function CodeLinkCard({ work }) {
  const gh = parseGithubUrl(work.link)
  const [repo, setRepo] = useState(null)
  const [active, setActive] = useState(0)
  const lightboxRef = useRef(null)

  const shots = getShots(work)
  const shot = shots[active] || shots[0]
  const many = shots.length > 1

  useEffect(() => {
    setActive(0)
  }, [work.id])

  useEffect(() => {
    setRepo(null)
    if (!gh) return
    let cancelled = false

    fetch(`https://api.github.com/repos/${gh.owner}/${gh.repo}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) setRepo(data)
      })
      .catch(() => {})

    return () => {
      cancelled = true
    }
  }, [gh?.owner, gh?.repo])

  const step = (delta) => setActive((i) => (i + delta + shots.length) % shots.length)

  function handleKey(e) {
    if (!many) return
    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      step(-1)
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      step(1)
    }
  }

  const hasLink = work.link && work.link !== '#'
  const title = repo?.name || work.title
  const description = repo?.description || work.desc
  const linkLabel = work.linkLabel || (gh ? 'View on GitHub' : 'Visit site')
  const alt = (s) => `${work.title}: ${s.caption || 'screenshot'}`

  return (
    <div className={styles.card} style={{ '--accent': work.bg }}>
      {shot && (
        <div className={styles.gallery} onKeyDown={handleKey}>
          <div className={styles.window}>
            <span className={styles.windowBar} aria-hidden="true">
              <span className={styles.windowDots}>
                <span /><span /><span />
              </span>
              <span className={styles.windowUrl}>{getSourceHost(work.link)}</span>
              {many && (
                <span className={styles.windowCount}>
                  {active + 1} / {shots.length}
                </span>
              )}
            </span>

            <button
              type="button"
              className={`${styles.stage} ${shot.kind === 'mobile' ? styles.stageMobile : ''}`}
              onClick={() => lightboxRef.current?.showModal()}
              aria-label={`Enlarge ${alt(shot)}`}
            >
              <img
                key={shot.src}
                src={shot.src}
                alt={alt(shot)}
                className={styles.screenshot}
                decoding="async"
              />
            </button>

            {many && (
              <>
                <button
                  type="button"
                  className={`${styles.arrow} ${styles.arrowPrev}`}
                  onClick={() => step(-1)}
                  aria-label="Previous screenshot"
                >
                  ‹
                </button>
                <button
                  type="button"
                  className={`${styles.arrow} ${styles.arrowNext}`}
                  onClick={() => step(1)}
                  aria-label="Next screenshot"
                >
                  ›
                </button>
              </>
            )}
          </div>

          {shot.caption && (
            <p className={styles.caption} aria-live="polite">
              <span aria-hidden="true">✦</span> {shot.caption}
            </p>
          )}

          {many && (
            <div className={styles.thumbs} role="group" aria-label="Screenshots">
              {shots.map((s, i) => (
                <button
                  key={s.src}
                  type="button"
                  className={`${styles.thumb} ${s.kind === 'mobile' ? styles.thumbMobile : ''}`}
                  onClick={() => setActive(i)}
                  aria-pressed={i === active}
                  aria-label={s.caption || `Screenshot ${i + 1}`}
                >
                  <img src={s.src} alt="" loading="lazy" decoding="async" />
                </button>
              ))}
            </div>
          )}

          <dialog
            ref={lightboxRef}
            className={styles.lightbox}
            onClick={(e) => {
              if (e.target === e.currentTarget) e.currentTarget.close()
            }}
          >
            <img src={shot.src} alt={alt(shot)} className={styles.lightboxImage} />
            <div className={styles.lightboxBar}>
              {many && (
                <button type="button" onClick={() => step(-1)} aria-label="Previous screenshot">
                  ‹
                </button>
              )}
              <span>{shot.caption || work.title}</span>
              {many && (
                <button type="button" onClick={() => step(1)} aria-label="Next screenshot">
                  ›
                </button>
              )}
              <button
                type="button"
                className={styles.lightboxClose}
                onClick={() => lightboxRef.current?.close()}
                aria-label="Close"
              >
                ✕
              </button>
            </div>
          </dialog>
        </div>
      )}

      <div className={styles.header}>
        <span className={styles.icon} aria-hidden="true">{work.emoji || '⟨/⟩'}</span>
        <div>
          <p className={styles.title}>{title}</p>
          {gh && <p className={styles.repoPath}>{gh.owner}/{gh.repo}</p>}
        </div>
      </div>

      {description && <p className={styles.description}>{description}</p>}

      {repo && (
        <div className={styles.stats}>
          {repo.language && <span className={styles.stat}>{repo.language}</span>}
          {typeof repo.stargazers_count === 'number' && (
            <span className={styles.stat}>
              <span aria-hidden="true">✦</span> {repo.stargazers_count}
            </span>
          )}
        </div>
      )}

      {hasLink && (
        <a href={work.link} target="_blank" rel="noreferrer" className={styles.link}>
          {linkLabel} ↗
        </a>
      )}
    </div>
  )
}
