import type { Agenda } from './agenda'

const storageKey = 'local-agenda-v1'

export function loadAgenda(): Agenda {
  const saved = uni.getStorageSync(storageKey)
  if (!saved) return { events: [], checklists: [] }
  const parsed = JSON.parse(saved) as Agenda
  if (!Array.isArray(parsed.events) || !Array.isArray(parsed.checklists)) throw new Error('事项数据格式无效。')
  return parsed
}

export function persistAgenda(agenda: Agenda) {
  uni.setStorageSync(storageKey, JSON.stringify(agenda))
}
