export interface BusTrip {
  id: string
  route: string
  date: string
  time: string
  remaining: number | null
  open: boolean
  note: string
}

export interface BusReservation {
  id: string
  route: string
  date: string
  time: string
  status: string
}

export interface BusSync {
  owner: string
  trips: BusTrip[] | null
  reservations: BusReservation[] | null
}

export interface BusSnapshot {
  owner: string
  trips: BusTrip[]
  reservations: BusReservation[]
  updatedAt: string
}

function validItem(row: BusTrip | BusReservation): boolean {
  return !!row && typeof row.id === 'string' && !!row.id && typeof row.route === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(row.date) && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(row.time)
}

export function parseBusSync(payload: unknown): BusSync {
  const value = payload as BusSync | null
  if (!value || typeof value.owner !== 'string' || !/^[a-f0-9]{64}$/.test(value.owner)) {
    throw new Error('校车账号状态无效。')
  }
  const trips = Array.isArray(value.trips) && value.trips.every(row => validItem(row) &&
    (row.remaining === null || Number.isInteger(row.remaining) && row.remaining >= 0)
    && typeof row.note === 'string' && typeof row.open === 'boolean') ? value.trips : null
  const reservations = Array.isArray(value.reservations) && value.reservations.every(row =>
    validItem(row) && typeof row.status === 'string') ? value.reservations : null
  return { owner: value.owner, trips, reservations }
}

export function mergeBusSync(previous: BusSnapshot | undefined, next: BusSync, updatedAt: string): BusSnapshot {
  const sameOwner = previous?.owner === next.owner ? previous : undefined
  return { owner: next.owner, trips: next.trips ?? sameOwner?.trips ?? [],
    reservations: next.reservations ?? sameOwner?.reservations ?? [], updatedAt }
}

const busKey = 'campus-bus-v1'
export function loadBusSnapshot(): BusSnapshot | undefined {
  const raw = uni.getStorageSync(busKey)
  if (typeof raw !== 'string' || !raw) return
  try {
    const data = JSON.parse(raw)
    const valid = parseBusSync(data)
    if (valid.trips && valid.reservations && typeof data.updatedAt === 'string') {
      return { owner: valid.owner, trips: valid.trips, reservations: valid.reservations, updatedAt: data.updatedAt }
    }
  } catch { /* Invalid cache is treated as missing. */ }
}

export function saveBusSnapshot(snapshot: BusSnapshot) {
  uni.setStorageSync(busKey, JSON.stringify(snapshot))
}

export function clearBusSnapshot() {
  uni.removeStorageSync(busKey)
}
