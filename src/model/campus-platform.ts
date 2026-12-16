export function campusPagesAvailable(): boolean {
  // #ifdef APP-PLUS
  if (typeof plus !== 'undefined') return plus.os.name === 'Android'
  // #endif
  return true
}
