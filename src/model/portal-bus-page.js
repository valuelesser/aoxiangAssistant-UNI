/* Polls in the authenticated bus page and only calls read-only query endpoints. */
function readCampusBus(installation, verifiedAccount = '', unifiedToken = '') {
  if (location.origin !== 'https://hq-bus.nwpu.edu.cn' || !/^\/h5(?:\/|$)/.test(location.pathname)) return ''
  if (window.__aoxiangBusResult) return window.__aoxiangBusResult
  let websiteAccount = ''
  try { websiteAccount = localStorage.getItem('NO')?.trim() || '' } catch { /* Use the verified account if available. */ }
  let identity = websiteAccount || verifiedAccount
  if (!identity) {
    window.__aoxiangBusStage = 'waiting-identity'
    if (/未找到(?:该)?用户|用户不存在|工号不存在|账号不存在/.test(document.body?.innerText ?? '')) {
      return '{"ok":false,"stage":"account"}'
    }
    return ''
  }
  if (!/^[a-f0-9]{32}$/.test(installation) || window.__aoxiangBusReading) return ''
  window.__aoxiangBusReading = true
  window.__aoxiangBusStage = 'querying'
  let failure = ''

  async function post(path, fields) {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 8000)
    try {
      const headers = { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }
      if (unifiedToken) headers['x-cas-token'] = unifiedToken
      const response = await fetch(path, {
        method: 'POST', mode: 'same-origin', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
        headers,
        body: new URLSearchParams({ ...fields, no: identity }), signal: ctrl.signal,
      })
      if (!response.ok) {
        if ([401, 403, 412].includes(response.status)) failure = 'session'
        throw new Error('Bus query failed')
      }
      const body = await response.json()
      if (String(body?.isSuccess).toLowerCase() !== 'true') {
        const message = [body?.message, body?.msg, body?.Message, body?.Msg, body?.error, body?.data?.message,
          body?.data?.msg, typeof body?.data === 'string' ? body.data : ''].filter(Boolean).join(' ')
        if (/用户不存在|工号不存在|未找到(?:该)?用户|账号不存在/.test(message)) {
          failure = 'account'
          throw new Error('unknown-account')
        }
        throw new Error('Bus data unavailable')
      }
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
    const match = value.match(/(?:^|[^\d])(\d{1,2})[:：]([0-5]\d)/)
    return match && Number(match[1]) <= 23 ? `${match[1].padStart(2, '0')}:${match[2]}` : ''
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
      try {
        await post('/api/GetIcon', { GH: identity })
      } catch (error) {
        if (error instanceof Error && error.message === 'unknown-account' && verifiedAccount && identity !== verifiedAccount) {
          identity = verifiedAccount
          failure = ''
        }
      }
      const query = () => Promise.all([getTrips().catch(() => null), getReservations().catch(() => null)])
      let [trips, reservations] = await query()
      if (!trips && !reservations && failure === 'account' && verifiedAccount && identity !== verifiedAccount) {
        identity = verifiedAccount
        failure = ''
        const retried = await query()
        trips = retried[0]
        reservations = retried[1]
      }
      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(installation + ':' + identity))
      const owner = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
      if (verifiedAccount && (trips || reservations)) {
        try { localStorage.setItem('aoxiang.bus-confirmed:' + verifiedAccount, identity) } catch { /* Snapshot is still usable. */ }
      }
      const result = !trips && !reservations && failure ? JSON.stringify({ ok: false, stage: failure })
        : JSON.stringify({ ok: true, owner, trips, reservations })
      window.__aoxiangBusResult = new TextEncoder().encode(result).length <= 1200000 ? result : '{"ok":false}'
    } catch {
      window.__aoxiangBusResult = '{"ok":false}'
    }
  })()
  return ''
}
