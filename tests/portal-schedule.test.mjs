import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { campusNavigation, isAuthenticatedPortalPage, PortalReply } from '../src/model/portal-bridge.ts'
import { mergePortalSchedule, parsePortalSchedule } from '../src/model/portal-schedule.ts'
import { emptySchedule } from '../src/model/schedule.ts'

const semester = { id: 40, nameZh: '秋季学期', startDate: '2026-08-31', endDate: '2027-01-17' }
const activity = { courseName: '高等数学', courseCode: 'M1', weekday: 1, startUnit: 2, endUnit: 3,
  weekIndexes: [1, 3, 4], campus: '长安', building: '教西', room: '206', teachers: [{ nameZh: '教师甲' }] }

test('normalizes and deduplicates structured course data and retains the official exam-week boundary', () => {
  const result = parsePortalSchedule({ semester, activities: [activity, activity,
    { ...activity, weekday: 3 }, { ...activity, courseName: '网课' }] })
  assert.equal(result.semester.id, 'jwxt-40')
  assert.equal(result.semester.endDate, '2027-01-17')
  assert.equal(result.semester.weekCount, 20)
  assert.deepEqual(result.courses.map(course => [course.name, course.teacher]), [['高等数学', '教师甲']])
  assert.deepEqual(result.courses[0].timeSlots.map(slot => [slot.dayOfWeek, slot.weekRange, slot.classSections]), [
    [1, '1,3-4', [2, 3]], [3, '1,3-4', [2, 3]],
  ])
  assert.throws(() => parsePortalSchedule({ semester }), /排课列表/)
  assert.throws(() => parsePortalSchedule({ semester, activities: [{ ...activity, startUnit: 0 }] }), /无法识别/)
})

test('sync changes only the source courses of the selected semester, including after a valid empty result', () => {
  const result = parsePortalSchedule({ semester, activities: [activity] })
  const current = mergePortalSchedule(emptySchedule(), result)
  current.settings.themeColor = '#1199AA'
  current.settings.semesters[0].sectionTimes = [{ start: '08:15', end: '09:00' }]
  current.courses.push({ ...result.courses[0], id: 'manual-1', name: '手动课程' })
  const later = mergePortalSchedule(current, parsePortalSchedule({ semester, activities: [] }))
  assert.deepEqual(later.courses.map(course => course.name), ['手动课程'])
  assert.equal(later.settings.themeColor, '#1199AA')
  assert.equal(later.settings.semesters[0].sectionTimes[0].start, '08:15')
  assert.equal(mergePortalSchedule(current, result).courses.length, 2)
})

test('requires a trusted auth origin and the complete ordered reply for this sync', () => {
  const allowed = new RegExp(campusNavigation)
  assert.ok(allowed.test('https://uis.nwpu.edu.cn/login'))
  assert.ok(!allowed.test('https://jwxt.nwpu.edu.cn.example.com/student/'))
  assert.ok(!allowed.test('https://jwxt.nwpu.edu.cn@somewhere.example/student/'))
  assert.ok(!isAuthenticatedPortalPage('https://jwxt.nwpu.edu.cn/student/sso-login?redirect=1'))
  assert.ok(isAuthenticatedPortalPage('https://jwxt.nwpu.edu.cn/student/home'))
  const reply = new PortalReply('fixture')
  assert.equal(reply.accept('https://portal-bridge.invalid/other/0/1/AAAA'), undefined)
  assert.throws(() => reply.accept(`${reply.url}/1/2/BBBB`), /不完整/)
  assert.deepEqual(reply.accept(`${reply.url}/0/2/AAAA`), { next: 1 })
  assert.deepEqual(reply.accept(`${reply.url}/1/2/BBBB`), { payload: 'AAAABBBB' })
})

test('reads the authenticated course-table and print-data pages in the WebView fixture without forwarding identity', async () => {
  const calls = []
  const locations = []
  const location = { origin: 'https://jwxt.nwpu.edu.cn', pathname: '/student/home', set href(url) { locations.push(url) } }
  const window = Object.create(null)
  const source = await readFile(new URL('../src/model/portal-schedule-page.js', import.meta.url), 'utf8')
  const scriptString = JSON.stringify(JSON.stringify([semester])).slice(1, -1)
  const html = `<input id="studentId" value="fixture-identity"><script>var semesters = JSON.parse('${scriptString}');</script>`
  const rows = Array.from({ length: 10 }, (_, index) => ({ ...activity, courseCode: `M${index}` }))
  const examHtml = '<table id="exams"><tbody><tr><td class="time">2027-01-11 9:30~11:30</td><td>高等数学</td></tr></tbody></table>'
  const fixture = new Map([
    ['/student/for-std/course-table', html],
    ['/student/ws/semester/get/40', semester],
    ['/student/for-std/course-table/semester/40/print-data/fixture-identity', { studentTableVm: { activities: rows } }],
    ['/student/for-std/exam-arrange/info/fixture-identity', examHtml],
  ])
  class DOMParser {
    parseFromString(html) {
      assert.equal(html, examHtml)
      const time = { textContent: '2027-01-11 9:30~11:30', parentElement: { querySelectorAll: () => [{ textContent: '长安' }] } }
      const name = { querySelector: selector => ({ textContent: selector === 'span' ? '高等数学' : '期末考试' }) }
      const row = { querySelector: selector => selector === '.time' ? time : name }
      return { querySelector: selector => selector === '#exams' ? { querySelectorAll: () => [row] } : null }
    }
  }
  const context = { location, window, AbortController, TextEncoder, btoa, setTimeout, clearTimeout, DOMParser,
    document: { querySelector: () => null }, fetch: async (path, options) => {
      calls.push(path)
      assert.equal(options.credentials, 'same-origin')
      assert.equal(options.mode, 'same-origin')
      const value = fixture.get(path)
      return { ok: value !== undefined, text: async () => value, json: async () => value }
    } }
  const reply = new PortalReply('fixture')
  await runInNewContext(`(${source})('${reply.url}', '2026-12-15')`, context)
  assert.deepEqual(calls, [...fixture.keys()])
  let message = reply.accept(locations.shift())
  assert.equal(message.next, 1)
  while (message.next !== undefined) {
    window.__aoxiangReadChunk(message.next)
    message = reply.accept(locations.shift())
  }
  const response = Buffer.from(message.payload, 'base64').toString('utf8')
  assert.ok(!response.includes('fixture-identity'))
  const result = parsePortalSchedule(JSON.parse(response))
  assert.equal(result.courses[0].name, '高等数学')
  assert.deepEqual(result.examRows, [{ name: '高等数学', date: '2027-01-11', startTime: '9:30', endTime: '11:30',
    location: '长安', type: '期末考试' }])

  calls.length = 0
  await runInNewContext(`(${source})(null, '2026-12-15')`, context)
  assert.deepEqual(calls, [...fixture.keys()])
  assert.equal(locations.length, 0)
  assert.equal(window.__aoxiangPortalResult, response)

  const untrusted = { ...context, location: { ...location, origin: 'https://example.org' }, window: {} }
  calls.length = 0
  await runInNewContext(`(${source})(null, '2026-12-15')`, untrusted)
  assert.equal(calls.length, 0)
  assert.equal(untrusted.window.__aoxiangPortalResult, undefined)
})

test('uses the live selected timetable after print-data returns 500 and rejects a different term', async () => {
  const source = await readFile(new URL('../src/model/portal-schedule-page.js', import.meta.url), 'utf8')
  const control = { selectize: { items: ['40'] } }
  const header = { textContent: '高等数学', querySelectorAll: () => [] }
  const cell = { classList: ['td-content', '1'], querySelectorAll: () => [], childNodes: [
    { classList: { contains: name => name === 'course-name' }, cloneNode: () => header },
    { textContent: 'M123.01 （1-5周 单）(2-3节) 长安校区 教西206 教师：教师甲' },
  ] }
  const window = { semesters: [semester] }
  const paths = []
  const context = {
    window, location: { origin: 'https://jwxt.nwpu.edu.cn', pathname: '/student/for-std/course-table' },
    document: { documentElement: { outerHTML: '<html></html>' },
      querySelector: selector => selector === '#allSemesters' ? control : null, querySelectorAll: () => [cell] },
    performance: { getEntriesByType: () => [{ name:
      'https://jwxt.nwpu.edu.cn/student/for-std/course-table/semester/40/print-data/fixture-id' }] },
    AbortController, TextEncoder, setTimeout, clearTimeout,
    fetch: async path => {
      paths.push(path)
      return { ok: false, status: 500 }
    },
  }
  await runInNewContext(`(${source})(null, '2026-12-15')`, context)
  const payload = JSON.parse(window.__aoxiangPortalResult)
  assert.equal(payload.ok, true)
  assert.equal(payload.examRows, null)
  assert.deepEqual(parsePortalSchedule(payload).courses.map(course => [course.name, course.timeSlots[0].weekRange]),
    [['高等数学', '1,3,5']])
  assert.equal(paths[1], '/student/for-std/course-table/semester/40/print-data/fixture-id')
  assert.ok(!window.__aoxiangPortalResult.includes('fixture-id'))

  control.selectize.items[0] = '41'
  await runInNewContext(`(${source})(null, '2026-12-15')`, context)
  assert.deepEqual(JSON.parse(window.__aoxiangPortalResult), { ok: false, stage: 'timetable' })
})
