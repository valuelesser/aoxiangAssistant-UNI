import {
  openHarmonyPortalSchedule, openHarmonyPortalGrades, openHarmonyBalance, openHarmonyBus,
} from '../../../src/model/portal-app'
import { parseExamRows } from '../../../src/model/exams'

let collecting = false

export function hasHarmonyCampusCollection() {
  return collecting
}

export async function collectHarmonyCampus(target) {
  if (collecting) throw new Error('已有校园服务窗口正在使用')
  collecting = true
  try {
    let data
    switch (target) {
      case 'schedule': {
        data = await openHarmonyPortalSchedule()
        if (!data) break
        const { semester, courses, examRows } = data
        return { target, semesters: [semester], courses, exams: parseExamRows(examRows, semester.id) }
      }
      case 'grades':
        data = await openHarmonyPortalGrades()
        if (data) return { target, gradebook: data }
        break
      case 'bus':
        data = await openHarmonyBus()
        if (data) return { target, busSnapshot: data }
        break
      case 'electricity':
      case 'networkFee':
        data = await openHarmonyBalance(target === 'networkFee' ? 'network' : target)
        if (data !== undefined) return { target, balance: data }
        break
      default:
        throw new Error('未知同步类型')
    }
    throw new Error('已取消同步')
  } finally {
    collecting = false
  }
}
