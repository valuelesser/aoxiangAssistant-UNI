import assert from 'node:assert/strict'
import { test } from 'node:test'
import { webcrypto } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import { bestGrades, mergeGradeSync, parseGradeSync, weightedScore } from '../src/model/grades.ts'

test('keeps the highest numeric result for a retake and breaks numerical ties by grade point', () => {
  const original = { id: 'original', course: ' Data   Structures ', score: 76, point: 3.3, credits: 3 }
  const retake = { ...original, id: 'retake', course: 'data structures', score: 92, point: 3.7 }
  const tied = { ...retake, id: 'tied', point: 3.8 }
  const passing = { ...retake, id: 'pass', score: '通过', point: 4 }
  assert.deepEqual(bestGrades([original, retake, tied, passing]), [tied])
})

test('weights only numeric scores with positive credits and includes a numeric zero', () => {
  assert.equal(weightedScore([
    { score: 90, credits: 3 }, { score: 0, credits: 1 }, { score: '通过', credits: 2 },
    { score: 100, credits: 0 }, { score: null, credits: 2 }, { score: 86, credits: null },
  ]), 67.5)
  assert.equal(weightedScore([{ score: '通过', credits: 1 }]), null)
})

test('collects authenticated grade rows and keeps successful and failed term results distinct', async () => {
  const script = await readFile(new URL('../src/model/portal-grades-page.js', import.meta.url), 'utf8')
  const window = { studentId: 'student-fixture', semesters: [{ id: '20', nameZh: '秋季' }, { id: '19', nameZh: '春季' }] }
  const responses = {
    '/student/for-std/grade/sheet/info/student-fixture?semester=20': { semesterId2studentGrades: { 20: [
      { course: { id: 'c1', nameZh: '高等数学', credits: 4 }, gp: '4.0', gaGrade: '93' },
      { course: { nameZh: '工程实践' }, gaGrade: '通过' }, { published: false },
      { published: false, lessonNameZh: '数据结构', gp: '3.7', gaGrade: '86' },
      { published: false, lessonNameZh: '未出分', gaGrade: '--' },
      { published: false, lessonNameZh: '实验', gaGrade: 0 },
    ] } },
    '/student/for-std/student-portrait/getMyGpa?studentAssoc=student-fixture': { stdGpaRankDto: { gpa: 3.701 } },
    '/student/for-std/student-portrait/getMyGradesByProgram?studentAssoc=student-fixture': {
      courseItemMap: { c1: { stdLessonRank: 5, stdCount: 70 } },
    },
  }
  await runInNewContext(`(${script})('${'ab'.repeat(16)}')`, { window, crypto: webcrypto,
    location: { origin: 'https://jwxt.nwpu.edu.cn', pathname: '/student/for-std/grade/sheet/' },
    document: { documentElement: { outerHTML: '<html></html>' }, querySelector: () => null },
    AbortController, setTimeout, clearTimeout, TextEncoder,
    fetch: async (path, options) => {
      assert.equal(options.credentials, 'same-origin')
      return { ok: Object.hasOwn(responses, path), json: async () => responses[path] }
    },
  })
  assert.ok(!window.__aoxiangPortalResult.includes('student-fixture'))
  const sync = parseGradeSync(JSON.parse(window.__aoxiangPortalResult))
  assert.equal(sync.portraitGpa, 3.701)
  assert.deepEqual(sync.terms[0].grades.map(row => [row.course, row.score, row.point, row.rank]), [
    ['高等数学', 93, 4, '5/70'], ['工程实践', '通过', null, undefined],
    ['数据结构', 86, 3.7, undefined], ['实验', 0, null, undefined],
  ])
  assert.equal(sync.terms[1].grades, null)
})

test('replaces a confirmed empty term, keeps failed terms for the same owner, and discards another owner’s cache', () => {
  const make = id => ({ id, semesterId: id, course: id, credits: 3, point: 3, score: 80 })
  const terms = ['a', 'b'].map(id => ({ id, name: id, grades: [make(id)] }))
  const owner = 'a'.repeat(64)
  const initial = mergeGradeSync(undefined, { owner, terms, portraitGpa: 3.55 }, '2026-12-14')
  const latest = { owner, terms: [{ ...terms[0], grades: [] }, { ...terms[1], grades: null }], portraitGpa: null }
  assert.deepEqual(mergeGradeSync(initial, latest, '2026-12-15').grades, [make('b')])
  assert.equal(mergeGradeSync(initial, latest, '2026-12-15').portraitGpa, 3.55)
  const switched = mergeGradeSync(initial, { ...latest, owner: 'b'.repeat(64) }, '2026-12-15')
  assert.deepEqual(switched.grades, [])
  assert.equal(switched.portraitGpa, null)
})
