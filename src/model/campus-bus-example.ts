import type { BusSnapshot } from './campus-bus'

export function exampleBusSnapshot(): BusSnapshot {
  const date = new Date(Date.now() + 32 * 3600000).toISOString().slice(0, 10)
  return { owner: '', updatedAt: '', trips: [
    { id: 'demo-1', route: '长安校区 → 友谊校区', date, time: '08:00', remaining: 4, open: true, note: '东门上车' },
    { id: 'demo-2', route: '友谊校区 → 长安校区', date, time: '17:30', remaining: 0, open: false, note: '' },
  ], reservations: [
    { id: 'demo-3', route: '长安校区 → 友谊校区', date, time: '08:00', status: '待核验' },
  ] }
}
