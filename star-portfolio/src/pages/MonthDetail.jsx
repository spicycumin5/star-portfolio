import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { WORKS } from '../data/works'
import { usePageMeta } from '../hooks/usePageMeta'
import styles from './WorkDetail.module.css'

export default function MonthDetail() {
  const { id, month } = useParams()
  const work = WORKS.find((w) => w.id === Number(id) && Array.isArray(w.months))
  const months = work?.months || []
  const index = months.findIndex(
    (m) => m.image && m.month.toLowerCase() === month?.toLowerCase()
  )
  const entry = index >= 0 ? months[index] : null
  const [artAspect, setArtAspect] = useState(null)

  usePageMeta({
    title: work && entry ? `${entry.month} ${work.year}` : 'Piece not found',
    description: entry?.desc || work?.desc,
    image: entry?.image || work?.image,
  })

  useEffect(() => {
    setArtAspect(null)
  }, [work?.id, month])

  if (!work || !entry) {
    // A real month of a real year with nothing in it reads as an empty
    // page of the log, not a missing one.
    const emptyMonth = work && months.find((m) => m.month.toLowerCase() === month?.toLowerCase())
    return (
      <div className={styles.notFound}>
        <p>
          {emptyMonth
            ? `No piece was logged for ${emptyMonth.month} ${work.year}.`
            : 'Piece not found.'}
        </p>
        <Link className={styles.back} to={work ? `/work/${work.id}` : '/'}>
          ← Back to {work ? work.title : 'work'}
        </Link>
      </div>
    )
  }

  const visibleMonths = months.filter((m) => m.image)
  const visibleIndex = visibleMonths.findIndex((m) => m.month === entry.month)
  const prevEntry = visibleMonths[visibleIndex - 1]
  const nextEntry = visibleMonths[visibleIndex + 1]

  return (
    <div className={`${styles.page} ${styles.pageMonth}`}>
      <span className={`${styles.deco} ${styles.deco1}`} aria-hidden="true">✦</span>
      <span className={`${styles.deco} ${styles.deco2}`} aria-hidden="true">✦</span>

      <Link className={styles.back} to={`/work/${work.id}`}>
        ← Back to {work.title}
      </Link>

      <div className={styles.monthLayout}>
        <header className={styles.monthHead}>
          <p className={styles.category}>
            <span className={styles.categorySpark} aria-hidden="true">✦</span>
            {work.category}
          </p>
          <h1 className={styles.title}>{entry.month} {work.year}</h1>

          <div className={styles.logMeta}>
            <p className={styles.logMetaRow}>
              <span className={styles.logMetaLabel}>Cat. No.</span>
              {work.id}.{String(index + 1).padStart(2, '0')}
            </p>
            <p className={styles.logMetaRow}>
              <span className={styles.logMetaLabel}>Logged</span>
              {entry.month} {work.year}
            </p>
          </div>

          <div className={styles.divider}>
            <span className={styles.dividerLine} />
          </div>
        </header>

        <div className={styles.thumbFrame}>
          <div
            className={styles.thumb}
            style={{
              '--accent': work.bg,
              // The pieces are square, so hold that shape until one loads.
              aspectRatio: artAspect ?? 1,
            }}
          >
            <span className={`${styles.thumbDot} ${styles.thumbDot1}`} aria-hidden="true" />
            <span className={`${styles.thumbDot} ${styles.thumbDot2}`} aria-hidden="true" />
            <span className={`${styles.thumbDot} ${styles.thumbDot3}`} aria-hidden="true" />
            <span className={`${styles.thumbDot} ${styles.thumbDot4}`} aria-hidden="true" />
            <img
              src={entry.image}
              alt={`${work.title} — ${entry.month}`}
              className={styles.image}
              onLoad={(e) => setArtAspect(e.target.naturalWidth / e.target.naturalHeight)}
            />
          </div>
        </div>
        <div className={styles.monthNotes}>
          <div className={styles.body}>
            {entry.desc ? (
              entry.desc.split('\n\n').map((para, i) => <p key={i}>{para}</p>)
            ) : (
              <p className={styles.thumbHint}>Add a description for this piece in works.js</p>
            )}
          </div>
          {entry.playlist && (
            <iframe
              className={styles.playlist}
              src={entry.playlist.replace('open.spotify.com/', 'open.spotify.com/embed/')}
              title={`${entry.month} ${work.year} playlist`}
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
              loading="lazy"
            />
          )}
        </div>
      </div>

      <div className={styles.workNav}>
        {prevEntry ? (
          <Link
            className={styles.navBtn}
            to={`/work/${work.id}/${prevEntry.month.toLowerCase()}`}
          >
            <span className={styles.navArrow} aria-hidden="true">←</span>
            <span className={styles.navText}>
              <span className={styles.navLabel}>Previous</span>
              <span className={styles.navTitle}>{prevEntry.month}</span>
            </span>
          </Link>
        ) : <span />}
        {nextEntry ? (
          <Link
            className={`${styles.navBtn} ${styles.navNext}`}
            to={`/work/${work.id}/${nextEntry.month.toLowerCase()}`}
          >
            <span className={styles.navText}>
              <span className={styles.navLabel}>Next</span>
              <span className={styles.navTitle}>{nextEntry.month}</span>
            </span>
            <span className={styles.navArrow} aria-hidden="true">→</span>
          </Link>
        ) : <span />}
      </div>
    </div>
  )
}
