import assert from 'node:assert/strict'
import { webcrypto } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { mergeBusSync, parseBusSync } from '../src/model/campus-bus.ts'

test('collects commuter trips and deduplicates personal reservations without exporting identity', async () => {
  const script = await readFile(new URL('../src/model/portal-bus-page.js', import.meta.url), 'utf8')
  const window = { __aoxiangBusEntryHash: '#/schoolBusBookingHome?NO=test-student-identity' }
  const requests = []
  const appointment = { YYDH: 'order-private', XLMC: '长安 → 友谊', CCRQ: '2026/12/15', FCSJ: '8:00', YYZT: '待核验' }
  const context = { window, location: { origin: 'https://hq-bus.nwpu.edu.cn', pathname: '/h5/', hash: '#/myAppointment' },
    document: { querySelector: () => ({}) }, URLSearchParams, AbortController, setTimeout,
    clearTimeout, TextEncoder, crypto: webcrypto,
    async fetch(path, options) {
      assert.equal(options.method, 'POST')
      assert.equal(options.credentials, 'same-origin')
      assert.equal(options.redirect, 'error')
      assert.equal(options.headers['x-cas-token'], undefined)
      assert.equal(options.body.get('no'), 'test-student-identity')
      requests.push(path)
      const data = path.endsWith('GetMyAppointment') ? { list: [appointment] }
        : path.endsWith('GetRouteByType') ? { filteredBusRoutes: [{ Objid: 'route', Name: '长安 → 友谊' }] }
          : [{ objId: 'scheduled', fcsj: '8:15', kyyrs: 40, yyrs: 35, sfkyy: true }]
      return { ok: true, json: async () => ({ isSuccess: true, data }) }
    },
  }
  const invoke = `(${script})('${'ab'.repeat(16)}')`
  assert.equal(runInNewContext(invoke, { ...context, location: { origin: 'https://example.org' } }), '')
  assert.equal(runInNewContext(invoke, context), '')
  for (let attempt = 0; attempt < 100 && !window.__aoxiangBusResult; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 5))
  }
  assert.ok(!window.__aoxiangBusResult.includes('test-student-identity'))
  assert.ok(!window.__aoxiangBusResult.includes('order-private'))
  const result = parseBusSync(JSON.parse(runInNewContext(invoke, context)))
  assert.equal(result.reservations.length, 1)
  assert.equal(result.reservations[0].date, '2026-12-15')
  assert.deepEqual(result.trips.map(row => [row.time, row.remaining, row.open]), [['08:15', 5, true], ['08:15', 5, true]])
  assert.deepEqual(requests.sort(), ['/api/GetIcon', '/api/GetMyAppointment', '/api/GetMyAppointment',
    '/api/GetReserveInfoList', '/api/GetReserveInfoList', '/api/GetRouteByType'])
})

test('preserves failed sections only for the same bus account and accepts successful empty sections', () => {
  const owner = 'a'.repeat(64)
  const reservations = [{ id: 'r', route: '长安 → 友谊', date: '2026-12-15', time: '08:00', status: '待核验' }]
  const previous = mergeBusSync(undefined, { owner, trips: [], reservations }, 'first')
  assert.deepEqual(mergeBusSync(previous, { owner, trips: [], reservations: null }, 'second').reservations, reservations)
  assert.deepEqual(mergeBusSync(previous, { owner, trips: null, reservations: [] }, 'second').reservations, [])
  assert.deepEqual(mergeBusSync(previous, { owner: 'b'.repeat(64), trips: [], reservations: null }, 'second').reservations, [])
})

test('rejects stale storage and reports a rejected identity from the official handoff', async () => {
  const script = await readFile(new URL('../src/model/portal-bus-page.js', import.meta.url), 'utf8')
  const window = {}
  const requests = []
  const location = { origin: 'https://hq-bus.nwpu.edu.cn', pathname: '/h5/', hash: '#/myAppointment?NO=stale' }
  const context = { window, location, document: { querySelector: () => ({}) },
    localStorage: { getItem: () => 'expired-site-id' },
    URLSearchParams, AbortController, setTimeout,
    clearTimeout, TextEncoder, crypto: webcrypto,
    async fetch(path, options) {
      const id = options.body.get('no')
      requests.push([path, id])
      return { ok: true, json: async () => ({ isSuccess: false, data: { msg: '未找到该用户' } }) }
    },
  }
  const invoke = `(${script})('${'cd'.repeat(16)}')`
  assert.equal(runInNewContext(invoke, context), '')
  assert.deepEqual(requests, [])
  location.hash = '#/schoolBusBookingHome?NO=service-id'
  assert.equal(runInNewContext(invoke, context), '')
  for (let attempt = 0; attempt < 100 && !window.__aoxiangBusResult; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 5))
  }
  const result = JSON.parse(runInNewContext(invoke, context))
  assert.deepEqual(result, { ok: false, stage: 'account' })
  assert.deepEqual(requests, [['/api/GetIcon', 'service-id']])
  assert.ok(!window.__aoxiangBusResult.includes('service-id'))
})
