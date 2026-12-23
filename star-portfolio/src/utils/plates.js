import { getVideoThumbUrl } from './embeds'

/**
 * A work as the images it can be seen through: one plate, or one per
 * month for the yearly art logs. `title` and `href` say what it is and where
 * its page is; the rest is for the telescope to expose it (`image` is null
 * when there's nothing to show).
 */
export function platesOf(work) {
  if (Array.isArray(work.months)) {
    const months = work.months
      .map((m, slot) => ({
        month: m,
        slot,
        title: `${m.month} ${work.year}`,
        image: m.image,
        href: `/work/${work.id}/${m.month.toLowerCase()}`,
      }))
      .filter((p) => p.image)
    if (months.length) return months
  }

  const still = work.image ? null : getVideoThumbUrl(work.link)
  return [
    {
      month: null,
      title: work.title,
      image: work.image || still,
      // YouTube's stills are 16:9 with bars baked in above and below.
      zoom: still ? 4 / 3 : 1,
      top: work.category === 'code',
      href: `/work/${work.id}`,
    },
  ]
}
