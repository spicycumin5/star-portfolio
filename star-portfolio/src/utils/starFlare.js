// The light that carries a click on a star over to its work page.
//
// playStarFlare() puts a fixed overlay on <body> (outside React, so it
// outlives the sky when the route changes): the star blooms into a
// soft glow in its color that swells to fill the screen, and a
// dark wash tinted with the star's color settles over everything. Call
// reveal() once the next page has rendered to fade that wash away and
// uncover it.

const MIDNIGHT = '#110e1c'

function layer(styles) {
  const el = document.createElement('div')
  Object.assign(el.style, { position: 'absolute', pointerEvents: 'none' }, styles)
  return el
}

export function playStarFlare({ x, y, color, duration }) {
  const W = window.innerWidth
  const H = window.innerHeight
  // Far enough to reach the farthest corner from the star.
  const R = Math.hypot(Math.max(x, W - x), Math.max(y, H - y))
  const tint = (pct, base = 'transparent') => `color-mix(in srgb, ${color} ${pct}%, ${base})`

  const root = layer({ position: 'fixed', inset: '0', zIndex: '1000', overflow: 'hidden' })
  root.setAttribute('aria-hidden', 'true')

  const wash = layer({
    inset: '0',
    background: `radial-gradient(circle at ${x}px ${y}px, ${tint(14, MIDNIGHT)} 0%, ${MIDNIGHT} 75%)`,
    opacity: '0',
  })

  const glow = layer({
    left: `${x - R}px`,
    top: `${y - R}px`,
    width: `${2 * R}px`,
    height: `${2 * R}px`,
    borderRadius: '50%',
    background: `radial-gradient(circle, ${tint(45, '#fff')} 0%, ${tint(35)} 4%, ${tint(12)} 25%, transparent 60%)`,
    transform: 'scale(0)',
    opacity: '0',
  })

  root.append(wash, glow)
  document.body.appendChild(root)

  const ease = 'cubic-bezier(0.5, 0, 0.75, 0)'
  glow.animate(
    [
      { transform: 'scale(0)', opacity: 0 },
      { transform: 'scale(0.05)', opacity: 0.55, offset: 0.2, easing: ease },
      { transform: 'scale(0.9)', opacity: 0.55, offset: 0.7 },
      { transform: 'scale(1.4)', opacity: 0 },
    ],
    { duration, easing: 'ease-out', fill: 'forwards' }
  )
  wash.animate(
    [{ opacity: 0 }, { opacity: 0, offset: 0.4 }, { opacity: 1 }],
    { duration, easing: 'ease-in', fill: 'forwards' }
  )

  return {
    reveal() {
      // Two frames: let the new page mount and paint underneath first.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const out = root.animate([{ opacity: 1 }, { opacity: 0 }], {
            duration: 650,
            easing: 'cubic-bezier(0.33, 0, 0.2, 1)',
            fill: 'forwards',
          })
          out.finished.finally(() => root.remove())
        })
      )
    },
  }
}
