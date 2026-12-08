// ─────────────────────────────────────────────────────────────
//  sky.js  –  The home sky, from outside the home page.
//
//  Work pages need to know where a work's star sits (the finder chart,
//  its catalogue coordinates) and to send the visitor back to it. This
//  builds the same layout the sky itself uses — desktop or narrow, to
//  match the visitor's screen — and hands back the camera.
// ─────────────────────────────────────────────────────────────

import { buildLayout, byYearThenId } from '../components/skyLayout'
import { buildCatalog } from '../components/starCatalog'
import { CONSTELLATIONS, WORLD } from '../data/constellations'

// Same cutoff the home sky uses to switch to its narrow layout.
export const NARROW_MAX_WIDTH = 700

export const isNarrowSky = () =>
  typeof window !== 'undefined' && window.innerWidth < NARROW_MAX_WIDTH

const cache = new Map()

/** The sky's layout and catalogue for these works, built once per screen class. */
export function skyChart(works) {
  const narrow = isNarrowSky()
  let byNarrow = cache.get(works)
  if (!byNarrow) cache.set(works, (byNarrow = {}))
  if (!byNarrow[narrow]) {
    const layout = buildLayout(works, CONSTELLATIONS, { narrow })
    byNarrow[narrow] = { layout, catalog: buildCatalog(layout.stars, CONSTELLATIONS, WORLD) }
  }
  return byNarrow[narrow]
}

/** The star (layout entry) and catalogue entry for one work, if it's in the sky. */
export function findStar(works, work) {
  const { layout, catalog } = skyChart(works)
  const star = layout.stars.find((s) => s.work === work) ?? null
  return { star, entry: star ? catalog.get(work.id) : null }
}

export function constellationName(category) {
  const name = CONSTELLATIONS[category]?.name
  return name || (category ? category.charAt(0).toUpperCase() + category.slice(1) : '')
}

/**
 * A work's neighbours along its constellation, in the order its stars
 * fill the figure (year, then id). Past either end, the neighbour is
 * the nearest star of the adjacent constellation, so the trail never
 * dead-ends.
 */
export function constellationNeighbors(works, work) {
  const order = [
    ...Object.keys(CONSTELLATIONS),
    ...[...new Set(works.map((w) => w.category))].filter((c) => !CONSTELLATIONS[c]),
  ].filter((c) => works.some((w) => w.category === c))
  const members = (category) => works.filter((w) => w.category === category).sort(byYearThenId)

  const own = members(work.category)
  const i = own.indexOf(work)
  const c = order.indexOf(work.category)
  if (i === -1 || c === -1) return { prev: null, next: null }

  const step = (dir) => {
    const sibling = own[i + dir]
    if (sibling) return { work: sibling, crossing: false }
    if (order.length < 2) return null
    const category = order[(c + dir + order.length) % order.length]
    const list = members(category)
    return { work: dir > 0 ? list[0] : list[list.length - 1], crossing: true }
  }
  return { prev: step(-1), next: step(1) }
}

/**
 * Send the visitor to the home sky with the camera on (x, y). `focus`
 * also opens that work's catalogue panel on arrival. `calm` skips the
 * background's warp burst (for returning, rather than travelling).
 */
export function goToSky(navigate, { x, y, zoom, focusId, filter, calm = false }) {
  try {
    sessionStorage.setItem('skyCamera', JSON.stringify({ x, y, zoom }))
    sessionStorage.setItem('homeView', 'constellation')
    if (focusId != null) sessionStorage.setItem('skyFocus', String(focusId))
  } catch {
    // Without storage the sky just opens where it normally would.
  }
  navigate(filter ? `/?filter=${filter}` : '/', { state: { toSky: true, calm } })
}

/** The zoom the visitor last left the sky at this session, if any. */
export function savedSkyZoom() {
  try {
    const saved = JSON.parse(sessionStorage.getItem('skyCamera') || 'null')
    return Number.isFinite(saved?.zoom) ? saved.zoom : null
  } catch {
    return null
  }
}
