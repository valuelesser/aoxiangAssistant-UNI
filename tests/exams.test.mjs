import assert from 'node:assert/strict'
import { test } from 'node:test'
import { examFinished, examsOn, includeExamWeeks, mergeExamRows, parseExamRows, readStoredExams, sortedExams } from '../src/model/exams.ts'

const row = { name: '大学物理', date: '2027-01-12', startTime: '9:30', endTime: '11:30', location: '友谊 校区' }
const current = parseExamRows([row], 'winter')

test('exam rows normalize times, deduplicate by occurrence, and reject malformed partial results', () => {
  const exams = parseExamRows([row, row, { ...row, location: '长安 校区' }], 'winter')
  assert.equal(exams.length, 2)
  assert.equal(exams[0].startTime, '09:30')
  assert.deepEqual(readStoredExams(JSON.parse(JSON.stringify(exams))), exams)
  assert.equal(parseExamRows([row, { ...row, date: '2027-02-30' }], 'winter'), null)
  assert.equal(parseExamRows([{ ...row, endTime: '09:00' }], 'winter'), null)
})

test('an authoritative empty result clears just one term while transport failure preserves all terms', () => {
  const past = parseExamRows([{ ...row, date: '2026-06-12' }], 'spring')
  const combined = [...past, ...current]
  assert.equal(mergeExamRows(combined, null, 'winter'), combined)
  assert.equal(mergeExamRows(combined, [null], 'winter'), combined)
  assert.deepEqual(mergeExamRows(combined, [], 'winter'), past)
  assert.deepEqual(examsOn(combined, new Date(row.date), 'spring'), [])
  assert.deepEqual(examsOn(combined, new Date(row.date), 'winter'), current)
})

test('exams after the teaching weeks extend navigation and the agenda flips state at the end time', () => {
  const semester = { id: 'winter', name: '冬季', startDate: '2026-12-14', endDate: '2027-01-03', weekCount: 3,
    sectionCount: 13, sectionTimes: [] }
  assert.equal(includeExamWeeks(semester, current).weekCount, 5)
  assert.equal(includeExamWeeks(semester, parseExamRows([row], 'spring')).weekCount, 3)
  assert.equal(examFinished(current[0], new Date('2027-01-12T11:29')), false)
  assert.equal(examFinished(current[0], new Date('2027-01-12T11:30')), true)
  assert.deepEqual(sortedExams(current, new Date('2027-01-12T11:30')), [])
  assert.deepEqual(sortedExams(current), current)
})
