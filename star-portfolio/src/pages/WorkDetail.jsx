import { useEffect, useState } from 'react'
import { useParams, Link, useLocation, useNavigate } from 'react-router-dom'
import { WORKS } from '../data/works'
import CodeLinkCard from '../components/CodeLinkCard'
import FinderChart from '../components/FinderChart'
import { getVideoEmbedUrl, getSourceHost } from '../utils/embeds'
import { usePageMeta } from '../hooks/usePageMeta'
import { constellationName, constellationNeighbors, findStar, goToSky, savedSkyZoom } from '../utils/sky'
import styles from './WorkDetail.module.css'

// Project notes shown on code pieces (see the works.js header). Each is
// optional; only the ones a work fills in are rendered, in this order.
const PROJECT_NOTE_FIELDS = [
  ['problem', 'The problem'],
  ['built', 'What I built'],
  ['role', 'My role'],
  ['learned', 'What I learned'],
]

export default function WorkDetail() {
  const { id } = useParams()
  const workIndex = WORKS.findIndex((w) => w.id === Number(id))
  const work = workIndex !== -1 ? WORKS[workIndex] : undefined
  const [openTrack, setOpenTrack] = useState(null)
  const [artAspect, setArtAspect] = useState(null)
  const navigate = useNavigate()
  // Arrived via Previous / Next: a quiet fade instead of the warp-in.
  const calm = Boolean(useLocation().state?.calm)
  // Previous / Next walk the work's own constellation, star to star.
  const { prev, next } = work ? constellationNeighbors(WORKS, work) : {}
  const { star, entry } = work ? findStar(WORKS, work) : {}

  usePageMeta({
    title: work ? work.title : 'Piece not found',
    description: work?.desc,
    image: work?.image,
  })

  useEffect(() => {
    setArtAspect(null)
  }, [work?.id])

  if (!work) {
    return (
      <div className={styles.notFound}>
        <p>Piece not found.</p>
        <Link className={styles.back} to="/">
          ← Back to work
        </Link>
      </div>
    )
  }

  const embedUrl = getVideoEmbedUrl(work.link)
  const isArt = work.category === 'art'
  const isMusic = work.category === 'music'
  const hasMonths = Array.isArray(work.months)

  const hasVisual = Boolean(embedUrl || work.image || work.category === 'code')
  const sourceHost = getSourceHost(work.link)

  // Pieces with no visual component (essays, mostly) skip the frame
  // entirely and lead with their tagline as an epigraph instead.
  const epigraphContent = work.desc && (
    <figure className={styles.epigraph}>
      <span className={styles.epigraphMark} aria-hidden="true">“</span>
      <blockquote className={styles.epigraphText}>{work.desc}</blockquote>
      {sourceHost && (
        <figcaption className={styles.epigraphSource}>
          <span aria-hidden="true">✦</span> {sourceHost}
        </figcaption>
      )}
    </figure>
  )

  const thumbContent = !hasVisual ? epigraphContent : (
    <div className={styles.thumbFrame}>
      {embedUrl ? (
        <div className={styles.videoFrame}>
          <iframe
            src={embedUrl}
            title={work.title}
            className={styles.videoIframe}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            loading="lazy"
          />
        </div>
      ) : work.category === 'code' ? (
        <CodeLinkCard work={work} />
      ) : (
        <div
          className={styles.thumb}
          style={{
            '--accent': work.bg,
            ...(isArt && artAspect ? { aspectRatio: artAspect, height: 'auto' } : {}),
            ...(isMusic ? { aspectRatio: '1 / 1', height: 'auto' } : {}),
          }}
        >
          <span className={`${styles.thumbDot} ${styles.thumbDot1}`} aria-hidden="true" />
          <span className={`${styles.thumbDot} ${styles.thumbDot2}`} aria-hidden="true" />
          <span className={`${styles.thumbDot} ${styles.thumbDot3}`} aria-hidden="true" />
          <span className={`${styles.thumbDot} ${styles.thumbDot4}`} aria-hidden="true" />
          <img
            src={work.image}
            alt={work.title}
            className={styles.image}
            onLoad={isArt ? (e) => setArtAspect(e.target.naturalWidth / e.target.naturalHeight) : undefined}
          />
        </div>
      )}
    </div>
  )

  const bodyContent = work.body && (
    <div className={styles.body}>
      {work.body.split('\n\n').map((para, i) => (
        <p key={i}>{para}</p>
      ))}
    </div>
  )

  // Code pieces get a structured case study when the data provides one:
  // the problem, what was built, the role, the stack, the lesson. Notes
  // still marked "TODO" in works.js are drafts and stay hidden.
  const noteText = (key) => {
    const value = work[key]
    return typeof value === 'string' && value.trim() && !/^\s*TODO/i.test(value) ? value : null
  }
  const hasNotes =
    work.category === 'code' &&
    (PROJECT_NOTE_FIELDS.some(([key]) => noteText(key)) || work.stack?.length)
  const notesContent = hasNotes && (
    <dl className={styles.notes}>
      {PROJECT_NOTE_FIELDS.map(
        ([key, label]) =>
          noteText(key) && (
            <div key={key} className={styles.note}>
              <dt className={styles.noteLabel}>{label}</dt>
              <dd className={styles.noteBody}>{work[key]}</dd>
            </div>
          )
      )}
      {work.stack?.length > 0 && (
        <div className={styles.note}>
          <dt className={styles.noteLabel}>Stack</dt>
          <dd className={styles.noteBody}>
            <ul className={styles.stack}>
              {work.stack.map((item) => (
                <li key={item} className={styles.stackItem}>{item}</li>
              ))}
            </ul>
          </dd>
        </div>
      )}
    </dl>
  )

  const linkContent = work.link && (
    <a
      href={work.link}
      target="_blank"
      rel="noreferrer"
      className={styles.externalLink}
    >
      {work.linkLabel || 'View project'} ↗
    </a>
  )

  const tracklistContent = work.tracks && (
    <div className={styles.tracklist}>
      <p className={styles.tracklistHeading}>Tracklist</p>
      {work.tracks.map((track, i) => {
        const isOpen = openTrack === i
        return (
          <div key={i} className={`${styles.track} ${isOpen ? styles.trackOpen : ''}`}>
            <button
              className={styles.trackHeader}
              onClick={() => setOpenTrack(isOpen ? null : i)}
              aria-expanded={isOpen}
            >
              <span className={styles.trackTitle}>
                <span className={styles.trackNumber}>{String(i + 1).padStart(2, '0')}</span>
                {track.title}
              </span>
              <span className={styles.trackToggle}>{isOpen ? '−' : '+'}</span>
            </button>
            <div className={styles.trackBody}>
              <div className={styles.trackBodyInner}>
                {track.desc && <p className={styles.trackDesc}>{track.desc}</p>}
                {track.link && (
                  <a
                    href={track.link}
                    target="_blank"
                    rel="noreferrer"
                    className={styles.trackLink}
                  >
                    {track.linkLabel || 'Listen'} ↗
                  </a>
                )}
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )

  const isCode = work.category === 'code'
  const hasDetails = Boolean(bodyContent || notesContent || (!isCode && linkContent) || tracklistContent)
  const isSplit = !hasMonths && (isMusic ? hasVisual : hasVisual && hasDetails)

  // "Back" returns to wherever the visitor browses from: the sky, with
  // the camera on this work's star (at the zoom they left it), or the
  // log list, scrolled to this entry. Either way, not the top of home.
  const fromLog = (() => {
    try {
      return sessionStorage.getItem('homeView') === 'log'
    } catch {
      return false
    }
  })()
  const backLabel = fromLog || !star ? 'Back to the log' : 'Back to the sky'

  function handleBack(e) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    // Going back is returning, not travelling: no warp burst.
    if (fromLog || !star) {
      navigate('/', { state: { toWork: work.id, calm: true } })
      return
    }
    goToSky(navigate, { x: star.x, y: star.y, zoom: savedSkyZoom() ?? 1, calm: true })
  }

  return (
    <div
      // Remount per work so the arrival animation replays on Previous / Next.
      key={work.id}
      className={`${styles.page} ${isSplit ? styles.pageWide : ''} ${calm ? styles.pageCalm : ''}`}
    >
      <span className={`${styles.deco} ${styles.deco1}`} aria-hidden="true">✦</span>
      <span className={`${styles.deco} ${styles.deco2}`} aria-hidden="true">✦</span>

      <Link className={styles.back} to="/" onClick={handleBack}>
        ← {backLabel}
      </Link>

      {/* Header: the entry's text on the left, its finder chart beside it. */}
      <header className={styles.header}>
        <p className={`${styles.category} ${styles.headerCategory}`}>
          <span className={styles.categorySpark} aria-hidden="true">✦</span>
          {work.category}
        </p>
        <h1 className={`${styles.title} ${styles.headerTitle}`}>{work.title}</h1>

        <div className={`${styles.logMeta} ${styles.headerMeta}`}>
          <p className={styles.logMetaRow}>
            <span className={styles.logMetaLabel}>Cat. No.</span>
            {String(work.id).padStart(3, '0')}
          </p>
          <p className={styles.logMetaRow}>
            <span className={styles.logMetaLabel}>Logged</span>
            {work.year}
          </p>
          {entry && (
            <p className={styles.logMetaRow}>
              <span className={styles.logMetaLabel}>R.A./Dec</span>
              {entry.ra.h}<span className={styles.unit}>h</span> {entry.ra.m}
              <span className={styles.unit}>m</span> <span className={styles.sep}>·</span>{' '}
              {entry.dec.sign}{entry.dec.d}<span className={styles.unit}>°</span> {entry.dec.m}
              <span className={styles.unit}>′</span>
            </p>
          )}
          {work.tags && (
            <p className={styles.logMetaRow}>
              <span className={styles.logMetaLabel}>Medium</span>
              {work.tags.join(' · ')}
            </p>
          )}
        </div>
        <FinderChart works={WORKS} work={work} className={styles.finder} />
      </header>

      <div className={styles.divider}>
        <span className={styles.dividerLine} />
      </div>

      {/* Thumbnail / image / embed, with body + tracklist alongside for music */}
      {hasMonths ? (
        <>
          {bodyContent}
          <p className={styles.yearHint}>
            <span aria-hidden="true">✦</span> Choose a month to see its piece up close
          </p>
          <div className={styles.yearGrid}>
            {work.months.map((m, i) => (
              <div key={m.month} className={styles.monthCard} style={{ '--accent': work.bg, '--i': i }}>
                {m.image ? (
                  <Link
                    className={styles.monthFrame}
                    to={`/work/${work.id}/${m.month.toLowerCase()}`}
                    aria-label={`View ${m.month} ${work.year}`}
                  >
                    <img
                      src={m.image}
                      alt={`${work.title} — ${m.month}`}
                      className={styles.monthImage}
                      loading="lazy"
                      decoding="async"
                    />
                    <span className={styles.monthOpen} aria-hidden="true">
                      <svg viewBox="0 0 16 16">
                        <path d="M9.5 2.5h4v4M13.500 2.500 9 7M6.500 13.500h-4v-4M2.500 13.500 7 9" />
                      </svg>
                    </span>
                  </Link>
                ) : (
                  <div className={`${styles.monthFrame} ${styles.monthFrameEmpty}`}>
                    <p className={styles.monthEmpty}>No piece this month</p>
                  </div>
                )}
                <p className={styles.monthLabel}>{m.month}</p>
              </div>
            ))}
          </div>
        </>
      ) : isMusic && hasVisual ? (
        <div className={styles.musicLayout}>
          {thumbContent}
          <div className={styles.musicDetails}>
            {bodyContent}
            {linkContent}
            {tracklistContent}
          </div>
        </div>
      ) : hasVisual && hasDetails ? (
        // Wide screens: the visual on the left, the write-up beside it,
        // instead of stacking everything into one long column.
        <div className={`${styles.splitLayout} ${isCode ? styles.splitCode : ''}`}>
          {thumbContent}
          <div className={styles.splitDetails}>
            {bodyContent}
            {notesContent}
            {/* The code card already carries the project link. */}
            {!isCode && linkContent}
            {tracklistContent}
          </div>
        </div>
      ) : (
        <>
          {thumbContent}
          {bodyContent}
          {notesContent}
          {!isCode && linkContent}
          {tracklistContent}
        </>
      )}

      {/* Previous / next star along the constellation; past its ends,
          into the neighbouring one. */}
      <nav className={styles.workNav} aria-label={`More in ${constellationName(work.category)}`}>
        {prev ? (
          <Link className={styles.navBtn} to={`/work/${prev.work.id}`} state={{ calm: true }}>
            <span className={styles.navArrow} aria-hidden="true">←</span>
            <span className={styles.navText}>
              <span className={styles.navLabel}>
                {prev.crossing
                  ? `Previous constellation · ${constellationName(prev.work.category)}`
                  : `Previous in ${constellationName(work.category)}`}
              </span>
              <span className={styles.navTitle}>{prev.work.title}</span>
            </span>
          </Link>
        ) : <span />}
        {next ? (
          <Link className={`${styles.navBtn} ${styles.navNext}`} to={`/work/${next.work.id}`} state={{ calm: true }}>
            <span className={styles.navText}>
              <span className={styles.navLabel}>
                {next.crossing
                  ? `Next constellation · ${constellationName(next.work.category)}`
                  : `Next in ${constellationName(work.category)}`}
              </span>
              <span className={styles.navTitle}>{next.work.title}</span>
            </span>
            <span className={styles.navArrow} aria-hidden="true">→</span>
          </Link>
        ) : <span />}
      </nav>
    </div>
  )
}