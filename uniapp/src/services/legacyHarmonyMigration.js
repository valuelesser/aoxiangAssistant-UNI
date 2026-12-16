function read(storage, key) {
  try {
    const value = storage.getStorageSync(key)
    return typeof value === 'string' && value ? JSON.parse(value) : value || undefined
  } catch {
    return undefined
  }
}

const rows = value => Array.isArray(value) ? value : []
const timestamp = value => Date.parse(value) || 0

export function readLegacyHarmonySnapshot(storage) {
  const schedule = read(storage, 'schedule-backup-v1')
  const agenda = read(storage, 'local-agenda-v1')
  const gradebook = read(storage, 'education-gradebook-v1')
  const bus = read(storage, 'campus-bus-v1')
  const electricity = read(storage, 'campus-balance-v1:electricity')
  const network = read(storage, 'campus-balance-v1:network')
  const threshold = storage.getStorageSync('electricity-threshold-v1')
  const startup = storage.getStorageSync('startup-page-v1')
  if (![schedule, agenda, gradebook, bus, electricity, network, threshold, startup].some(
    value => value !== undefined && value !== ''
  )) return undefined

  const routes = new Map()
  const trips = rows(bus?.trips).map(row => {
    if (!routes.has(row.route)) routes.set(row.route, { objId: row.route, name: row.route })
    return { ...row, routeId: row.route, routeName: row.route, departTime: row.time, hint: row.note }
  })
  const reservations = rows(bus?.reservations).map(row => ({
    ...row, routeName: row.route, departTime: row.time,
  }))
  const settings = schedule?.settings ?? {}
  const preferences = {
    startupTab: ({ index: 'schedule', agenda: 'matters' })[startup] || startup || 'home',
  }
  if (typeof settings.darkMode === 'boolean') preferences.darkMode = settings.darkMode
  if (settings.themeColor) preferences.themeColor = settings.themeColor
  if (typeof threshold === 'number' && Number.isFinite(threshold)) preferences.electricityThreshold = threshold

  return {
    preferences,
    courses: rows(schedule?.courses),
    semesters: rows(settings.semesters).map(row => ({
      ...row, customDates: String(row.id).startsWith('semester-'),
    })),
    exams: rows(schedule?.exams),
    events: rows(agenda?.events),
    checklists: rows(agenda?.checklists),
    grades: rows(gradebook?.grades),
    gradeRanks: Object.fromEntries(rows(gradebook?.grades).filter(row => row.rank).map(row => [row.id, row.rank])),
    profile: { gpa: gradebook?.portraitGpa ?? null, gradeOwner: gradebook?.owner },
    bus: { trips, reservations, routes: [...routes.values()], updatedAt: bus?.updatedAt ?? '', owner: bus?.owner },
    electricity: { balance: electricity?.value ?? null, updatedAt: electricity?.updatedAt ?? '' },
    networkFee: { balance: network?.value ?? null, updatedAt: network?.updatedAt ?? '' },
    sync: {
      grades: timestamp(gradebook?.updatedAt), electricity: timestamp(electricity?.updatedAt),
      networkFee: timestamp(network?.updatedAt), bus: timestamp(bus?.updatedAt),
    },
  }
}
