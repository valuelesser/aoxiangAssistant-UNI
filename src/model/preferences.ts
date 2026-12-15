import type { DockPage } from './dock'

export const startupPages: Array<{ id: Exclude<DockPage, 'bus'>; name: string }> = [
  { id: 'index', name: '课表首页' },
  // #ifdef H5 || APP-HARMONY
  { id: 'grades', name: '成绩' },
  // #endif
  { id: 'agenda', name: '事项' },
  { id: 'manage', name: '管理' },
  { id: 'settings', name: '设置' },
]

const startupKey = 'startup-page-v1'
export function readStartupPage(): DockPage {
  const saved = uni.getStorageSync(startupKey)
  return startupPages.find(page => page.id === saved)?.id ?? 'index'
}

export function saveStartupPage(value: DockPage) {
  uni.setStorageSync(startupKey, value)
}
