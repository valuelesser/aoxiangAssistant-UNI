export type BalanceService = 'electricity' | 'network'
export interface BalanceSnapshot {
  value: number
  updatedAt: string
}

export const balanceServices = [
  { id: 'electricity', name: '宿舍电量', unit: '度' },
  { id: 'network', name: '校园网费', unit: '元' },
] as const

export function validBalance(service: BalanceService, value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) &&
    (service === 'electricity' ? value >= 0 && value < 100000 : Math.abs(value) < 1000000)
}

export function electricitySettling(now = new Date()): boolean {
  // The campus settlement window is 00:00–01:00 in China Standard Time.
  return new Date(now.getTime() + 8 * 3600000).getUTCHours() === 0
}

const prefix = 'campus-balance-v1:'
const thresholdKey = 'electricity-threshold-v1'

export function readBalance(service: BalanceService): BalanceSnapshot | undefined {
  const raw = uni.getStorageSync(prefix + service)
  if (typeof raw !== 'string' || !raw) return
  try {
    const data = JSON.parse(raw)
    if (validBalance(service, data?.value) && typeof data.updatedAt === 'string') return data
  } catch { /* Invalid cache is treated as missing. */ }
}

export function saveBalance(service: BalanceService, value: number): BalanceSnapshot {
  if (!validBalance(service, value)) throw new Error('校方返回的余额格式无效。')
  const data = { value, updatedAt: new Date().toISOString() }
  uni.setStorageSync(prefix + service, JSON.stringify(data))
  return data
}

export function clearBalances() {
  for (const service of balanceServices) uni.removeStorageSync(prefix + service.id)
}

export function readThreshold(): number {
  const value = uni.getStorageSync(thresholdKey)
  return validBalance('electricity', value) ? value : 10
}

export function saveThreshold(value: number) {
  if (!validBalance('electricity', value)) throw new Error('请输入有效的电量提醒阈值。')
  uni.setStorageSync(thresholdKey, value)
}
