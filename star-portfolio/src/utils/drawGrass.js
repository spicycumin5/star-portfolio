// ─────────────────────────────────────────────────────────────
//  drawGrass.js  –  The field the visitor lies down in.
//
//  Two drawings, both silhouettes painted once to a canvas:
//    drawMeadow  the view at eye level: hills, then rows of grass that
//                grow taller and darker toward the viewer
//    drawFrame   the view lying down: blades around the lower edges,
//                all leaning toward a point overhead
//  Seeded, so the field is the same on every visit.
// ─────────────────────────────────────────────────────────────

export function seeded(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k))
const rgb = (c) => `rgb(${c[0]},${c[1]},${c[2]})`

/**
 * One tapered blade from (x, y), `angle` from straight up, bending
 * further the same way (or back, for a negative bend) toward its tip.
 */
function blade(ctx, { x, y, length, width, angle, bend, root, tip }) {
  const tx = x + Math.sin(angle + bend) * length
  const ty = y - Math.cos(angle + bend) * length
  const cx = x + Math.sin(angle) * length * 0.55
  const cy = y - Math.cos(angle) * length * 0.55
  const nx = Math.cos(angle) * width * 0.5
  const ny = Math.sin(angle) * width * 0.5
  const light = ctx.createLinearGradient(x, y, tx, ty)
  light.addColorStop(0, rgb(root))
  light.addColorStop(0.45, rgb(root))
  light.addColorStop(1, rgb(tip))
  ctx.fillStyle = light
  ctx.beginPath()
  ctx.moveTo(x - nx, y - ny)
  ctx.quadraticCurveTo(cx - nx * 0.9, cy - ny * 0.9, tx, ty)
  ctx.quadraticCurveTo(cx + nx * 0.9, cy + ny * 0.9, x + nx, y + ny)
  ctx.fill()
}

/** A thin stem gone to seed: what makes a silhouette read as wild grass. */
function seedHead(ctx, rand, { x, y, length, width, angle, bend, root, tip }) {
  const end = angle + bend
  const tx = x + Math.sin(end) * length
  const ty = y - Math.cos(end) * length
  const cx = x + Math.sin(angle) * length * 0.55
  const cy = y - Math.cos(angle) * length * 0.55
  ctx.strokeStyle = rgb(mix(root, tip, 0.5))
  ctx.lineWidth = Math.max(width * 0.22, 0.7)
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.quadraticCurveTo(cx, cy, tx, ty)
  ctx.stroke()
  ctx.fillStyle = rgb(mix(root, tip, 0.8))
  const grains = 11
  for (let i = 0; i < grains; i++) {
    const t = 0.72 + (i / (grains - 1)) * 0.28
    const u = 1 - t
    const px = u * u * x + 2 * u * t * cx + t * t * tx
    const py = u * u * y + 2 * u * t * cy + t * t * ty
    const side = i % 2 ? 1 : -1
    const lean = Math.atan2(tx - cx, cy - ty) + side * (0.35 + rand() * 0.25)
    const size = width * (0.75 - Math.abs(i / grains - 0.4) * 0.6)
    ctx.beginPath()
    ctx.ellipse(
      px + Math.sin(lean) * size,
      py - Math.cos(lean) * size,
      Math.max(size * 0.28, 0.5),
      Math.max(size * 1.1, 1),
      lean,
      0,
      Math.PI * 2
    )
    ctx.fill()
  }
}

/**
 * Eye level. The canvas is `w` × `h`, with the horizon `horizon` px from
 * its top.
 */
export function drawMeadow(ctx, w, h, horizon, colors) {
  const rand = seeded(41)

  // Two ridges of distant hills; the nearer one carries a ragged treeline.
  const ridge = (base, amp, ragged, color, seed) => {
    const r = seeded(seed)
    const p = [r(), r(), r()].map((v) => v * 7)
    ctx.fillStyle = rgb(color)
    ctx.beginPath()
    ctx.moveTo(0, h)
    for (let x = 0; x <= w; x += 3) {
      const u = (x / Math.max(w, 900)) * 6
      const hill = Math.sin(u + p[0]) * 0.5 + Math.sin(u * 2.3 + p[1]) * 0.3
      const wood = Math.max(0, Math.sin(u * 1.4 + p[2]) + 0.35)
      ctx.lineTo(x, base - amp * (0.8 + hill) - ragged * wood * (0.5 + r() * 0.5))
    }
    ctx.lineTo(w, h)
    ctx.fill()
  }
  ridge(horizon, h * 0.07, 0, mix(colors.far, colors.sky, 0.45), 5)
  ridge(horizon + h * 0.02, h * 0.03, h * 0.035, mix(colors.far, colors.near, 0.45), 8)

  // Rows of grass, back to front.
  const rows = 26
  for (let i = 0; i < rows; i++) {
    const k = i / (rows - 1)
    const y = horizon + (h - horizon) * (0.03 + k ** 1.7 * 1.02)
    const tall = h * (0.012 + k ** 1.6 * 0.3)
    const root = mix(colors.far, colors.near, 0.35 + k * 0.65)
    const tip = mix(mix(colors.far, colors.near, k * 0.5), colors.rim, 0.1 + k * 0.16)
    ctx.fillStyle = rgb(root)
    ctx.fillRect(0, y - tall * 0.12, w, h - y + tall)
    const gap = 2.2 + k * 9
    for (let x = -20; x < w + 20; x += gap * (0.4 + rand() * 1.2)) {
      // The nearest rows stand tall to either side, so the visitor is in
      // the field rather than above it.
      const side = Math.abs(x / w - 0.5) * 2
      const lift = 1 + Math.max(0, k - 0.6) * 4.5 * side ** 2.5
      const b = {
        x,
        y: y + tall * 0.1,
        length: tall * lift * (0.45 + rand() * 0.75),
        width: 1 + k * 6 * (0.5 + rand() * 0.7),
        angle: (rand() - 0.5) * 0.5,
        bend: (rand() - 0.4) * 0.8,
        root,
        tip,
      }
      if (k > 0.35 && rand() < 0.05) seedHead(ctx, rand, { ...b, length: b.length * 1.35 })
      else blade(ctx, b)
    }
  }
}

/**
 * Lying down. The canvas covers the lower part of the viewport: `h` px,
 * at the bottom of a `vh` px tall screen. `depth` runs from 0 (the far,
 * small blades) to 1 (the few right beside the visitor's head).
 */
export function drawFrame(ctx, w, h, vh, depth, colors) {
  const rand = seeded(100 + Math.round(depth * 10))
  const narrow = w < 700
  // How far the corner blades reach up: less on narrower screens, where
  // the log sits closer to the edge.
  const corner = Math.min(Math.max(((w - 400) / 1200) * 0.2, 0.07), 0.2)
  // Everything leans toward this point, straight overhead.
  const zenith = { x: w / 2, y: h - vh * 0.75 }
  const root = mix(colors.far, colors.near, 0.35 + depth * 0.65)
  const tip = mix(colors.far, colors.rim, 0.5 - depth * 0.3)

  const spacing = (narrow ? 16 : 24) + depth * (narrow ? 40 : 62)
  const clumps = []
  for (let x = -40; x < w + 40; x += spacing * (0.5 + rand())) clumps.push(x)
  // Back to front: paint the middle first, corners last and tallest.
  const edgeOf = (x) => Math.min(Math.abs(x / w - 0.5) * 2, 1.1)
  clumps.sort((a, b) => edgeOf(a) - edgeOf(b))

  clumps.forEach((x0) => {
    const edge = edgeOf(x0)
    // Low across the middle, rising steeply only near the corners.
    const reach = 0.055 + 0.03 * edge + corner * edge ** 7
    const height = vh * reach * (0.75 + depth * 0.6) * (0.6 + rand() * 0.7)
    const blades = 4 + Math.floor(rand() * 6)
    const toward = Math.atan2(zenith.x - x0, h - zenith.y)
    for (let i = 0; i < blades; i++) {
      const length = height * (0.5 + rand() * 0.7)
      const fan = (rand() - 0.5) * 0.75
      const b = {
        x: x0 + (rand() - 0.5) * spacing * 0.8,
        y: h + 8,
        length: length + 8,
        width: (2.2 + depth * 9) * (0.6 + rand() * 0.7),
        angle: toward * 0.55 + fan * 0.6,
        bend: toward * 0.35 + fan * 0.8,
        root,
        tip: mix(root, tip, 0.4 + rand() * 0.6),
      }
      if (depth < 0.9 && rand() < 0.07) seedHead(ctx, rand, { ...b, length: b.length * 1.3 })
      else blade(ctx, b)
    }
  })
}
