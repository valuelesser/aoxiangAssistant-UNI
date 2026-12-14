import { readScheduleBackup, writeScheduleBackup } from './schedule'
import type { ScheduleBackup } from './schedule'

const storageKey = 'schedule-backup-v1'

export function loadSchedule(): ScheduleBackup | undefined {
  const saved = uni.getStorageSync(storageKey)
  return typeof saved === 'string' && saved ? readScheduleBackup(saved, true) : undefined
}

export function persistSchedule(backup: ScheduleBackup) {
  uni.setStorageSync(storageKey, writeScheduleBackup(backup))
}
