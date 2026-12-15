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
