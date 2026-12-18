import assert from 'node:assert/strict'
import test from 'node:test'
import { checklistReminderKey, pendingReminders, reconcileReminders } from '../src/services/reminders.js'

function scheduler() {
  const values = new Map()
  const published = []
  const cancelled = []
  const storage = {
    getStorageSync: key => values.get(key),
    setStorageSync: (key, value) => values.set(key, structuredClone(value)),
  }
  async function command(action, value) {
    if (action === 'cancel') {
      cancelled.push(value)
    } else {
      published.push(JSON.parse(value))
      return String(published.length)
    }
  }
  return {
    published, cancelled, storage,
    reconcile(state, now, includeManualEvents = false) {
      return reconcileReminders(pendingReminders(state, now, includeManualEvents), now, storage, command,
        () => assert.fail('No foreground notification expected'))
    },
  }
}

test('changing the lead time after a checklist reminder registers the new time once', async () => {
  const list = { id:'checklist', title:'交材料', deadline:'2026-12-19T12:00', reminderMinutes:60, items:[] }
  const state = { preferences:{ mattersEnabled:true }, checklists:[list] }
  const queue = scheduler()
  const first = Date.parse('2026-12-19T11:00')
  const updated = Date.parse('2026-12-19T11:30')
  await queue.reconcile(state, first - 60000)
  await queue.reconcile(state, first + 60000)
  list.reminderMinutes = 30
  await queue.reconcile(state, first + 60000)
  await queue.reconcile(state, first + 120000)
  await queue.reconcile(state, updated + 60000)
  assert.deepEqual(queue.published.map(item => item.at), [first, updated])
  assert.equal(queue.storage.getStorageSync(checklistReminderKey(list)), updated)
})

test('a legacy boolean suppresses a past checklist reminder but allows a new future time', async () => {
  const list = { id:'legacy', title:'交材料', deadline:'2026-12-19T12:00', reminderMinutes:60, items:[] }
  const state = { preferences:{ mattersEnabled:true }, checklists:[list] }
  const queue = scheduler()
  const now = Date.parse('2026-12-19T11:01')
  queue.storage.setStorageSync(checklistReminderKey(list), true)
  await queue.reconcile(state, now)
  list.reminderMinutes = 30
  await queue.reconcile(state, now)
  assert.deepEqual(queue.published.map(item => item.at), [Date.parse('2026-12-19T11:30')])
})

test('manual event reminders cover remaining weeks and are replaced or cancelled after edits', async () => {
  const event = { id:'weekly', title:'讲座', date:'2026-12-19', startTime:'10:00', weekly:true, repeatWeeks:3, reminderMinutes:15 }
  const legacy = { id:'legacy', title:'旧日程', date:'2026-12-26', startTime:'16:00' }
  const state = { preferences:{ mattersEnabled:true }, checklists:[], events:[event, legacy] }
  const now = Date.parse('2026-12-20T10:00')
  const queue = scheduler()
  assert.deepEqual(pendingReminders(state, now), [])
  await queue.reconcile(state, now, true)
  assert.deepEqual(queue.published.map(item => item.at), [
    Date.parse('2026-12-26T09:45'), Date.parse('2027-01-02T09:45'),
  ])
  event.startTime = '11:30'
  event.repeatWeeks = 2
  await queue.reconcile(state, now, true)
  assert.deepEqual(queue.cancelled, ['1', '2'])
  assert.equal(queue.published.at(-1).at, Date.parse('2026-12-26T11:15'))
  assert.equal(queue.published.at(-1).title, '日程提醒')
  state.events = [legacy]
  await queue.reconcile(state, now, true)
  assert.deepEqual(queue.cancelled, ['1', '2', '3'])
})
