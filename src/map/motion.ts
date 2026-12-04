// UI preference only. It is neither copied into saves nor read by the simulation.
export function reducedMotion() {
  const media = window.matchMedia('(prefers-reduced-motion: reduce)')
  return {
    get matches() {
      const setting = document.documentElement.dataset.motion
      return setting ? setting === 'reduce' : media.matches
    },
  }
}
