/* Polls in the authenticated bus page and only calls read-only query endpoints. */
function readCampusBus(installation) {
  if (location.origin !== 'https://hq-bus.nwpu.edu.cn' || !/^\/h5(?:\/|$)/.test(location.pathname)) return ''
  if (window.__aoxiangBusResult) return window.__aoxiangBusResult
  const identity = localStorage.getItem('NO')?.trim()
  if (!identity || !/^[a-f0-9]{32}$/.test(installation) || window.__aoxiangBusReading) return ''
  window.__aoxiangBusReading = true

  async function post(path, fields) {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 8000)
    try {
      const response = await fetch(path, {
        method: 'POST', mode: 'same-origin', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: new URLSearchParams({ ...fields, no: identity }), signal: ctrl.signal,
      })
      if (!response.ok) throw new Error('Bus query failed')
      const body = await response.json()
      if (body?.isSuccess !== true && body?.isSuccess !== 'true') throw new Error('Bus data unavailable')
      return body.data
    } finally {
      clearTimeout(timer)
    }
  }

  function pick(item, keys) {
    for (const key of keys) {
      const value = item?.[key]
      if ((typeof value === 'string' || typeof value === 'number') && String(value).trim()) return String(value).trim()
    }
    return ''
  }
  function dateText(value) {
    const match = value.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/)
    return match ? `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}` : ''
  }
  function timeText(value) {
    const match = value.match(/(^|\s)(\d{1,2}):([0-5]\d)/)
    return match && Number(match[2]) <= 23 ? `${match[2].padStart(2, '0')}:${match[3]}` : ''
  }
  function count(value) {
    return /^\d+$/.test(String(value ?? '')) ? Number(value) : null
  }

  async function getReservations() {
    const groups = await Promise.all(['待核验', ''].map(status =>
      post('/api/GetMyAppointment', { YYRGH: identity, YYZT: status })))
    const records = new Map()
    for (const group of groups) {
      const items = group?.list ?? group?.List
      if (!Array.isArray(items)) throw new Error('Invalid reservations')
      for (const row of items) {
        const date = dateText(pick(row, ['ccrq', 'CCRQ', 'yyrq', 'YYRQ', 'date', 'Date']))
        const time = timeText(pick(row, ['fcsj', 'FCSJ', 'sjd', 'SJD', 'time', 'Time']))
        if (!date || !time) throw new Error('Invalid reservation time')
        const route = pick(row, ['xlmc', 'XLMC', 'routeName', 'lineName', 'Name', 'name'])
        const order = pick(row, ['yydh', 'YYDH', 'orderNo', 'OrderNo', 'yybh'])
        const key = order || JSON.stringify([date, time, route])
        records.set(key, { date, time, route, status: pick(row, ['yyzt', 'YYZT', 'status', 'Status']) })
      }
    }
    return [...records.values()].map((row, index) => ({ ...row, id: JSON.stringify([row.date, row.time, row.route, index]) }))
  }

  async function getTrips() {
    const data = await post('/api/GetRouteByType', { type: '通勤车' })
    const routes = data?.filteredBusRoutes
    if (!Array.isArray(routes) || routes.length > 12) throw new Error('Unexpected commuter routes')
    const today = new Date(Date.now() + 8 * 3600000)
    const dates = [today, new Date(today.getTime() + 86400000)].map(day => day.toISOString().slice(0, 10))
    const trips = []
    for (const route of routes) {
      const id = pick(route, ['Objid', 'objId', 'ObjId'])
      const name = pick(route, ['Name', 'name'])
      if (!id || !name) throw new Error('Invalid route')
      const groups = await Promise.all(dates.map(async date => {
        const rq = date.split('-').map(Number).join('/')
        const rows = await post('/api/GetReserveInfoList', { rq, xllx: '通勤车', xlId: id, gh: identity })
        if (!Array.isArray(rows)) throw new Error('Invalid trips')
        return rows.map((item, index) => {
          const time = timeText(pick(item, ['fcsj', 'FCSJ']))
          if (!time) throw new Error('Invalid trip time')
          const capacity = count(item.kyyrs)
          const booked = count(item.yyrs)
          return { id: `${id}:${date}:${pick(item, ['objId', 'Objid']) || index}`, route: name, date, time,
            remaining: capacity !== null && booked !== null ? Math.max(0, capacity - booked) : null,
            open: item.sfkyy === true || item.sfkyy === 'true', note: pick(item, ['bcms', 'BCMS', 'yyjzxx', 'YYJZXX']) }
        })
      }))
      trips.push(...groups.flat())
    }
    return trips
  }

  void (async () => {
    try {
      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(installation + ':' + identity))
      const owner = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
      const [trips, reservations] = await Promise.all([getTrips().catch(() => null), getReservations().catch(() => null)])
      const result = JSON.stringify({ ok: true, owner, trips, reservations })
      window.__aoxiangBusResult = new TextEncoder().encode(result).length <= 1200000 ? result : '{"ok":false}'
    } catch {
      window.__aoxiangBusResult = '{"ok":false}'
    }
  })()
  return ''
}
