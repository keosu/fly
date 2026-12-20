// Keep one logical coordinate system even when the browser denies a native lock.
export const rotated = () => innerHeight > innerWidth
export function landscapeSize() {
  return [Math.max(innerHeight, innerWidth), Math.min(innerHeight, innerWidth)]
}
export function localDelta(dx, dy, turned = rotated()) {
  return turned ? [dy, -dx] : [dx, dy]
}
export function sensorAngle() {
  return ((screen.orientation?.angle ?? window.orientation ?? 0) + (rotated() ? 90 : 0) + 360) % 360
}
export async function lockLandscape() {
  if (!screen.orientation?.lock) return false
  try {
    await screen.orientation.lock('landscape')
    return true
  } catch {
    // Most browsers only grant this in fullscreen or an installed app.
    return false
  }
}
export function preferLandscape() {
  if (matchMedia('(pointer:coarse)').matches) lockLandscape()
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) lockLandscape()
  })
}
