export type DockPage = 'index' | 'grades' | 'agenda' | 'manage'

export function openDockPage(page: DockPage, demo = false) {
  let url = `/pages/${page}/index`
  // #ifdef H5
  const isDemo = demo || new URLSearchParams(window.location.search).get('demo') === '1'
  if (isDemo && (page === 'index' || page === 'grades')) url += '?demo=1'
  // #endif
  uni.redirectTo({ url, fail: () => uni.showToast({ title: '页面打开失败', icon: 'none' }) })
}
