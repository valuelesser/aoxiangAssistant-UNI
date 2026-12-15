import { gunzipSync, strFromU8, strToU8 } from 'fflate'

const dayMs = 86_400_000
const qrPrefix = 'aoxiang-schedule:'
export const maxBackupSize = 4 * 1024 * 1024

const defaultTimes = ['08:30-09:15', '09:25-10:10', '10:30-11:15', '11:25-12:10', '12:20-13:05',
  '13:05-13:50', '14:00-14:45', '14:55-15:40', '16:00-16:45', '16:55-17:40', '19:00-19:45',
  '19:55-20:40', '20:40-21:25']
const friendshipMorning = ['08:00-08:50', '09:00-09:50', '10:10-11:00', '11:10-12:00', '12:20-13:05', '13:05-13:50']
const friendshipSummer = friendshipMorning.concat(['14:30-15:20', '15:30-16:20', '16:40-17:30', '17:40-18:30',
  '19:30-20:20', '20:30-21:20', '21:30-22:20'])
const friendshipWinter = friendshipMorning.concat(['14:00-14:50', '15:00-15:50', '16:10-17:00', '17:10-18:00',
  '19:00-19:50', '20:00-20:50', '21:00-21:50'])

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

function parseCourse(value: unknown, index: number, semesterIds: Set<string>, local: boolean): Course {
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
    timeSlots: Array.isArray(raw.timeSlots) && (raw.timeSlots.length || local)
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

export function readScheduleBackup(input: string, local = false): ScheduleBackup {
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
    courses: parsed.courses.map((value, index) => parseCourse(value, index, ids, local)),
    settings: { semesters, themeColor: color(settings.themeColor) ?? '#2F80ED', darkMode: settings.darkMode === true },
  }
}

export function writeScheduleBackup(backup: ScheduleBackup): string {
  const text = JSON.stringify(backup)
  if (strToU8(text).length > maxBackupSize) throw new Error('课表数据超出容量')
  return text
}

export function emptySchedule(): ScheduleBackup {
  return { courses: [], settings: { semesters: [], themeColor: '#2F80ED', darkMode: false } }
}

function weekBounds(part: string): [number, number] | undefined {
  const match = part.trim().match(/^(\d+)\s*(?:-\s*(\d+))?$/)
  if (match) return [Number(match[1]), Number(match[2] ?? match[1])]
}

function fitWeekRange(range: string, max: number): string {
  return range.split(',').flatMap(part => {
    const bounds = weekBounds(part)
    if (!bounds) return []
    const start = Math.max(1, bounds[0])
    const end = Math.min(max, bounds[1])
    if (start > end) return []
    return [start === end ? String(start) : `${start}-${end}`]
  }).join(',')
}

export function saveSemester(
  backup: ScheduleBackup,
  input: Pick<Semester, 'id' | 'name' | 'startDate' | 'weekCount' | 'sectionCount' | 'sectionTimes'>,
): ScheduleBackup {
  if (!label(input.name)) throw new Error('请输入学期名称。')
  if (!numberInRange(input.weekCount, 0, 53) || !numberInRange(input.sectionCount, 0, 48)) {
    throw new Error('周数应为 1 至 53，节次数应为 1 至 48。')
  }
  const semester = parseSemester(input)
  semester.endDate = dateText(Date.parse(semester.startDate) + (semester.weekCount * 7 - 1) * dayMs)
  semester.sectionTimes = semester.sectionTimes.slice(0, semester.sectionCount)
  const others = backup.settings.semesters.filter(item => item.id !== semester.id)
  if (others.some(item => semester.startDate <= item.endDate && item.startDate <= semester.endDate)) {
    throw new Error('学期日期与已有学期重叠。')
  }
  const original = backup.settings.semesters.findIndex(item => item.id === semester.id)
  const semesters = [...backup.settings.semesters]
  const previous = semesters[original]
  if (original === -1) semesters.push(semester)
  else semesters[original] = semester

  const shrinking = previous && (semester.weekCount < previous.weekCount || semester.sectionCount < previous.sectionCount)
  const courses = shrinking ? backup.courses.map(course => {
    if (course.semesterId !== semester.id) return course
    const timeSlots = course.timeSlots.flatMap(slot => {
      const weekRange = fitWeekRange(slot.weekRange, semester.weekCount)
      const classSections = slot.classSections.filter(section => section <= semester.sectionCount)
      return weekRange && classSections.length ? [{ ...slot, weekRange, classSections }] : []
    })
    return { ...course, timeSlots }
  }) : backup.courses
  return { courses, settings: { ...backup.settings, semesters } }
}

export function deleteSemester(backup: ScheduleBackup, id: string): ScheduleBackup {
  return {
    courses: backup.courses.filter(course => course.semesterId !== id),
    settings: { ...backup.settings, semesters: backup.settings.semesters.filter(semester => semester.id !== id) },
  }
}

export function validateSlot(slot: TimeSlot, semester: Semester): TimeSlot {
  const parts = slot.weekRange.replace(/，/g, ',').split(',')
  const ranges = parts.map(weekBounds)
  if (ranges.some(bounds => !bounds || bounds[0] < 1 || bounds[0] > bounds[1] || bounds[1] > semester.weekCount)) {
    throw new Error(`周次应在 1 至 ${semester.weekCount} 周内，可输入 1-4,7。`)
  }
  if (!slot.classSections.length || slot.classSections.some(value => !numberInRange(value, 0, semester.sectionCount))) {
    throw new Error(`节次应在 1 至 ${semester.sectionCount} 节内，可输入 1,2。`)
  }
  return parseSlot({ ...slot, weekRange: parts.map(part => part.replace(/\s/g, '')).join(',') })
}

export function weekDate(semester: Semester, week: number, day: number): Date {
  return new Date(Date.parse(semester.startDate) + ((week - 1) * 7 + day - 1) * dayMs)
}

export function sectionTime(semester: Semester, location: string | null, date: Date, section: number) {
  const friendship = location?.includes('友谊') === true
  const summer = date.getUTCMonth() >= 4 && date.getUTCMonth() <= 8
  const table = friendship ? (summer ? friendshipSummer : friendshipWinter) : defaultTimes
  const custom = friendship ? undefined : semester.sectionTimes[section - 1]
  if (custom) return custom
  const existing = table[section - 1]
  if (existing) {
    const [start, end] = existing.split('-')
    return { start, end }
  }
  const [hour, minute] = table[table.length - 1].slice(-5).split(':').map(Number)
  const start = hour * 60 + minute + 10 + (section - table.length - 1) * (friendship ? 60 : 55)
  const format = (time: number) => `${String(Math.floor(time / 60)).padStart(2, '0')}:${String(time % 60).padStart(2, '0')}`
  return { start: format(start), end: format(start + (friendship ? 50 : 45)) }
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
    const bounds = weekBounds(part)
    return bounds && week >= bounds[0] && week <= bounds[1]
  })
}

export function weekMeetings(backup: ScheduleBackup, semesterId: string, week?: number) {
  return backup.courses.flatMap((course, courseIndex) => {
    if (course.semesterId !== semesterId) return []
    return course.timeSlots.flatMap((slot, slotIndex) => (week === undefined || meetsInWeek(slot, week))
      ? [{ course, slot, key: `${courseIndex}-${slotIndex}` }]
      : [])
  }).sort((left, right) => left.slot.dayOfWeek - right.slot.dayOfWeek
    || left.slot.classSections[0] - right.slot.classSections[0])
}

export type ScheduleMeeting = ReturnType<typeof weekMeetings>[number]

export function meetingDate(semester: Semester, meeting: ScheduleMeeting, week?: number): Date {
  if (week !== undefined) return weekDate(semester, week, meeting.slot.dayOfWeek)
  for (let candidate = 1; candidate <= semester.weekCount; candidate++) {
    if (meetsInWeek(meeting.slot, candidate)) return weekDate(semester, candidate, meeting.slot.dayOfWeek)
  }
  return weekDate(semester, 1, meeting.slot.dayOfWeek)
}

export function timetableAxis(semester: Semester, meetings: ScheduleMeeting[], week?: number) {
  const friendshipOnly = meetings.length > 0 && meetings.every(({ course, slot }) =>
    (slot.location || course.location)?.includes('友谊'))
  const firstDate = friendshipOnly
    ? new Date(meetings.reduce((earliest, meeting) =>
      Math.min(earliest, meetingDate(semester, meeting, week).getTime()), Infinity))
    : weekDate(semester, week ?? 1, 1)
  return Array.from({ length: semester.sectionCount }, (_, index) => ({
    section: index + 1,
    ...sectionTime(semester, friendshipOnly ? '友谊' : null, firstDate, index + 1),
  }))
}

export function monthNumber(date: Date): number {
  return date.getUTCFullYear() * 12 + date.getUTCMonth()
}

export function semesterMonthBounds(semester: Semester) {
  return { first: monthNumber(weekDate(semester, 1, 1)), last: monthNumber(weekDate(semester, semester.weekCount, 7)) }
}

export function monthCalendar(backup: ScheduleBackup, semester: Semester, month: number) {
  const first = Date.UTC(Math.floor(month / 12), month % 12, 1)
  const days = new Date(Date.UTC(Math.floor(month / 12), month % 12 + 1, 0)).getUTCDate()
  const leading = (new Date(first).getUTCDay() + 6) % 7
  const start = Date.parse(semester.startDate)
  const weeks = new Map<number, ScheduleMeeting[]>()
  return Array.from({ length: Math.ceil((days + leading) / 7) * 7 }, (_, index) => {
    const day = index - leading + 1
    const date = new Date(first + (day - 1) * dayMs)
    const elapsed = Math.round((date.getTime() - start) / dayMs)
    const week = Math.floor(elapsed / 7) + 1
    if (day < 1 || day > days) return { day, date, week, meetings: [], inMonth: false }
    if (week < 1 || week > semester.weekCount) return { day, date, week, meetings: [], inMonth: true }
    if (!weeks.has(week)) weeks.set(week, weekMeetings(backup, semester.id, week))
    const meetings = (weeks.get(week) ?? []).filter(meeting => meeting.slot.dayOfWeek === elapsed % 7 + 1)
    return { day, date, week, meetings, inMonth: true }
  })
}

export function meetingsOn(backup: ScheduleBackup, semester: Semester, date: Date): ScheduleMeeting[] {
  const day = date.toISOString().slice(0, 10)
  if (day < semester.startDate || day > semester.endDate) return []
  const elapsed = Math.floor((date.getTime() - Date.parse(semester.startDate)) / dayMs)
  const week = Math.floor(elapsed / 7) + 1
  return weekMeetings(backup, semester.id, week).filter(({ slot }) =>
    slot.dayOfWeek === elapsed % 7 + 1 && slot.classSections[slot.classSections.length - 1] <= semester.sectionCount)
}

export function classPeriodsOn(backup: ScheduleBackup | undefined, date: Date) {
  const day = date.toISOString().slice(0, 10)
  const semester = backup?.settings.semesters.find(item => day >= item.startDate && day <= item.endDate)
  if (!semester || !backup) return []
  return meetingsOn(backup, semester, date).map(({ course, slot }) => {
    const location = slot.location || course.location
    return {
      title: course.name,
      startTime: sectionTime(semester, location, date, slot.classSections[0]).start,
      endTime: sectionTime(semester, location, date, slot.classSections[slot.classSections.length - 1]).end,
    }
  })
}
