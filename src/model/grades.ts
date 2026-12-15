export interface Grade {
  id: string
  semesterId: string
  course: string
  credits: number | null
  point: number | null
  score: number | string | null
  detail?: string
  rank?: string
}

export interface Gradebook {
  semesters: Array<{ id: string; name: string }>
  grades: Grade[]
  portraitGpa: number | null
}

export interface SavedGradebook extends Gradebook {
  owner: string
  updatedAt: string
}

export interface GradeSync {
  owner: string
  terms: Array<{ id: string; name: string; grades: Grade[] | null }>
  portraitGpa: number | null
}

export function formatGradeMetric(value: number | null, digits: number): string {
  return value === null ? '--' : value.toFixed(digits)
}

export function parseGradeSync(value: unknown): GradeSync {
  if (!value || typeof value !== 'object') throw new Error('教务成绩数据无效。')
  const incoming = value as GradeSync
  if (typeof incoming.owner !== 'string' || !/^[a-f0-9]{64}$/.test(incoming.owner) || !Array.isArray(incoming.terms)) {
    throw new Error('教务成绩数据缺少有效账号或学期。')
  }
  const terms: GradeSync['terms'] = []
  for (const term of incoming.terms) {
    if (!term || typeof term.id !== 'string' || !term.id || typeof term.name !== 'string' ||
      terms.some(item => item.id === term.id)) throw new Error('教务成绩学期无效。')
    const rows = term.grades
    const valid = Array.isArray(rows) && rows.every(grade => grade && typeof grade.id === 'string'
      && grade.semesterId === term.id && typeof grade.course === 'string' && grade.course.trim()
      && (grade.credits === null || typeof grade.credits === 'number' && Number.isFinite(grade.credits) && grade.credits >= 0)
      && (grade.point === null || typeof grade.point === 'number' && Number.isFinite(grade.point))
      && (grade.score === null || typeof grade.score === 'string' || typeof grade.score === 'number' && Number.isFinite(grade.score))
      && (grade.detail === undefined || typeof grade.detail === 'string')
      && (grade.rank === undefined || typeof grade.rank === 'string'))
    terms.push({ id: term.id, name: term.name, grades: valid ? rows : null })
  }
  const gpa = incoming.portraitGpa
  return { owner: incoming.owner, terms,
    portraitGpa: typeof gpa === 'number' && Number.isFinite(gpa) && gpa >= 0 && gpa <= 5 ? gpa : null }
}

export function mergeGradeSync(previous: SavedGradebook | undefined, result: GradeSync, updatedAt: string): SavedGradebook {
  const sameOwner = previous?.owner === result.owner ? previous : undefined
  const semesters = new Map(sameOwner?.semesters.map(term => [term.id, term]))
  const updated = new Set<string>()
  const grades: Grade[] = []
  for (const term of result.terms) {
    if (term.grades === null) continue
    updated.add(term.id)
    semesters.set(term.id, { id: term.id, name: term.name })
    grades.push(...term.grades)
  }
  grades.push(...(sameOwner?.grades.filter(grade => !updated.has(grade.semesterId)) ?? []))
  return { owner: result.owner, semesters: [...semesters.values()], grades,
    portraitGpa: result.portraitGpa ?? sameOwner?.portraitGpa ?? null, updatedAt }
}

function numericScore(grade: Grade): number | null {
  return typeof grade.score === 'number' && Number.isFinite(grade.score) ? grade.score : null
}

export function bestGrades(grades: Grade[]): Grade[] {
  const best = new Map<string, Grade>()
  for (const grade of grades) {
    const name = grade.course.trim().replace(/\s+/g, ' ').toLowerCase()
    if (!name) continue
    const previous = best.get(name)
    if (!previous) {
      best.set(name, grade)
      continue
    }
    const score = numericScore(grade) ?? -Infinity
    const previousScore = numericScore(previous) ?? -Infinity
    if (score > previousScore || (score === previousScore && (grade.point ?? -Infinity) > (previous.point ?? -Infinity))) {
      best.set(name, grade)
    }
  }
  return [...best.values()]
}

export function weightedScore(grades: Grade[]): number | null {
  let total = 0
  let credits = 0
  for (const grade of grades) {
    const score = numericScore(grade)
    if (score === null || grade.credits === null || !Number.isFinite(grade.credits) || grade.credits <= 0) continue
    total += score * grade.credits
    credits += grade.credits
  }
  return credits > 0 ? total / credits : null
}
