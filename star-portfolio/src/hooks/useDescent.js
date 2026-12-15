import { useLayoutEffect } from 'react'
import { DESCENT_EVENT } from './useStarfield'

/**
 * Scroll-driven descent from the hero into the sky. Writes how far the
 * visitor has scrolled through the hero (0 → 1) to `--descent` on the
 * hero and on every [data-descent-part] of the page. It's registered as
 * non-inheriting (see index.css), so only those elements are restyled as
 * it changes, not everything inside them. The page is marked with:
 *   data-descent    the effect is running (so CSS that reads --descent
 *                   only applies then: without it, e.g. under reduced
 *                   motion, everything sits at its resting state)
 *   data-near       the descent is nearly done (HUD controls go live)
 *   data-descended  the descent is complete (transforms drop to none,
 *                   so the sky's pointer math is exact)
 * The background starfield is told too, and leans in a little.
 * `view` is whatever swaps those parts out, so new ones are picked up.
 */
export function useDescent(pageRef, heroRef, view) {
  useLayoutEffect(() => {
    const page = pageRef.current
    const hero = heroRef.current
    if (!page || !hero) return undefined
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined

    const parts = [hero, ...page.querySelectorAll('[data-descent-part]')]
    let raf = 0
    let last = -1
    const update = () => {
      raf = 0
      const height = hero.offsetHeight || 1
      const p = Math.min(Math.max(window.scrollY / height, 0), 1)
      if (Math.abs(p - last) < 0.001) return
      last = p
      parts.forEach((el) => el.style.setProperty('--descent', p.toFixed(4)))
      page.toggleAttribute('data-near', p > 0.85)
      page.toggleAttribute('data-descended', p > 0.999)
      window.dispatchEvent(new CustomEvent(DESCENT_EVENT, { detail: { p } }))
    }
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(update)
    }

    page.setAttribute('data-descent', '')
    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      page.removeAttribute('data-descent')
      page.removeAttribute('data-near')
      page.removeAttribute('data-descended')
      parts.forEach((el) => el.style.removeProperty('--descent'))
      window.dispatchEvent(new CustomEvent(DESCENT_EVENT, { detail: { p: 0 } }))
    }
  }, [pageRef, heroRef, view])
}
