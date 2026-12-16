import test from 'node:test'
import assert from 'node:assert/strict'
import { readLegacyHarmonySnapshot } from '../src/services/legacyHarmonyMigration.js'
import { pendingReminders } from '../src/services/reminders.js'

test('reads the old HarmonyOS caches without changing the source data', () => {
  const original = {
    'schedule-backup-v1': JSON.stringify({
      courses: [{ id: 'course-1' }],
      settings: { semesters: [{ id: 'semester-1' }], darkMode: true, themeColor: '#123456' },
      exams: [{ id: 'exam-1' }],
    }),
    'local-agenda-v1': JSON.stringify({
      events: [{ id: 'event-1' }],
      checklists: [{ id: 'list-1', deadline: '2099-01-01T10:00', reminderMinutes: 15,
        reminded: '2099-01-01T10:00/15', items: [] }],
    }),
    'education-gradebook-v1': JSON.stringify({ grades: [{ id: 'g1', rank: '2/20' }], portraitGpa: 3.9 }),
    'campus-bus-v1': JSON.stringify({ trips: [{ route: '友谊到长安', time: '12:00', remaining: 0 }] }),
    'campus-balance-v1:electricity': JSON.stringify({ value: 0 }),
    'campus-balance-v1:network': JSON.stringify({ value: -1 }),
    'electricity-threshold-v1': 0,
    'startup-page-v1': 'agenda',
  }
  const stored = Object.freeze(original)
  const result = readLegacyHarmonySnapshot({ getStorageSync: key => stored[key] ?? '' })
  assert.deepEqual(result.preferences, {
    startupTab: 'matters', darkMode: true, themeColor: '#123456', electricityThreshold: 0,
  })
  assert.equal(result.semesters[0].customDates, true)
  assert.equal(result.exams[0].id, 'exam-1')
  assert.equal(result.events[0].id, 'event-1')
  assert.equal(result.gradeRanks.g1, '2/20')
  assert.equal(result.profile.gpa, 3.9)
  assert.equal(result.bus.trips[0].departTime, '12:00')
  assert.equal(result.bus.routes[0].objId, result.bus.trips[0].routeId)
  assert.equal(result.electricity.balance, 0)
  assert.equal(result.networkFee.balance, -1)
  assert.deepEqual(pendingReminders({ ...result, preferences: { mattersEnabled: true } }, Date.now()), [])
})

test('a fresh installation has no old HarmonyOS snapshot', () => {
  assert.equal(readLegacyHarmonySnapshot({ getStorageSync: () => '' }), undefined)
})
