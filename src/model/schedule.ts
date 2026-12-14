import { gunzipSync, strFromU8, strToU8 } from 'fflate'

const dayMs = 86_400_000
const qrPrefix = 'aoxiang-schedule:'
export const maxBackupSize = 4 * 1024 * 1024

export interface Semester {
  id: string
  name: string
  startDate: string
  endDate: string
  weekCount: number
  sectionCount: number
  sectionTimes: Array<{ start: string; end: string }>
}

export interface TimeSlot {
  weekRange: string
  repeatRule: '' | '仅单周' | '仅双周'
  dayOfWeek: number
  classSections: number[]
  teacher: string | null
  location: string | null
}

export interface Course {
  id: string
  semesterId: string
  name: string
  code: string | null
  teacher: string | null
  location: string | null
  credits: number | null
  assessmentMethod: string | null
  notes: string | null
  color: string | null
  timeSlots: TimeSlot[]
}

export interface ScheduleBackup {
  courses: Course[]
  settings: { semesters: Semester[]; themeColor: string; darkMode: boolean }
}

function object(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('课表数据格式无效')
  }
  return value as Record<string, unknown>
}

function label(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function color(value: unknown): string | null {
  return typeof value === 'string' && /^#[\da-f]{6}$/i.test(value) ? value : null
}

function numberInRange(value: unknown, fallback: number, max: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= max
    ? value
    : fallback
}

function dateText(epoch: number): string {
  return new Date(epoch).toISOString().slice(0, 10)
}

function parseDate(input: unknown): number | undefined {
  if (typeof input !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(input)) return
  const epoch = Date.parse(input)
  if (Number.isFinite(epoch) && dateText(epoch) === input) return epoch
}

function parseSemester(value: unknown): Semester {
  const raw = object(value)
  const id = label(raw.id)
  const start = parseDate(raw.startDate)
  if (!id || start === undefined) throw new Error('学期缺少标识或有效的开始日期')
  const monday = start - ((new Date(start).getUTCDay() + 6) % 7) * dayMs
  const weekCount = numberInRange(raw.weekCount, 17, 53)
  const end = parseDate(raw.endDate)
  const sectionTimes = Array.isArray(raw.sectionTimes) ? raw.sectionTimes.map(value => {
    const time = object(value)
    if (typeof time.start !== 'string' || typeof time.end !== 'string') {
      throw new Error('学期节次时间格式无效')
    }
    return { start: time.start, end: time.end }
  }) : []
  return {
    id,
    name: label(raw.name) ?? '学期',
    startDate: dateText(monday),
    endDate: dateText(end !== undefined && end >= monday ? end : monday + weekCount * 7 * dayMs),
    weekCount,
    sectionCount: numberInRange(raw.sectionCount, 13, 48),
    sectionTimes,
  }
}

function parseSlot(value: unknown): TimeSlot {
  const raw = object(value)
  const repeatRule = raw.repeatRule === '仅单周' || raw.repeatRule === '仅双周' ? raw.repeatRule : ''
  const sections = Array.isArray(raw.classSections)
    ? raw.classSections.map(value => numberInRange(value, 0, 48)).filter(value => value > 0)
    : []
  return {
    weekRange: label(raw.weekRange) ?? '1',
    repeatRule,
    dayOfWeek: numberInRange(raw.dayOfWeek, 1, 7),
    classSections: sections.length ? [...new Set(sections)].sort((a, b) => a - b) : [1],
    teacher: label(raw.teacher),
    location: label(raw.location),
  }
}

function parseCourse(value: unknown, index: number, semesterIds: Set<string>): Course {
  const raw = object(value)
  const semesterId = label(raw.semesterId)
  if (!semesterId || !semesterIds.has(semesterId)) throw new Error('课程引用了不存在的学期')
  const assessment = label(raw.assessmentMethod)
  return {
    id: label(raw.id) ?? `imported-course-${index + 1}`,
    semesterId,
    name: label(raw.name) ?? '课程',
    code: label(raw.code),
    teacher: label(raw.teacher),
    location: label(raw.location),
    credits: typeof raw.credits === 'number' && Number.isFinite(raw.credits) ? raw.credits : null,
    assessmentMethod: assessment && ['考试', '考察', 'PnP'].includes(assessment) ? assessment : null,
    notes: label(raw.notes),
    color: color(raw.color),
    timeSlots: Array.isArray(raw.timeSlots) && raw.timeSlots.length
      ? raw.timeSlots.map(parseSlot)
      : [parseSlot({ classSections: [1, 2] })],
  }
}

function decodeQr(text: string): string {
  if (text.length > 2953) throw new Error('课表二维码超出容量')
  const payload = text.slice(qrPrefix.length).replace(/^v1:/, '')
  if (!/^[A-Za-z\d+/]+={0,2}$/.test(payload) || payload.length % 4 === 1) {
    throw new Error('课表二维码版本或编码无效')
  }
  const digits = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  const data = payload.replace(/=+$/, '')
  const bytes = new Uint8Array(Math.floor(data.length * 6 / 8))
  let bits = 0
  let value = 0
  let offset = 0
  for (const digit of data) {
    value = (value << 6) | digits.indexOf(digit)
    bits += 6
    if (bits >= 8) {
      bits -= 8
      bytes[offset++] = (value >> bits) & 255
    }
  }
  if (bytes.length < 18) throw new Error('课表二维码内容不完整')
  // The gzip trailer carries the uncompressed size used by gunzipSync for its allocation.
  const size = new DataView(bytes.buffer).getUint32(bytes.length - 4, true)
  if (size > maxBackupSize) throw new Error('课表数据超出容量')
  return strFromU8(gunzipSync(bytes))
}

export function readScheduleBackup(input: string): ScheduleBackup {
  if (input.length > maxBackupSize) throw new Error('课表数据超出容量')
  const text = input.replace(/^\uFEFF/, '').trim()
  const parsed = object(JSON.parse(text.startsWith(qrPrefix) ? decodeQr(text) : text))
  const settings = object(parsed.settings)
  if (!Array.isArray(parsed.courses) || !Array.isArray(settings.semesters)) {
    throw new Error('备份需要包含课程和学期')
  }
  const semesters = settings.semesters.map(parseSemester)
  const ids = new Set(semesters.map(semester => semester.id))
  if (ids.size !== semesters.length) throw new Error('备份包含重复的学期标识')
  return {
    courses: parsed.courses.map((value, index) => parseCourse(value, index, ids)),
    settings: { semesters, themeColor: color(settings.themeColor) ?? '#2F80ED', darkMode: settings.darkMode === true },
  }
}

export function writeScheduleBackup(backup: ScheduleBackup): string {
  const text = JSON.stringify(backup)
  if (strToU8(text).length > maxBackupSize) throw new Error('课表数据超出容量')
  return text
}

export function weekDate(semester: Semester, week: number, day: number): Date {
  return new Date(Date.parse(semester.startDate) + ((week - 1) * 7 + day - 1) * dayMs)
}

export function currentSemesterWeek(semester: Semester, now = new Date()): number {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  const week = Math.floor((today - Date.parse(semester.startDate)) / (7 * dayMs)) + 1
  return Math.max(1, Math.min(semester.weekCount, week))
}

function meetsInWeek(slot: TimeSlot, week: number): boolean {
  if (slot.repeatRule === '仅单周' && week % 2 === 0) return false
  if (slot.repeatRule === '仅双周' && week % 2 !== 0) return false
  return slot.weekRange.split(',').some(part => {
    const match = part.trim().match(/^(\d+)\s*(?:-\s*(\d+))?$/)
    return match && week >= Number(match[1]) && week <= Number(match[2] ?? match[1])
  })
}

export function weekMeetings(backup: ScheduleBackup, semesterId: string, week: number) {
  return backup.courses.flatMap((course, courseIndex) => {
    if (course.semesterId !== semesterId) return []
    return course.timeSlots.flatMap((slot, slotIndex) => meetsInWeek(slot, week)
      ? [{ course, slot, key: `${courseIndex}-${slotIndex}` }]
      : [])
  }).sort((left, right) => left.slot.dayOfWeek - right.slot.dayOfWeek
    || left.slot.classSections[0] - right.slot.classSections[0])
}
