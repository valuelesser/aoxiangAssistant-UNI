import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gzipSync } from 'node:zlib'
import { currentSemesterWeek, deleteSemester, readScheduleBackup, saveSemester, sectionTime, validateSlot, weekDate, weekMeetings, writeScheduleBackup } from '../src/model/schedule.ts'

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

test('updates a semester atomically, preserves disjoint week ranges and cascades a semester deletion', () => {
  const schedule = readScheduleBackup(json)
  const original = schedule.settings.semesters[0]
  assert.throws(() => saveSemester(schedule, { ...original, id: 'overlap' }), /重叠/)
  const shortened = saveSemester(schedule, { ...original, weekCount: 5, sectionCount: 2 })
  assert.equal(shortened.settings.semesters[0].endDate, '2026-10-04')
  assert.equal(shortened.courses[0].timeSlots[0].weekRange, '1-3,5')
  assert.equal(shortened.courses[0].timeSlots.length, 1)
  assert.equal(schedule.courses[0].timeSlots.length, 2)
  const importedLateCourse = { ...shortened, courses: [{ ...shortened.courses[0],
    timeSlots: [{ ...shortened.courses[0].timeSlots[0], weekRange: '5' }] }] }
  const noMeetings = saveSemester(importedLateCourse, { ...original, sectionCount: 2, weekCount: 1 })
  assert.equal(noMeetings.courses[0].timeSlots.length, 0)
  const local = readScheduleBackup(writeScheduleBackup(noMeetings), true)
  assert.deepEqual(local.courses[0].timeSlots, [])
  assert.deepEqual(deleteSemester(shortened, 'autumn'), {
    courses: [], settings: { ...shortened.settings, semesters: [] },
  })
})

test('validates manually entered periods and applies custom and seasonal campus times', () => {
  const schedule = readScheduleBackup(json)
  const semester = schedule.settings.semesters[0]
  const slot = schedule.courses[0].timeSlots[0]
  assert.throws(() => validateSlot({ ...slot, weekRange: '1,19' }, semester), /周次/)
  assert.throws(() => validateSlot({ ...slot, classSections: [14] }, semester), /节次/)
  assert.equal(validateSlot({ ...slot, weekRange: '1 - 2， 5' }, semester).weekRange, '1-2,5')
  const custom = { ...semester, sectionTimes: [{ start: '08:15', end: '09:00' }] }
  assert.equal(sectionTime(custom, '长安校区', new Date('2026-05-03'), 1).start, '08:15')
  assert.equal(sectionTime(custom, '友谊校区', new Date('2026-09-30'), 7).start, '14:30')
  assert.equal(sectionTime(custom, '友谊校区', new Date('2026-10-01'), 7).start, '14:00')
})
