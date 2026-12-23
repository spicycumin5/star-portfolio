import { useEffect, useRef } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'

/**
 * Which piece is open in the quick look. It lives in the URL
 * (?plate=54-april), so the browser's Back closes it and a piece can be
 * linked to directly. `onChange(plate, closed)` is called as pieces are
 * shown, and once more with the last of them when it closes.
 */
export function useQuickLook(plates, onChange) {
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()

  const index = plates.findIndex((p) => p.id === searchParams.get('plate'))
  const plate = index === -1 ? null : plates[index]
  const openId = plate?.id ?? null

  const searchFor = (id) => {
    const params = new URLSearchParams(searchParams)
    if (id) params.set('plate', id)
    else params.delete('plate')
    return `?${params}`
  }

  const lastRef = useRef(null)
  const closingRef = useRef(false)
  useEffect(() => {
    if (plate) {
      closingRef.current = false
      lastRef.current = plate
      onChange(plate, false)
    } else if (lastRef.current) {
      const last = lastRef.current
      lastRef.current = null
      onChange(last, true)
      // Done holding the scroll position (see linkTo).
      setTimeout(() => (window.history.scrollRestoration = 'auto'), 100)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId])

  return {
    plate,
    index,
    /** Props for a <Link> that opens this plate. */
    linkTo: (p) => ({
      to: { search: searchFor(p.id) },
      state: { quickLook: true },
      onClick: (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
        // Closing goes back in history, where the browser would return the
        // page to where it was on opening, however far the visitor has
        // stepped since.
        window.history.scrollRestoration = 'manual'
      },
    }),
    step: (dir) => {
      const next = plates[(index + dir + plates.length) % plates.length]
      // Replace: Back should close the quick look, not retrace every step.
      navigate({ search: searchFor(next.id) }, { replace: true, state: location.state })
    },
    close: () => {
      // Going back twice would leave the page.
      if (closingRef.current) return
      closingRef.current = true
      if (location.state?.quickLook) navigate(-1)
      else navigate({ search: searchFor(null) }, { replace: true })
    },
  }
}
