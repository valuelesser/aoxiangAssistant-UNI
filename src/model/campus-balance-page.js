/* Each collector runs in its own official campus service page. */
function readCampusBalance(service) {
  const electricity = service === 'electricity'
  if (location.origin !== (electricity ? 'https://yktapp.nwpu.edu.cn' : 'https://zizhu.nwpu.edu.cn:8900')) return ''

  function amount(value, unit) {
    const normalized = String(value ?? '').trim().replace(/,/g, '')
    const match = normalized.match(new RegExp('^[-−]?\\d+(?:\\.\\d+)?(?:\\s*' + unit + ')?$'))
    return match ? Number(normalized.replace('−', '-').replace(new RegExp(unit + '$'), '').trim()) : null
  }
  function result(value) {
    return JSON.stringify({ ok: true, value })
  }

  if (electricity) {
    if (/^\/plat(?:[/?#]|$)/.test(location.pathname) && !/\/login(?:[/?#]|$)/.test(location.pathname)) {
      const token = new URL(location.href).searchParams.get('synjones-auth') || sessionStorage.getItem('access_token')
      if (token && !window.__aoxiangOpenedElectricity) {
        window.__aoxiangOpenedElectricity = true
        const target = new URL('/jfdt/charge/feeitem/toAppitem', location.origin)
        target.search = new URLSearchParams({ feeitemid: '182', 'synjones-auth': token, appId: '36', loginFrom: 'h5', type: 'app' })
        location.replace(target.href)
      }
      return ''
    }
    if (!location.pathname.startsWith('/jfdt/')) return ''
    const queue = [document.querySelector('#app')?.__vue__]
    const visited = new Set()
    while (queue.length && visited.size < 100) {
      const component = queue.shift()
      if (!component || visited.has(component)) continue
      visited.add(component)
      for (const info of [component.aboutEleric?.electricInfo, component.$data?.aboutEleric?.electricInfo,
        component.electricInfo, component.$data?.electricInfo]) {
        const fields = info?.map?.showData ?? info
        for (const key of ['当前剩余电量', '剩余电量', '电费余额', '剩余电费']) {
          const value = amount(fields?.[key], '(?:度|kWh)')
          if (value !== null && value >= 0 && value < 100000) return result(value)
        }
      }
      queue.push(...(component.$children ?? []))
    }
    const match = (document.body?.innerText ?? '').match(/(?:当前剩余电量|剩余电量)\s*[：:]?\s*(\d+(?:\.\d+)?)\s*(?:度|kWh)/)
    return match && Number(match[1]) < 100000 ? result(Number(match[1])) : ''
  }

  if (location.pathname.replace(/\/$/, '') !== '/home') return ''
  const documents = [document]
  for (const page of documents) {
    if (documents.length > 12) break
    for (const frame of page.querySelectorAll('iframe')) {
      try {
        if (frame.contentDocument && !documents.includes(frame.contentDocument)) documents.push(frame.contentDocument)
      } catch { /* Cross-origin frames are not part of the account page. */ }
    }
  }
  for (const page of documents) {
    if (page.querySelector('input[type="password"]')) continue
    const text = (page.body?.innerText ?? '')
    const match = text.match(/(?:账户总余额|帐户总余额|账户余额|帐户余额|账户金额|可用余额|剩余金额)\s*[：:]?\s*[¥￥]?\s*([-−]?\d[\d,]*(?:\.\d+)?)\s*(?:元|CNY)?/)
    const value = amount(match?.[1], '(?:元|CNY)')
    if (value !== null && Math.abs(value) < 1000000) return result(value)
  }
  return ''
}
