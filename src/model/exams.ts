import type { Semester } from './schedule'

const weekMs = 7 * 86_400_000

export interface Exam {
  id: string
  semesterId: string
  name: string
  date: string
  startTime: string
  endTime: string
  location: string
  type: string
  seat: string
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function normalizeClock(value: unknown): string {
  const raw = text(value)
  return /^(?:\d|[01]\d|2[0-3]):[0-5]\d$/.test(raw) ? raw.padStart(5, '0') : ''
}

function parseExam(value: unknown, semesterId: string): Exam | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return
  const row = value as Record<string, unknown>
  const date = text(row.date)
  const epoch = Date.parse(date)
  const name = text(row.name)
  const startTime = normalizeClock(row.startTime)
  const endTime = normalizeClock(row.endTime)
  if (!semesterId || !name || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(epoch)
    || new Date(epoch).toISOString().slice(0, 10) !== date || !startTime || (endTime && endTime <= startTime)) return
  if (text(row.endTime) && !endTime) return
  const location = text(row.location)
  const type = text(row.type)
  const seat = text(row.seat)
  const id = JSON.stringify([semesterId, name, date, startTime, endTime, location, type, seat])
  return { id, semesterId, name, date, startTime, endTime, location, type, seat }
}

export function parseExamRows(rows: unknown, semesterId: string): Exam[] | null {
  if (!Array.isArray(rows)) return null
  const exams = new Map<string, Exam>()
  for (const row of rows) {
    const exam = parseExam(row, semesterId)
    if (!exam) return null
    exams.set(exam.id, exam)
  }
  return [...exams.values()]
}

export function mergeExamRows(current: Exam[], rows: unknown, semesterId: string): Exam[] {
  const exams = parseExamRows(rows, semesterId)
  return exams === null ? current : [...current.filter(exam => exam.semesterId !== semesterId), ...exams]
}

export function readStoredExams(value: unknown): Exam[] {
  if (!Array.isArray(value)) return []
  return value.flatMap(row => {
    const exam = parseExam(row, text(row?.semesterId))
    return exam ? [exam] : []
  })
}

export function examFinished(exam: Exam, now: Date): boolean {
  const end = exam.endTime ? new Date(`${exam.date}T${exam.endTime}`) : new Date(`${exam.date}T23:59:59.999`)
  return now >= end
}

export function sortedExams(exams: Exam[], now?: Date): Exam[] {
  return exams.filter(exam => !now || !examFinished(exam, now))
    .sort((left, right) => left.date.localeCompare(right.date) || left.startTime.localeCompare(right.startTime))
}

export function examsOn(exams: Exam[], date: Date, semesterId: string): Exam[] {
  const dateText = date.toISOString().slice(0, 10)
  return sortedExams(exams.filter(exam => exam.semesterId === semesterId && exam.date === dateText))
}

export function includeExamWeeks(semester: Semester, exams: Exam[]): Semester {
  const start = Date.parse(semester.startDate)
  const weekCount = exams.reduce((latest, exam) => exam.semesterId === semester.id
    ? Math.max(latest, Math.floor((Date.parse(exam.date) - start) / weekMs) + 1)
    : latest, semester.weekCount)
  // A term cannot extend beyond one teaching year. Outliers remain in the exam list.
  return { ...semester, weekCount: Math.min(53, weekCount) }
}
