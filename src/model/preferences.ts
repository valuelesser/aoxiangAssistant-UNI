import type { DockPage } from './dock'
import { campusPagesAvailable } from './campus-platform'

export const startupPages: Array<{ id: Exclude<DockPage, 'bus'>; name: string }> = [
  { id: 'home', name: '首页' },
  { id: 'index', name: '课表' },
  // #ifdef H5 || APP-HARMONY || APP-PLUS
  ...(campusPagesAvailable() ? [{ id: 'grades' as const, name: '成绩' }] : []),
  // #endif
  { id: 'agenda', name: '事项' },
  { id: 'manage', name: '管理' },
  { id: 'settings', name: '设置' },
]

const startupKey = 'startup-page-v1'
export function readStartupPage(): DockPage {
  const saved = uni.getStorageSync(startupKey)
  return startupPages.find(page => page.id === saved)?.id ?? 'home'
}

export function saveStartupPage(value: DockPage) {
  uni.setStorageSync(startupKey, value)
}
