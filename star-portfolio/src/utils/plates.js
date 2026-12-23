import { getVideoThumbUrl } from './embeds'

/**
 * A work as the images it can be seen through: one plate, or one per
 * month for the yearly art logs. Each is an entry the quick look can open
 * (`id`, `title`, `desc`, `href`) and the telescope can expose (`image`,
 * `slot`, `zoom`, `top`; `image` is null when there's nothing to show).
 */
export function platesOf(work) {
  const base = { work, category: work.category }

  if (Array.isArray(work.months)) {
    const months = work.months
      .map((m, slot) => ({
        ...base,
        id: `${work.id}-${m.month.toLowerCase()}`,
        month: m,
        slot,
        title: `${m.month} ${work.year}`,
        desc: m.desc,
        image: m.image,
        href: `/work/${work.id}/${m.month.toLowerCase()}`,
      }))
      .filter((p) => p.image)
    if (months.length) return months
  }

  const still = work.image ? null : getVideoThumbUrl(work.link)
  return [
    {
      ...base,
      id: String(work.id),
      month: null,
      title: work.title,
      desc: work.desc,
      image: work.image || still,
      // YouTube's stills are 16:9 with bars baked in above and below.
      zoom: still ? 4 / 3 : 1,
      top: work.category === 'code',
      href: `/work/${work.id}`,
    },
  ]
}
