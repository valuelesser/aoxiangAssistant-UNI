import { maxBackupSize, readScheduleBackup, writeScheduleBackup } from './schedule'
import type { ScheduleBackup } from './schedule'
import { readStoredExams } from './exams'
import type { Exam } from './exams'
import { strToU8 } from 'fflate'

const storageKey = 'schedule-backup-v1'

export function loadSchedule(): ScheduleBackup | undefined {
  const saved = uni.getStorageSync(storageKey)
  return typeof saved === 'string' && saved ? readScheduleBackup(saved, true) : undefined
}

export function loadExams(): Exam[] {
  const saved = uni.getStorageSync(storageKey)
  return typeof saved === 'string' && saved ? readStoredExams(JSON.parse(saved).exams) : []
}

export function persistSchedule(backup: ScheduleBackup, exams?: Exam[]) {
  let cache = exams
  if (cache === undefined) {
    try { cache = loadExams() } catch { cache = [] }
  }
  const text = cache.length ? JSON.stringify({ ...backup, exams: cache }) : writeScheduleBackup(backup)
  if (strToU8(text).length > maxBackupSize) throw new Error('本地课表数据超出容量。')
  uni.setStorageSync(storageKey, text)
}
