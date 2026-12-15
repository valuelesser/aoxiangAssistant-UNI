import type { SavedGradebook } from './grades'
import { parseGradeSync } from './grades'

const key = 'education-gradebook-v1'

export function loadGradebook(): SavedGradebook | undefined {
  const saved = uni.getStorageSync(key)
  if (typeof saved !== 'string' || !saved) return
  const value = JSON.parse(saved) as SavedGradebook
  if (!Array.isArray(value.semesters) || !Array.isArray(value.grades) || typeof value.updatedAt !== 'string') {
    throw new Error('本地成绩缓存无效。')
  }
  const result = parseGradeSync({ owner: value.owner, portraitGpa: value.portraitGpa, terms: value.semesters.map(term => ({
    ...term, grades: value.grades.filter(grade => grade?.semesterId === term.id),
  })) })
  if (result.terms.some(term => term.grades === null)) throw new Error('本地成绩缓存无效。')
  return { owner: result.owner, portraitGpa: result.portraitGpa, updatedAt: value.updatedAt,
    semesters: result.terms.map(({ id, name }) => ({ id, name })), grades: result.terms.flatMap(term => term.grades ?? []) }
}

export function persistGradebook(book: SavedGradebook) {
  uni.setStorageSync(key, JSON.stringify(book))
}

export function clearGradebook() {
  uni.removeStorageSync(key)
}
