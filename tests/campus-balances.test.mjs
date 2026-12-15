import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { clearBalances, electricitySettling, readBalance, saveBalance } from '../src/model/campus-balances.ts'

const source = await readFile(new URL('../src/model/campus-balance-page.js', import.meta.url), 'utf8')

test('campus settlement is 00:00–01:00 China time and independently stored totals retain zero and debt', () => {
  assert.equal(electricitySettling(new Date('2026-12-15T16:59:00Z')), true)
  assert.equal(electricitySettling(new Date('2026-12-15T17:00:00Z')), false)
  const storage = new Map()
  globalThis.uni = { setStorageSync: (key, value) => storage.set(key, value),
    getStorageSync: key => storage.get(key), removeStorageSync: key => storage.delete(key) }
  try {
    saveBalance('electricity', 0)
    saveBalance('network', -2.5)
    assert.throws(() => saveBalance('electricity', -2))
    assert.equal(readBalance('electricity').value, 0)
    assert.equal(readBalance('network').value, -2.5)
    clearBalances()
    assert.equal(readBalance('network'), undefined)
  } finally {
    delete globalThis.uni
  }
})

test('reads electricity from displayed card state and ignores unrelated origins', () => {
  const location = { origin: 'https://yktapp.nwpu.edu.cn', pathname: '/jfdt/charge/feeitem/toAppitem' }
  const root = { $children: [{ $data: { aboutEleric: { electricInfo: { 当前剩余电量: '8.60 度' } } } }] }
  const document = { querySelector: () => ({ __vue__: root }) }
  assert.deepEqual(JSON.parse(runInNewContext(`(${source})('electricity')`, { document, location })),
    { ok: true, value: 8.6 })
  location.origin = 'https://example.org'
  assert.equal(runInNewContext(`(${source})('electricity')`, { document, location }), '')
})

test('reads negative network balance from a visible account frame and skips password forms', () => {
  const location = { origin: 'https://zizhu.nwpu.edu.cn:8900', pathname: '/home' }
  const frame = { body: { innerText: '账户总余额：￥-2.50 元' }, querySelector: () => null, querySelectorAll: () => [] }
  const document = { querySelector: () => null, querySelectorAll: () => [{ contentDocument: frame }] }
  assert.deepEqual(JSON.parse(runInNewContext(`(${source})('network')`, { document, location })),
    { ok: true, value: -2.5 })
  frame.querySelector = () => ({})
  assert.equal(runInNewContext(`(${source})('network')`, { document, location }), '')
})
