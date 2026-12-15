import type { Course, ScheduleBackup, Semester, TimeSlot } from './schedule'

const dayMs = 86_400_000
const colors = ['#E53935', '#1E88E5', '#43A047', '#FB8C00', '#8E24AA', '#00ACC1', '#FFB300', '#3949AB']

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('教务响应格式无效。')
  return value as Record<string, unknown>
}

function text(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''
}

function dateMillis(value: unknown): number {
  const raw = text(value)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return NaN
  const result = Date.parse(raw)
  return Number.isFinite(result) && new Date(result).toISOString().slice(0, 10) === raw ? result : NaN
}

function weeksFor(value: unknown): number[] {
  if (!Array.isArray(value) || !value.length) return Array.from({ length: 17 }, (_, index) => index + 1)
  return [...new Set(value.map(Number).filter(week => Number.isInteger(week) && week >= 1 && week <= 53))].sort((a, b) => a - b)
}

function compactWeeks(weeks: number[]): string {
  const ranges: string[] = []
  for (let cursor = 0; cursor < weeks.length; cursor++) {
    const start = weeks[cursor]
    while (weeks[cursor + 1] === weeks[cursor] + 1) cursor++
    const end = weeks[cursor]
    ranges.push(start === end ? String(start) : `${start}-${end}`)
  }
  return ranges.join(',')
}

function namedTeacher(value: unknown): string {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const teacher = record(value)
    return text(teacher.nameZh) || text(teacher.name) || text(teacher.teacherName)
  }
  return text(value)
}

export interface PortalScheduleResult {
  semester: Semester
  courses: Course[]
  examRows: unknown[] | null
}

export function parsePortalSchedule(value: unknown): PortalScheduleResult {
  const payload = record(value)
  const raw = record(payload.semester)
  const upstreamId = text(raw.id) || text(raw.code)
  const start = dateMillis(raw.startDate)
  if (!upstreamId || !Number.isFinite(start) || !Array.isArray(payload.activities)) {
    throw new Error('教务响应缺少有效学期或排课列表。')
  }
  const semesterId = `jwxt-${upstreamId}`
  const startOfWeek = start - ((new Date(start).getUTCDay() + 6) % 7) * dayMs
  const groups = new Map<string, Course>()
  const seen = new Set<string>()
  let validRows = 0
  let latest = startOfWeek + 13 * dayMs
  let maxSection = 13
  for (const input of payload.activities) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) continue
    const activity = record(input)
    const name = text(activity.courseName)
    const code = text(activity.courseCode)
    const weekday = Number(activity.weekday)
    const first = Number(activity.startUnit)
    const last = Number(activity.endUnit)
    const weeks = weeksFor(activity.weekIndexes)
    if (!name || !weeks.length || !Number.isInteger(weekday) || weekday < 1 || weekday > 7
      || !Number.isInteger(first) || !Number.isInteger(last) || first < 1 || last < first || last > 48) continue
    validRows++
    latest = Math.max(latest, startOfWeek + ((weeks[weeks.length - 1] - 1) * 7 + weekday - 1) * dayMs)
    const location = [...new Set([activity.campus, activity.building, activity.room].map(text).filter(Boolean))].join(' ')
    if (/网课|线上|在线/.test(`${name} ${location}`)) continue
    const teacher = Array.isArray(activity.teachers)
      ? [...new Set(activity.teachers.map(namedTeacher).filter(Boolean))].join('、') : ''
    const weekRange = compactWeeks(weeks)
    const key = JSON.stringify([code.toLowerCase(), name])
    const fingerprint = JSON.stringify([key, weekday, first, last, weekRange, location, teacher])
    if (seen.has(fingerprint)) continue
    seen.add(fingerprint)
    maxSection = Math.max(maxSection, last)
    const slot: TimeSlot = { weekRange, repeatRule: '', dayOfWeek: weekday,
      classSections: Array.from({ length: last - first + 1 }, (_, index) => first + index),
      teacher: teacher || null, location: location || null }
    const existing = groups.get(key)
    if (existing) {
      existing.timeSlots.push(slot)
      continue
    }
    const credits = text(activity.credits) ? Number(activity.credits) : NaN
    groups.set(key, { id: `${semesterId}:${key}`, semesterId, name, code: code || null, location: location || null,
      teacher: teacher || null, credits: Number.isFinite(credits) ? credits : null, assessmentMethod: null,
      notes: null, color: colors[groups.size % colors.length], timeSlots: [slot] })
  }
  if (validRows < payload.activities.length) throw new Error('排课列表含无法识别的记录，本地课表已保留。')
  const suppliedEnd = dateMillis(raw.endDate)
  const end = suppliedEnd >= startOfWeek ? suppliedEnd : latest
  const semester = { id: semesterId, name: text(raw.nameZh) || text(raw.name) || text(raw.code) || '当前学期',
    startDate: new Date(startOfWeek).toISOString().slice(0, 10), endDate: new Date(end).toISOString().slice(0, 10),
    weekCount: Math.min(53, Math.floor((end - startOfWeek) / (7 * dayMs)) + 1), sectionCount: maxSection, sectionTimes: [] }
  return { semester, courses: [...groups.values()], examRows: Array.isArray(payload.examRows) ? payload.examRows : null }
}

export function mergePortalSchedule(backup: ScheduleBackup, result: PortalScheduleResult): ScheduleBackup {
  const incoming = result.semester
  const semesters = [...backup.settings.semesters]
  const index = semesters.findIndex(item => item.id === incoming.id)
  if (index >= 0) {
    const previous = semesters[index]
    semesters[index] = { ...incoming, sectionCount: Math.max(previous.sectionCount, incoming.sectionCount),
      sectionTimes: previous.sectionTimes }
  } else {
    semesters.push(incoming)
  }
  const prefix = `${incoming.id}:`
  const courses = backup.courses.filter(course => course.semesterId !== incoming.id || !course.id.startsWith(prefix))
  return { courses: [...courses, ...result.courses], settings: { ...backup.settings, semesters } }
}
