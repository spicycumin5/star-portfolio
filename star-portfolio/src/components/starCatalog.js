// ─────────────────────────────────────────────────────────────
//  starCatalog.js  –  The catalogue entry behind each star.
//
//  The hover panel in the sky reads like an astronomer's catalogue:
//  a designation, coordinates and a magnitude for every work. None of
//  it is authored — it's all derived from the layout, so a new work
//  gets a plausible entry for free and keeps it as long as its place
//  in the sky doesn't change.
// ─────────────────────────────────────────────────────────────

import { byYearThenId } from './skyLayout'

const GREEK = 'αβγδεζηθικλμνξοπρστυφχψω'

// "Lyra" → "LYR", "The Canvas" → "CAN" — the three-letter abbreviation
// atlases use for constellations.
function abbreviation(name) {
  return name.replace(/^the\s+/i, '').replace(/[^a-z]/gi, '').slice(0, 3).toUpperCase()
}

function capitalize(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s
}

const pad = (n) => String(n).padStart(2, '0')

// The world maps onto a whole sky: x runs once round in right ascension,
// y from the north celestial pole down to the south.
export function coordinates(x, y, world) {
  const raHours = (((x / world.w) * 24) % 24 + 24) % 24
  const raH = Math.floor(raHours)
  const raM = Math.floor((raHours - raH) * 60)
  const dec = 90 - (y / world.h) * 180
  const decAbs = Math.abs(dec)
  const decD = Math.floor(decAbs)
  const decM = Math.floor((decAbs - decD) * 60)
  return {
    ra: { h: pad(raH), m: pad(raM) },
    dec: { sign: dec < 0 ? '−' : '+', d: pad(decD), m: pad(decM) },
  }
}

/**
 * @returns {Map<id, { designation, constellation, className, epoch,
 *   ra, dec, magnitude, extras: Array<[label, value]> }>}
 */
export function buildCatalog(stars, constellations, world) {
  const byCategory = {}
  stars.forEach((star) => {
    ;(byCategory[star.work.category] ||= []).push(star)
  })

  const catalog = new Map()
  Object.entries(byCategory).forEach(([category, members]) => {
    const name = constellations[category]?.name || capitalize(category)
    const abbr = abbreviation(name)
    members
      .slice()
      .sort((a, b) => byYearThenId(a.work, b.work))
      .forEach((star, i) => {
        const { work } = star
        const extras = []
        if (work.tracks?.length) extras.push(['Tracks', String(work.tracks.length)])
        const plates = work.months?.filter((m) => m.image).length
        if (plates) extras.push(['Plates', String(plates)])
        catalog.set(work.id, {
          designation: `${i < GREEK.length ? GREEK[i] : i + 1} ${abbr}`,
          constellation: name,
          className: capitalize(category),
          epoch: work.year,
          ...coordinates(star.x, star.y, world),
          // Bigger stars are brighter, so a lower magnitude.
          magnitude: (6.2 - star.size * 4).toFixed(1),
          extras,
        })
      })
  })
  return catalog
}
