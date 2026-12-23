import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'

// A row put in place deliberately (returning from a page, tabbing to
// it) stays the one being read until the visitor has really
// scrolled on from it.
const PIN_SLACK = 40 // px
const PIN_SETTLE = 300 // ms for the scroll that put it there to finish

// The telescope waits for the visitor to linger before it swings, rather
// than chasing every entry that goes by. Scrolling faster than FAST counts
// as still passing through.
const LINGER = 350 // ms
const FAST = 0.25 // px per ms

// Where the log can be seen: on phones, only below the pinned telescope.
function openTop(log) {
  const scope = log.firstElementChild.getBoundingClientRect()
  const stacked = scope.width >= log.clientWidth
  return { stacked, top: stacked ? scope.bottom : window.innerHeight * 0.12 }
}

/**
 * Which entry of the log is being read. With a cursor it's the row under
 * it; otherwise, the row crossing a reading line: just below the pinned
 * telescope on phones, a third of the way down elsewhere. Expects rows to
 * carry `data-work-id` inside `logRef`. `id` follows along at once;
 * `lingerId` only once the visitor has slowed down on an entry.
 */
export function useReadingEntry(logRef, items) {
  const location = useLocation()
  const [id, setId] = useState(() => location.state?.toWork ?? items[0]?.id ?? null)
  const [lingerId, setLingerId] = useState(id)
  const waitRef = useRef({ timer: 0, id })

  const linger = () => {
    const wait = waitRef.current
    clearTimeout(wait.timer)
    wait.timer = setTimeout(() => {
      wait.timer = 0
      setLingerId(wait.id)
    }, LINGER)
  }

  useEffect(() => {
    waitRef.current.id = id
    linger()
    return () => clearTimeout(waitRef.current.timer)
  }, [id])

  // { y }: where the page was when the row was pinned; null until settled.
  const pinRef = useRef(null)
  const hoveringRef = useRef(false)

  const pin = () => {
    const p = { y: null }
    pinRef.current = p
    setTimeout(() => (p.y = window.scrollY), PIN_SETTLE)
  }

  // Home brings the entry being returned to into view.
  const [returning] = useState(location.state?.toWork != null)
  useLayoutEffect(() => {
    if (returning) pin()
  }, [returning])

  // A filter can change the rows without any scrolling.
  const key = items.map((w) => w.id).join()

  useEffect(() => {
    const log = logRef.current
    if (!log) return undefined
    const canHover = window.matchMedia('(hover: hover)').matches
    let raf = 0

    const read = () => {
      raf = 0
      if (hoveringRef.current) return
      const pinned = pinRef.current
      if (pinned) {
        if (pinned.y === null || Math.abs(window.scrollY - pinned.y) < PIN_SLACK) return
        pinRef.current = null
      }

      const rows = [...log.querySelectorAll('[data-work-id]')]
      if (!rows.length) return
      const vh = window.innerHeight
      const { stacked, top } = openTop(log)
      // Where the eye rests.
      let line = top + (vh - top) * (stacked ? 0.2 : 0.33)
      const box = log.getBoundingClientRect()
      // With a cursor there's no spare room under the log, so near its end
      // the line runs down the screen to meet the last rows.
      if (canHover && box.height > vh) line = Math.max(line, vh - (box.bottom - vh))

      const row =
        rows.find((el) => el.getBoundingClientRect().bottom > line) ?? rows[rows.length - 1]
      setId(Number(row.dataset.workId))
    }
    let lastY = window.scrollY
    let lastT = performance.now()
    const schedule = () => {
      const now = performance.now()
      const speed = Math.abs(window.scrollY - lastY) / Math.max(now - lastT, 1)
      lastY = window.scrollY
      lastT = now
      if (speed > FAST && waitRef.current.timer) linger()
      if (!raf) raf = requestAnimationFrame(read)
    }

    schedule()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [logRef, key])

  return {
    id,
    lingerId,
    rowProps: (workId) => ({
      // Touch fires these too, on a tap; there the reading line decides.
      onPointerEnter: (e) => {
        if (e.pointerType !== 'mouse') return
        hoveringRef.current = true
        setId(workId)
      },
      onPointerLeave: () => {
        hoveringRef.current = false
      },
      onFocus: (e) => {
        if (!e.currentTarget.matches(':focus-visible')) return
        pin()
        setId(workId)
      },
    }),
  }
}
