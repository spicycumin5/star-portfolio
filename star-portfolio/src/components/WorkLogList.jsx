import { useState } from 'react'
import { Link } from 'react-router-dom'
import ConstellationGlyph from './ConstellationGlyph'
import { byYearThenId } from './skyLayout'
import { WORKS } from '../data/works'
import { constellationName, skyChart } from '../utils/sky'
import styles from './WorkLogList.module.css'

const CATEGORY_LABELS = {
  music: 'Music',
  art: 'Art',
  video: 'Video',
  writing: 'Writing',
  code: 'Code',
}

// Same walk order as the hero's discipline filter, minus 'all' — keeps
// the log reading in a consistent sequence no matter which filter is active.
const CATEGORY_ORDER = ['code', 'music', 'art', 'video', 'writing']

const pad = (n) => String(n).padStart(2, '0')

/**
 * The log, set like a star catalogue: each work's row carries the same
 * designation, magnitude and coordinates its star has in the sky, and
 * each discipline sits beside a small drawing of its constellation.
 * Hovering a row puts a reticle on its star, and the other way round.
 */
export default function WorkLogList({ works }) {
  // Catalogued against the whole sky, not the filtered list, so a
  // designation never changes with the filter.
  const { catalog } = skyChart(WORKS)
  const [hoveredId, setHoveredId] = useState(null)

  const groups = CATEGORY_ORDER.map((category) => ({
    category,
    // Catalogue order: the same order the stars fill the figure (α first).
    items: works.filter((w) => w.category === category).sort(byYearThenId),
  })).filter((g) => g.items.length > 0)

  return (
    <div className={styles.log}>
      {groups.map((group) => {
        const name = constellationName(group.category)
        const activeId = group.items.some((w) => w.id === hoveredId) ? hoveredId : null
        return (
          <section
            key={group.category}
            className={styles.section}
            style={{ '--accent': `var(--cat-${group.category})` }}
          >
            <h2 className={styles.sectionTitle}>
              <span>
                {CATEGORY_LABELS[group.category] ?? group.category}
                <span className={styles.sectionName}> · {name}</span>
              </span>
              <span className={styles.sectionCount}>{pad(group.items.length)} logged</span>
            </h2>

            <aside className={styles.glyphCol}>
              <ConstellationGlyph
                works={WORKS}
                category={group.category}
                name={name}
                activeId={activeId}
                onHover={setHoveredId}
              />
            </aside>

            <div className={styles.table}>
              <div className={`${styles.row} ${styles.colHead}`} aria-hidden="true">
                <span>Desig.</span>
                <span>Object</span>
                <span className={styles.colMag}>Mag</span>
                <span className={styles.colCoord}>R.A. / Dec</span>
                <span className={styles.colEpoch}>Epoch</span>
              </div>

              {group.items.map((work) => {
                const entry = catalog.get(work.id)
                // Real links (not click handlers) so entries can be
                // Cmd/Ctrl-clicked, middle-clicked, or copied.
                const external = work.category === 'writing' && work.link
                const rowProps = {
                  'data-work-id': work.id,
                  className: `${styles.row} ${styles.entry} ${
                    hoveredId === work.id ? styles.entryActive : ''
                  }`,
                  onMouseEnter: () => setHoveredId(work.id),
                  onMouseLeave: () => setHoveredId(null),
                  onFocus: () => setHoveredId(work.id),
                  onBlur: () => setHoveredId(null),
                }
                const content = (
                  <>
                    <span className={styles.designation}>{entry?.designation ?? '—'}</span>
                    <span className={styles.entryMain}>
                      <span className={styles.entryTitle}>
                        {work.title}
                        {external && (
                          <span className={styles.entryExternal} aria-hidden="true"> ↗</span>
                        )}
                      </span>
                      {work.desc && <span className={styles.entryDesc}>{work.desc}</span>}
                      {entry?.extras.length > 0 && (
                        <span className={styles.extras}>
                          {entry.extras.map(([label, value]) => (
                            <span key={label} className={styles.chip}>
                              {label} {value}
                            </span>
                          ))}
                        </span>
                      )}
                    </span>
                    <span className={`${styles.mag} ${styles.colMag}`}>{entry?.magnitude}</span>
                    <span className={`${styles.coord} ${styles.colCoord}`}>
                      {entry && (
                        <>
                          {entry.ra.h}<span className={styles.unit}>h</span> {entry.ra.m}
                          <span className={styles.unit}>m</span>{' '}
                          {entry.dec.sign}{entry.dec.d}<span className={styles.unit}>°</span> {entry.dec.m}
                          <span className={styles.unit}>′</span>
                        </>
                      )}
                    </span>
                    <span className={`${styles.entryYear} ${styles.colEpoch}`}>{work.year}</span>
                  </>
                )
                return external ? (
                  <a
                    key={work.id}
                    href={work.link}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Read ${work.title} (opens in a new tab)`}
                    {...rowProps}
                  >
                    {content}
                  </a>
                ) : (
                  <Link key={work.id} to={`/work/${work.id}`} {...rowProps}>
                    {content}
                  </Link>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}
