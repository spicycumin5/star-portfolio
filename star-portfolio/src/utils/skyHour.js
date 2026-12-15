// Which part of the night the sky is in, from the visitor's own clock.
// Only a tint near the horizon changes (see SkyAmbience and GrassField);
// the site stays dark all day, since the log is always written at night.
export function skyPhase(hour) {
  if (hour >= 17 && hour < 20) return 'dusk'
  if (hour >= 20 || hour < 4) return 'night'
  if (hour < 7) return 'predawn'
  return 'day'
}

// Read once, like the log's own timestamp, so every layer agrees.
let phase = null

export function currentPhase() {
  if (phase) return phase
  // ?hour=18 previews another time of day while developing.
  const preview = import.meta.env.DEV
    ? new URLSearchParams(window.location.search).get('hour')
    : null
  phase = skyPhase(preview !== null ? Number(preview) : new Date().getHours())
  return phase
}
