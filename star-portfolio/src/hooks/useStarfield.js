import { useEffect, useRef } from 'react'

// Dispatched by the constellation when a star is clicked: the field
// zooms toward that screen point with warp trails building up, until
// the route change hands off to the usual arrival burst.
export const DIVE_EVENT = 'starfield:dive'

// Dispatched by the constellation sky every time its camera moves: the
// field drifts a little with it (slower than the sky's own layers), so
// the far background reads as the deepest layer of the same space.
// detail: { x, y } — the camera's displacement from home, in CSS px.
export const SKY_CAMERA_EVENT = 'starfield:camera'

// Dispatched by the home page as the visitor scrolls from the hero down
// into the sky: the field leans in around the screen's center, so the
// scroll reads as travelling forward into it rather than sliding past.
// detail: { p } — 0 at the top of the hero, 1 once the sky has arrived.
export const DESCENT_EVENT = 'starfield:descent'

// Dispatched on every frame of the opening (see GrassOpening), as the
// visitor lies back in the grass: the whole sky sweeps down past them.
// detail: { tilt, settle, roll } — tilt is 1 looking across the field and
// 0 looking straight up; settle and roll only concern the grass.
export const TILT_EVENT = 'starfield:tilt'

// How far the view travels over a full tilt, in screen heights.
export const TILT_TRAVEL = 1.4

// How much nearer the field gets over a full descent.
const DESCENT_ZOOM = 0.14

// How much of the sky camera's movement the background copies, scaled
// per star by depth so nearer pinpoints slide a touch more than far ones.
const BG_FOLLOW = 0.12

export function useStarfield(canvasRef, pathname, calm = false) {
  const warpRef = useRef(8)
  // Until this time, the parallax snaps to the scroll position instead of
  // gliding after it — so the instant scroll jump that comes with a calm
  // arrival (e.g. back to the sky) doesn't streak the stars either.
  const calmUntilRef = useRef(0)

  // Warp burst on every route change, unless the link asked for a calm one.
  useEffect(() => {
    warpRef.current = calm ? 0 : 8
    calmUntilRef.current = calm ? performance.now() + 500 : 0
  }, [pathname])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let animId
    let stars = []
    let shootingStars = []
    let nextShootAt = 0
    let targetScroll = window.scrollY
    let currentScroll = targetScroll
    let scrollVelocity = 0
    let diveUntil = 0
    let diveCenter = null
    let zoom = 0
    let targetCam = { x: 0, y: 0 }
    let currentCam = { x: 0, y: 0 }
    let targetDescent = 0
    let currentDescent = 0
    let tilt = 0
    let prevTilt = 0
    // Logical (CSS px) size. The canvas's backing store is scaled by the
    // device pixel ratio so stars stay crisp on high-DPI screens, capped
    // at 2x since finer than that is invisible and costs fill rate.
    let W = 0
    let H = 0

    // On touch devices the browser's URL bar slides in and out as the
    // page scrolls, firing resize with a slightly different height each
    // time. Re-randomizing the field on every one of those made the stars
    // jump around, so on coarse pointers the canvas is sized once to the
    // full screen height (it just runs under the bars) and only rebuilds
    // when the width actually changes, e.g. on rotation.
    const coarse = window.matchMedia('(pointer: coarse)').matches

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const nextW = window.innerWidth
      let nextH = window.innerHeight
      if (coarse) {
        nextH = Math.max(nextH, window.screen?.height || 0, window.screen?.width || 0)
        if (nextW === W && nextH <= H) return
        nextH = Math.max(nextH, H)
      }
      W = nextW
      H = nextH
      canvas.width = Math.round(W * dpr)
      canvas.height = Math.round(H * dpr)
      canvas.style.width = `${W}px`
      canvas.style.height = `${H}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      buildStars()
      if (reduceMotion) drawStatic()
    }

    function drawStatic() {
      ctx.clearRect(0, 0, W, H)
      for (const s of stars) {
        ctx.beginPath()
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2)
        ctx.fillStyle = s.gold ? 'rgba(212,147,106,0.75)' : 'rgba(237,229,208,0.8)'
        ctx.fill()
      }
    }

    function buildStars() {
      // Density-based, but capped: a 4K display doesn't need 2,000 stars
      // each drawing gradient trails every frame.
      const count = Math.min(Math.floor((W * H) / 4000), 900)
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * W,
        y: Math.random() * H,
        r: Math.random() * 1.3 + 0.2,
        speed: Math.random() * 0.004 + 0.001,
        phase: Math.random() * Math.PI * 2,
        gold: Math.random() < 0.08,
        depth: Math.random(),
        // 0–1 fade-in for stars that just respawned after a warp.
        fadeIn: 1,
      }))
    }

    function onScroll() {
      targetScroll = window.scrollY
    }

    function onDive(e) {
      diveCenter = { x: e.detail.x, y: e.detail.y }
      diveUntil = performance.now() + e.detail.duration
    }

    function onTilt(e) {
      const ended = tilt !== 0 && e.detail.tilt === 0
      tilt = e.detail.tilt
      // Lying down is a quiet arrival: no warp burst.
      warpRef.current = 0
      // A shooting star soon after, while they're looking up.
      if (ended) nextShootAt = performance.now() + 1400
    }

    function onCamera(e) {
      targetCam = { x: e.detail.x, y: e.detail.y }
    }

    function onDescent(e) {
      targetDescent = e.detail.p
    }

    function spawnShootingStar(W, H) {
      const angle = (Math.random() * 20 + 25) * (Math.PI / 180)
      const speed = Math.random() * 6 + 8
      const gold = Math.random() < 0.2
      shootingStars.push({
        x: Math.random() * W * 0.6,
        y: Math.random() * H * 0.4,
        ux: Math.cos(angle),
        uy: Math.sin(angle),
        speed,
        len: Math.random() * 80 + 60,
        life: 0,
        fade: Math.random() * 0.01 + 0.012,
        gold,
      })
    }

    function drawShootingStars(W, H, t) {
      if (t >= nextShootAt) {
        spawnShootingStar(W, H)
        nextShootAt = t + Math.random() * 6000 + 4000
      }

      shootingStars = shootingStars.filter((s) => {
        s.x += s.ux * s.speed
        s.y += s.uy * s.speed
        s.life += s.fade
        if (s.life >= 1) return false
        if (s.x < -200 || s.x > W + 200 || s.y < -200 || s.y > H + 200) return false

        const alpha = 1 - s.life
        const tailX = s.x - s.ux * s.len
        const tailY = s.y - s.uy * s.len
        const color = s.gold ? '212,147,106' : '237,229,208'

        const grad = ctx.createLinearGradient(s.x, s.y, tailX, tailY)
        grad.addColorStop(0, `rgba(${color},${alpha})`)
        grad.addColorStop(1, `rgba(${color},0)`)
        ctx.strokeStyle = grad
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.moveTo(s.x, s.y)
        ctx.lineTo(tailX, tailY)
        ctx.stroke()

        ctx.beginPath()
        ctx.arc(s.x, s.y, 1.2, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(${color},${alpha})`
        ctx.fill()

        return true
      })
    }

    function draw(t) {
      ctx.clearRect(0, 0, W, H)

      const prevScroll = currentScroll
      if (t < calmUntilRef.current) {
        targetScroll = window.scrollY
        currentScroll = targetScroll
        scrollVelocity = 0
      } else {
        currentScroll += (targetScroll - currentScroll) * 0.07
        scrollVelocity = currentScroll - prevScroll
      }
      currentCam.x += (targetCam.x - currentCam.x) * 0.07
      currentCam.y += (targetCam.y - currentCam.y) * 0.07
      currentDescent += (targetDescent - currentDescent) * 0.08
      // Turning your head moves every star alike, near or far.
      const tiltShift = tilt * TILT_TRAVEL * H
      const tiltSweep = (prevTilt - tilt) * TILT_TRAVEL * H
      prevTilt = tilt
      // In fast motion a star smears into a soft line, with no bright head.
      const smear = Math.min(Math.abs(tiltSweep) / 24, 1)
      const descentScale = 1 + currentDescent * DESCENT_ZOOM

      const PARALLAX_STRENGTH = 0.12
      const trailBoost = Math.min(Math.abs(scrollVelocity) * 0.5, 6)

      // While diving, warp builds toward the clicked star and the field
      // zooms in around it; otherwise the arrival burst decays as usual.
      const diving = t < diveUntil
      if (diving) {
        warpRef.current = Math.min(warpRef.current * 1.1 + 0.6, 22)
        zoom += (1 - zoom) * 0.08
      } else {
        if (warpRef.current > 0.05) {
          warpRef.current *= 0.95
        } else {
          warpRef.current = 0
        }
        zoom = zoom > 0.001 ? zoom * 0.9 : 0
      }
      const warp = warpRef.current
      const cx = diving ? diveCenter.x : W / 2
      const cy = diving ? diveCenter.y : H / 2
      const zoomScale = 1 + zoom * 0.6
      const zx = diveCenter ? diveCenter.x : W / 2
      const zy = diveCenter ? diveCenter.y : H / 2

      for (const s of stars) {
        const twinkle = (Math.sin(t * s.speed + s.phase) + 1) / 2
        const alpha = 0.55 + twinkle * 0.35
        const offset = currentScroll * s.depth * PARALLAX_STRENGTH
        const follow = BG_FOLLOW * (0.4 + s.depth * 0.6)
        let y = ((s.y - offset - currentCam.y * follow - tiltShift) % H + H) % H
        let x = ((s.x - currentCam.x * follow) % W + W) % W

        // Warp: the star really travels outward from the warp center,
        // slow near the middle and faster toward the edges (perspective),
        // and nearer stars (higher depth) faster than far ones. Its
        // streak is the path it just covered, stretched. The travel moves
        // the star's own position, so the wrap above keeps treating every
        // star alike; a separate offset would keep displaced stars out of
        // the edge bands for good and thin the edges after each warp.
        let travel = 0
        let nx = 0
        let ny = 0
        if (warp > 0.3) {
          const dx = x - cx
          const dy = y - cy
          const dist = Math.hypot(dx, dy) || 1
          nx = dx / dist
          ny = dy / dist
          travel = warp * 0.07 * (0.25 + dist / 160) * (0.45 + s.depth)
          const tx = x + nx * travel
          const ty = y + ny * travel
          if (tx < 0 || tx >= W || ty < 0 || ty >= H) {
            // Carried off screen: start over somewhere random, fading in,
            // rather than wrapping in at the opposite edge mid-streak.
            s.x = Math.random() * W
            s.y = Math.random() * H
            s.fadeIn = 0
            continue
          }
          s.x += nx * travel
          s.y += ny * travel
          x = tx
          y = ty
        }
        // The descent leans in around the screen's center first; a dive's
        // zoom (around the clicked star) then applies on top of it.
        if (currentDescent > 0.0005) {
          x = W / 2 + (x - W / 2) * descentScale
          y = H / 2 + (y - H / 2) * descentScale
          if (x < -10 || x > W + 10 || y < -10 || y > H + 10) continue
        }
        if (zoom > 0) {
          x = zx + (x - zx) * zoomScale
          y = zy + (y - zy) * zoomScale
          if (x < -10 || x > W + 10 || y < -10 || y > H + 10) continue
        }
        if (s.fadeIn < 1) s.fadeIn = Math.min(1, s.fadeIn + 0.04)
        const a = alpha * s.fadeIn * (1 - smear * 0.6)
        const color = s.gold ? '212,147,106' : '237,229,208'

        if (travel > 0.15) {
          const len = travel * 12 * (1 + zoom)
          const warpAlpha = Math.min(1, warp / 6) * a * 0.75
          const grad = ctx.createLinearGradient(x, y, x - nx * len, y - ny * len)
          grad.addColorStop(0, `rgba(${color},${warpAlpha})`)
          grad.addColorStop(1, `rgba(${color},0)`)
          ctx.strokeStyle = grad
          ctx.lineWidth = s.r * (0.6 + s.depth * 0.5)
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.lineTo(x - nx * len, y - ny * len)
          ctx.stroke()
        }

        ctx.beginPath()
        ctx.arc(x, y, s.r, 0, Math.PI * 2)
        ctx.fillStyle = s.gold ? `rgba(212,147,106,${a * 0.9})` : `rgba(237,229,208,${a})`
        ctx.fill()

        // Motion blur while the visitor leans back.
        if (Math.abs(tiltSweep) > 3) {
          ctx.strokeStyle = `rgba(${color},${a * 0.7})`
          ctx.lineWidth = s.r * 1.5
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.lineTo(x, y - Math.max(Math.min(tiltSweep * 0.5, 22), -22))
          ctx.stroke()
        }

        // Scroll-based vertical trails
        if (trailBoost > 1) {
          const trailLen = trailBoost * (0.3 + s.depth)
          const dir = scrollVelocity > 0 ? 1 : -1
          const grad = ctx.createLinearGradient(x, y, x, y - dir * trailLen)
          grad.addColorStop(0, `rgba(${color},${a * 0.5})`)
          grad.addColorStop(1, `rgba(${color},0)`)
          ctx.strokeStyle = grad
          ctx.lineWidth = s.r
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.lineTo(x, y - dir * trailLen)
          ctx.stroke()
        }
      }

      drawShootingStars(W, H, t)
      animId = requestAnimationFrame(draw)
    }

    window.addEventListener('resize', resize)
    resize()

    if (reduceMotion) {
      return () => window.removeEventListener('resize', resize)
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener(DIVE_EVENT, onDive)
    window.addEventListener(TILT_EVENT, onTilt)
    window.addEventListener(SKY_CAMERA_EVENT, onCamera)
    window.addEventListener(DESCENT_EVENT, onDescent)
    nextShootAt = performance.now() + Math.random() * 6000 + 4000
    animId = requestAnimationFrame(draw)

    return () => {
      cancelAnimationFrame(animId)
      window.removeEventListener('resize', resize)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener(DIVE_EVENT, onDive)
      window.removeEventListener(TILT_EVENT, onTilt)
      window.removeEventListener(SKY_CAMERA_EVENT, onCamera)
      window.removeEventListener(DESCENT_EVENT, onDescent)
    }
  }, [canvasRef])
}
