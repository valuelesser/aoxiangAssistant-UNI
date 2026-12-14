import assert from 'node:assert/strict'
import { test } from 'node:test'
import { countdown, eventsOn, firstConflict, nextOccurrence, normalizeEvent, pendingReminders, reminderKey,
  sectionOffset } from '../src/model/agenda.ts'
import { classPeriodsOn, readScheduleBackup } from '../src/model/schedule.ts'

const event = normalizeEvent({ id: '1', title: ' 实验复盘 ', date: '2026-12-14', startTime: '14:15', endTime: '14:55',
  note: '', color: '#FB8C00', weekly: true, repeatWeeks: 3 })

test('expands weekly occurrences on the same weekday and finds the next active occurrence', () => {
  assert.equal(event.title, '实验复盘')
  assert.equal(eventsOn([event], new Date('2026-12-21')).length, 1)
  assert.equal(eventsOn([event], new Date('2026-12-22')).length, 0)
  assert.equal(eventsOn([event], new Date('2027-01-04')).length, 0)
  assert.equal(nextOccurrence(event, new Date('2026-12-14T15:00')), '2026-12-21')
  assert.equal(nextOccurrence(event, new Date('2026-12-21T14:30')), '2026-12-21')
  assert.throws(() => normalizeEvent({ ...event, endTime: '14:00' }))
})

test('checks the entire recurrence against other events and actual campus course times', () => {
  const later = { ...event, id: '2', date: '2026-12-28', weekly: false, repeatWeeks: 1 }
  assert.match(firstConflict(event, [event, later], () => []), /12-28/)
  assert.equal(firstConflict(event, [{ ...later, startTime: '14:55', endTime: '15:20' }], () => []), undefined)
  const backup = readScheduleBackup(JSON.stringify({
    settings: { semesters: [{ id: 'fall', startDate: '2026-12-14', weekCount: 3 }] },
    courses: [{ id: 'lab', name: '实验课', semesterId: 'fall', location: '友谊校区',
      timeSlots: [{ dayOfWeek: 1, classSections: [7], weekRange: '2' }] }],
  }))
  assert.match(firstConflict(event, [], date => classPeriodsOn(backup, date)), /12-21.*实验课.*14:00–14:50/)
})

test('maps actual start and end times proportionally and clamps breaks', () => {
  const periods = [{ start: '08:30', end: '09:15' }, { start: '09:25', end: '10:10' }]
  assert.equal(sectionOffset(periods, '08:25'), 0)
  assert.equal(sectionOffset(periods, '08:45'), 1 / 3)
  assert.equal(sectionOffset(periods, '09:20'), 1)
  assert.equal(sectionOffset(periods, '09:40'), 1 + 1 / 3)
  assert.equal(sectionOffset(periods, '11:00'), 2)
})

test('finds missed reminders for incomplete checklists and suppresses duplicate delivery', () => {
  const checklist = { id: 'list', title: '作业', deadline: '2026-12-15T12:00', reminderMinutes: 15,
    reminded: null, items: [{ id: 'one', text: '上传', done: false }] }
  assert.equal(pendingReminders([checklist], new Date('2026-12-15T11:44').getTime()).length, 0)
  const after = new Date('2026-12-15T12:01').getTime()
  assert.equal(pendingReminders([checklist], after).length, 1)
  assert.deepEqual(pendingReminders([{ ...checklist, reminded: reminderKey(checklist) }], after), [])
  assert.match(countdown(checklist, after), /^已截止/)
  const done = { ...checklist, items: [{ ...checklist.items[0], done: true }] }
  assert.deepEqual(pendingReminders([done], after), [])
  assert.equal(countdown(done, after), '已完成')
})
