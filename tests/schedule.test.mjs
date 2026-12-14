import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gzipSync } from 'node:zlib'
import { currentSemesterWeek, readScheduleBackup, weekDate, weekMeetings, writeScheduleBackup } from '../src/model/schedule.ts'

const backup = {
  courses: [{
    id: 'math', semesterId: 'autumn', name: '高等数学', location: '长安校区',
    timeSlots: [
      { weekRange: '1-3,5', repeatRule: '仅单周', dayOfWeek: 1, classSections: [2, 1, 2] },
      { weekRange: '1-4', repeatRule: '仅双周', dayOfWeek: 5, classSections: [3], location: '友谊校区' },
    ],
  }],
  settings: { semesters: [{ id: 'autumn', startDate: '2026-09-02', weekCount: 17 }], darkMode: true },
}
const json = JSON.stringify(backup)

test('reads Android JSON and compressed QR payloads, including a compact export round trip', () => {
  const encoded = gzipSync(json).toString('base64')
  const parsed = readScheduleBackup(json)
  assert.deepEqual(readScheduleBackup(`aoxiang-schedule:v1:${encoded}`), parsed)
  assert.deepEqual(readScheduleBackup(`aoxiang-schedule:${encoded}`), parsed)
  assert.deepEqual(readScheduleBackup(writeScheduleBackup(parsed)), parsed)
  assert.equal(parsed.courses[0].name, '高等数学')
  assert.equal(parsed.settings.darkMode, true)
})

test('selects teaching weeks from Monday and filters separate odd/even meetings', () => {
  const parsed = readScheduleBackup(json)
  const semester = parsed.settings.semesters[0]
  assert.equal(semester.startDate, '2026-08-31')
  assert.equal(weekDate(semester, 2, 7).toISOString().slice(0, 10), '2026-09-13')
  assert.equal(currentSemesterWeek(semester, new Date(2026, 8, 7)), 2)
  assert.deepEqual(weekMeetings(parsed, semester.id, 1)[0].slot.classSections, [1, 2])
  assert.equal(weekMeetings(parsed, semester.id, 2)[0].slot.location, '友谊校区')
  assert.equal(weekMeetings(parsed, semester.id, 5).length, 1)
  assert.deepEqual(weekMeetings(parsed, semester.id, 6), [])
})

test('rejects broken references, unsupported QR versions and oversized gzip claims', () => {
  assert.throws(() => readScheduleBackup(json.replace('"semesterId":"autumn"', '"semesterId":"missing"')))
  assert.throws(() => readScheduleBackup('aoxiang-schedule:v2:AAAA'))
  const invalid = gzipSync(json)
  invalid.writeUInt32LE(0xffffffff, invalid.length - 4)
  assert.throws(() => readScheduleBackup(`aoxiang-schedule:v1:${invalid.toString('base64')}`))
})
