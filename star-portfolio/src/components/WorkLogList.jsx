import { useRef } from 'react'
import { Link } from 'react-router-dom'
import LogTelescope from './LogTelescope'
import QuickLook from './QuickLook'
import { byYearThenId } from './skyLayout'
import { WORKS } from '../data/works'
import { constellationName, skyChart } from '../utils/sky'
import { platesOf } from '../utils/plates'
import { useQuickLook } from '../hooks/useQuickLook'
import { useReadingEntry } from '../hooks/useReadingEntry'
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
 * The log, set like a star catalogue, with a telescope beside it that
 * follows along: whichever entry is being read (hovered or focused, or
 * else scrolled to), the scope swings to its star and shows the piece.
 */
export default function WorkLogList({ works }) {
  // Catalogued against the whole sky, not the filtered list, so a
  // designation never changes with the filter.
  const { catalog } = skyChart(WORKS)
  const logRef = useRef(null)

  const groups = CATEGORY_ORDER.map((category) => ({
    category,
    // Catalogue order: the same order the stars fill the figure (α first).
    items: works.filter((w) => w.category === category).sort(byYearThenId),
  })).filter((g) => g.items.length > 0)

  const items = groups.flatMap((g) => g.items)
  const reading = useReadingEntry(logRef, items)
  const active = items.find((w) => w.id === reading.id) ?? items[0]

  // The quick look runs through the log in order, month by month within
  // the yearly art, and leaves the log at the last piece it showed.
  const plates = items.flatMap(platesOf)
  const quickLook = useQuickLook(plates, (plate, closed) => {
    reading.goTo(plate.work.id, { focus: closed })
  })

  if (!active) return null

  return (
    <div className={styles.log} ref={logRef}>
      <aside className={styles.scopeCol} aria-label="Telescope">
        <LogTelescope
          works={WORKS}
          work={active}
          plates={platesOf(active)}
          still={Boolean(quickLook.plate)}
          linkTo={quickLook.linkTo}
        />
      </aside>

      <div className={styles.sections}>
        {groups.map((group) => {
          const name = constellationName(group.category)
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

              <div className={styles.table}>
                <div className={`${styles.row} ${styles.colHead}`} aria-hidden="true">
                  <span>Desig.</span>
                  <span>Object</span>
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
                      active === work ? styles.entryActive : ''
                    }`,
                    ...reading.rowProps(work.id),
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

      {quickLook.plate && (
        <QuickLook
          plate={quickLook.plate}
          index={quickLook.index}
          count={plates.length}
          neighbors={[1, -1].map((d) => plates[(quickLook.index + d + plates.length) % plates.length])}
          onStep={quickLook.step}
          onClose={quickLook.close}
        />
      )}
    </div>
  )
}
