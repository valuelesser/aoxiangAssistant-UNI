import { strFromU8 } from 'fflate'
import pageSource from './portal-schedule-page.js?raw'
import { campusNavigation, isAuthenticatedPortalPage, PortalReply, portalEntry } from './portal-bridge'
import { localDateText } from './agenda'
import { parsePortalSchedule } from './portal-schedule'
import type { PortalScheduleResult } from './portal-schedule'

function portalFailure(stage: unknown): string {
  switch (stage) {
    case 'course-page': return '已打开教务系统，但课表页面加载失败。'
    case 'semester': return '已打开教务系统，但未读取到有效的教务学期。'
    case 'student': return '已打开教务系统，但未读取到当前学生信息。'
    case 'timetable': return '已读取教务学期，但教务排课接口未返回有效课表。'
    case 'size': return '教务课表数据超出应用的同步容量。'
    case 'session': return '教务登录状态已失效，请重新登录后重试。'
    default: return '教务课表读取失败，请确认已登录后重试。'
  }
}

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
          if (payload.ok !== true) throw new Error(portalFailure(payload.stage))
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

// #ifdef APP-HARMONY
import gradesSource from './portal-grades-page.js?raw'
import balanceSource from './campus-balance-page.js?raw'
import busSource from './portal-bus-page.js?raw'
import { parseGradeSync } from './grades'
import { parseBusSync } from './campus-bus'
import { validBalance } from './campus-balances'
import type { BalanceService } from './campus-balances'

const serviceEntries = {
  electricity: 'https://yktapp.nwpu.edu.cn/berserker-auth/cas/login/supwisdom?targetUrl=https%3A%2F%2Fyktapp.nwpu.edu.cn%2Fplat',
  network: 'https://zizhu.nwpu.edu.cn:8900/home',
  bus: 'https://hq-bus.nwpu.edu.cn/h5/',
}

type HarmonyPortal = {
  openPortal: (entry: string, script: string, accountMode: boolean, grades: boolean, balance?: string) => string
  readPortal: () => string
  clearPortalSession: () => boolean
}

let harmonyModule: HarmonyPortal | undefined

function harmonyPortal(): HarmonyPortal {
  if (harmonyModule) return harmonyModule
  const runtime = uni as typeof uni & { requireUTSPlugin?: (name: string) => HarmonyPortal | undefined }
  harmonyModule = runtime.requireUTSPlugin?.('aoxiang-education')
  if (!harmonyModule) throw new Error('当前安装包缺少鸿蒙教务登录模块。')
  return harmonyModule
}

async function runHarmonyPortal(script: string, accountMode: boolean, grades: boolean, service?: keyof typeof serviceEntries) {
  const portal = harmonyPortal()
  const failure = portal.openPortal(service ? serviceEntries[service] : portalEntry, script, accountMode, grades, service || '')
  if (failure) throw new Error(failure)
  let json = ''
  for (;;) {
    const message = portal.readPortal()
    if (message === 'cancel') return
    if (message.startsWith('error:')) throw new Error(message.slice(6))
    if (message.startsWith('chunk:')) {
      json += message.slice(6)
      continue
    }
    if (message.startsWith('done:')) {
      return JSON.parse(json + message.slice(5))
    }
    await new Promise(resolve => setTimeout(resolve, 350))
  }
}

export async function openHarmonyPortalSchedule(accountMode = false): Promise<PortalScheduleResult | undefined> {
  const payload = await runHarmonyPortal(`(${pageSource})(null, ${JSON.stringify(localDateText())})`, accountMode, false)
  if (!payload) return
  if (payload.ok !== true) throw new Error(portalFailure(payload.stage))
  return parsePortalSchedule(payload)
}

export async function openHarmonyPortalGrades() {
  const payload = await runHarmonyPortal(gradesSource, false, true)
  if (!payload) return
  if (payload.ok !== true) {
    const messages: Record<string, string> = { 'grade-page': '无法加载校方成绩页。', 'grade-terms': '未读取到成绩学期。',
      'grade-student': '未识别当前学生，请重新登录教务系统。' }
    throw new Error(messages[payload.stage] ?? '教务成绩读取失败。')
  }
  return parseGradeSync(payload)
}

export async function openHarmonyBalance(service: BalanceService): Promise<number | undefined> {
  const payload = await runHarmonyPortal(balanceSource, false, false, service)
  if (!payload) return
  if (payload.ok !== true || !validBalance(service, payload.value)) throw new Error('校方余额读取失败。')
  return payload.value
}

export async function openHarmonyBus(accountMode = false) {
  const payload = await runHarmonyPortal(busSource, accountMode, false, 'bus')
  if (!payload) return
  if (payload.ok !== true) {
    if (payload.stage === 'account') throw new Error('校车系统未找到当前账号，请核对翱翔门户账号及校车使用权限。')
    if (payload.stage === 'session') throw new Error('校车系统未接受当前登录，请重新验证后查询。')
    throw new Error('校车查询失败，已保留本地数据。')
  }
  return parseBusSync(payload)
}

export function clearHarmonyPortalSession(): void {
  if (!harmonyPortal().clearPortalSession()) throw new Error('教务登录状态清理失败，请重试。')
}
// #endif
