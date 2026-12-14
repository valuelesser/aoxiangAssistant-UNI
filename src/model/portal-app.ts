import { strFromU8 } from 'fflate'
import pageSource from './portal-schedule-page.js?raw'
import { campusNavigation, isAuthenticatedPortalPage, PortalReply, portalEntry } from './portal-bridge'
import { localDateText } from './agenda'
import { parsePortalSchedule } from './portal-schedule'
import type { PortalScheduleResult } from './portal-schedule'

// #ifdef APP-PLUS
export function openPortalSchedule(): Promise<PortalScheduleResult | undefined> {
  return new Promise((resolve, reject) => {
    const nonce = `${Date.now()}-${Math.random().toString(36).slice(2)}`
    const reply = new PortalReply(nonce)
    const webview = plus.webview.create('about:blank', `aoxiang-jwxt-${nonce}`, {
      plusrequire: 'none', popGesture: 'close',
      titleNView: { titleText: '教务登录与课表同步', autoBackButton: true },
    })
    let closed = false
    let collecting = false
    let timeout: ReturnType<typeof setTimeout> | undefined

    function finish(error?: Error, result?: PortalScheduleResult) {
      if (closed) return
      closed = true
      if (timeout !== undefined) clearTimeout(timeout)
      webview.close('none')
      if (error) reject(error)
      else resolve(result)
    }

    try {
      webview.addEventListener('close', () => {
        if (closed) return
        closed = true
        if (timeout !== undefined) clearTimeout(timeout)
        resolve(undefined)
      })
      webview.addEventListener('error', () => finish(new Error('教务网页加载失败。')))
      webview.overrideUrlLoading({ mode: 'allow', match: campusNavigation }, event => {
        if (closed || !collecting || !isAuthenticatedPortalPage(webview.getURL() ?? '')) return
        try {
          const message = reply.accept(event.url ?? '')
          if (!message) return
          if (message.next !== undefined) {
            webview.evalJS(`window.__aoxiangReadChunk(${message.next})`)
            return
          }
          if (message.payload === undefined) return
          const json = strFromU8(new Uint8Array(uni.base64ToArrayBuffer(message.payload)))
          const payload = JSON.parse(json)
          if (payload.ok !== true) throw new Error('教务课表读取失败，请确认已登录后重试。')
          finish(undefined, parsePortalSchedule(payload))
        } catch (error) {
          finish(error instanceof Error ? error : new Error('教务数据读取失败。'))
        }
      })
      webview.addEventListener('loaded', () => {
        if (closed || collecting || !isAuthenticatedPortalPage(webview.getURL() ?? '')) return
        collecting = true
        timeout = setTimeout(() => finish(new Error('教务课表读取超时。')), 70000)
        webview.evalJS(`(${pageSource})(${JSON.stringify(reply.url)}, ${JSON.stringify(localDateText())})`)
      })
      webview.loadURL(portalEntry)
      webview.show('slide-in-right')
    } catch (error) {
      finish(error instanceof Error ? error : new Error('无法打开教务登录窗口。'))
    }
  })
}
// #endif
