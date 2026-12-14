const dayMs = 86_400_000
const minuteMs = 60_000

export interface ManualEvent {
  id: string
  title: string
  date: string
  startTime: string
  endTime: string
  note: string
  color: string
  weekly: boolean
  repeatWeeks: number
}

export interface Checklist {
  id: string
  title: string
  deadline: string
  reminderMinutes: number
  reminded: string | null
  items: Array<{ id: string; text: string; done: boolean }>
}

export interface Agenda {
  events: ManualEvent[]
  checklists: Checklist[]
}

export function localDateText(date = new Date()): string {
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())).toISOString().slice(0, 10)
}

export function clockMinutes(value: string): number {
  if (!/^\d{2}:[0-5]\d$/.test(value)) return NaN
  const [hour, minute] = value.split(':').map(Number)
  return hour * 60 + minute
}

export function normalizeEvent(event: ManualEvent): ManualEvent {
  const title = event.title.trim()
  const date = Date.parse(event.date)
  const start = clockMinutes(event.startTime)
  const end = clockMinutes(event.endTime)
  if (!title) throw new Error('请输入日程名称。')
  if (!Number.isFinite(date) || new Date(date).toISOString().slice(0, 10) !== event.date) {
    throw new Error('请选择有效日期。')
  }
  if (!(start >= 0 && end > start && end < 1440)) throw new Error('结束时间应晚于开始时间。')
  const repeatWeeks = event.weekly ? Number(event.repeatWeeks) : 1
  if (!Number.isInteger(repeatWeeks) || repeatWeeks < 1 || repeatWeeks > 52) {
    throw new Error('持续周数应在 1 至 52 之间。')
  }
  return { ...event, title, note: event.note.trim(), repeatWeeks }
}

export function eventsOn(events: ManualEvent[], date: Date): ManualEvent[] {
  const target = date.getTime()
  return events.filter(event => {
    const difference = target - Date.parse(event.date)
    return difference >= 0 && difference % (7 * dayMs) === 0 && difference / (7 * dayMs) < event.repeatWeeks
  }).sort((left, right) => left.startTime.localeCompare(right.startTime))
}

export function nextOccurrence(event: ManualEvent, now = new Date()): string | undefined {
  const elapsed = Date.parse(localDateText(now)) - Date.parse(event.date)
  let week = Math.max(0, Math.ceil(elapsed / (7 * dayMs)))
  const dateForWeek = () => new Date(Date.parse(event.date) + week * 7 * dayMs).toISOString().slice(0, 10)
  if (week >= event.repeatWeeks) return
  if (new Date(`${dateForWeek()}T${event.endTime}`).getTime() <= now.getTime()) week++
  if (week < event.repeatWeeks) return dateForWeek()
}

type BusyPeriod = { title: string; startTime: string; endTime: string }

export function firstConflict(candidate: ManualEvent, events: ManualEvent[], coursesOn: (date: Date) => BusyPeriod[]) {
  for (let week = 0; week < candidate.repeatWeeks; week++) {
    const date = new Date(Date.parse(candidate.date) + week * 7 * dayMs)
    const conflict = [...eventsOn(events, date).filter(other => other.id !== candidate.id), ...coursesOn(date)]
      .find(other => clockMinutes(candidate.startTime) < clockMinutes(other.endTime)
        && clockMinutes(candidate.endTime) > clockMinutes(other.startTime))
    if (conflict) return `${date.toISOString().slice(0, 10)} 与「${conflict.title}」${conflict.startTime}–${conflict.endTime}冲突。`
  }
}

export function sectionOffset(periods: Array<{ start: string; end: string }>, time: string): number {
  const minute = clockMinutes(time)
  for (const [index, period] of periods.entries()) {
    const start = clockMinutes(period.start)
    const end = clockMinutes(period.end)
    if (!(end > start)) continue
    if (minute <= start) return index
    if (minute <= end) return index + (minute - start) / (end - start)
  }
  return periods.length
}

export function checklistComplete(checklist: Checklist): boolean {
  return checklist.items.length > 0 && checklist.items.every(item => item.done)
}

export function reminderKey(checklist: Checklist): string {
  return `${checklist.deadline}/${checklist.reminderMinutes}`
}

export function pendingReminders(checklists: Checklist[], now: number): Checklist[] {
  return checklists.filter(checklist => checklist.reminderMinutes >= 0 && !checklistComplete(checklist)
    && checklist.reminded !== reminderKey(checklist)
    && now >= new Date(checklist.deadline).getTime() - checklist.reminderMinutes * minuteMs)
}

export function countdown(checklist: Checklist, now: number): string {
  if (checklistComplete(checklist)) return '已完成'
  const difference = new Date(checklist.deadline).getTime() - now
  const minutes = Math.ceil(Math.abs(difference) / minuteMs)
  return `${difference <= 0 ? '已截止 ' : '剩余 '}${Math.floor(minutes / 1440)} 天 ${Math.floor(minutes / 60) % 24} 小时 ${minutes % 60} 分钟`
}
