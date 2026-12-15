/* Executed inside the authenticated JWXT WebView. The app supplies a one-use reply URL. */
async function collectTimetable(replyUrl, today) {
  if (location.origin !== 'https://jwxt.nwpu.edu.cn' || !location.pathname.startsWith('/student/')) return

  function deliver(result) {
    const json = JSON.stringify(result)
    const bytes = new TextEncoder().encode(json)
    if (bytes.length > 1200000) return deliver({ ok: false })
    if (replyUrl === null) {
      window.__aoxiangPortalResult = json
      return
    }
    const data = btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''))
      .replace(/\+/g, '-').replace(/\//g, '_')
    const size = 1000
    const count = Math.ceil(data.length / size)
    if (count > 2000) return deliver({ ok: false })
    window.__aoxiangReadChunk = index => {
      if (Number.isInteger(index) && index >= 0 && index < count) {
        location.href = `${replyUrl}/${index}/${count}/${data.slice(index * size, (index + 1) * size)}`
      }
    }
    window.__aoxiangReadChunk(0)
  }

  async function request(path, json = false) {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 10000)
    try {
      const response = await fetch(path, { mode: 'same-origin', credentials: 'same-origin', cache: 'no-store',
        headers: json ? { Accept: 'application/json' } : undefined, signal: controller.signal })
      if (!response.ok) throw new Error('JWXT request failed')
      return json ? await response.json() : await response.text()
    } finally {
      clearTimeout(timeout)
    }
  }

  function datesFor(semester, activities) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(semester.startDate ?? '')) throw new Error('Missing semester start date')
    if (/^\d{4}-\d{2}-\d{2}$/.test(semester.endDate ?? '')) return semester.endDate
    const start = Date.parse(semester.startDate)
    let offset = 13
    for (const activity of activities) {
      const weekday = Number(activity?.weekday)
      if (!(weekday >= 1 && weekday <= 7) || !Array.isArray(activity.weekIndexes)) continue
      for (const week of activity.weekIndexes) {
        if (week >= 1 && week <= 53) offset = Math.max(offset, (Number(week) - 1) * 7 + weekday - 1)
      }
    }
    return new Date(start + offset * 86400000).toISOString().slice(0, 10)
  }

  function examRowsFrom(html) {
    const page = new DOMParser().parseFromString(html, 'text/html')
    const table = page.querySelector('#exams')
    if (!table) return null
    const rows = []
    for (const row of table.querySelectorAll('tbody tr')) {
      const time = row.querySelector('.time')
      if (!time && row.querySelectorAll('td').length <= 1) continue
      const match = time?.textContent?.trim().match(/(\d{4}-\d{2}-\d{2})\s+(\d{1,2}:\d{2})\s*~\s*(\d{1,2}:\d{2})/)
      const nameCell = row.querySelector('td:nth-child(2)')
      const name = nameCell?.querySelector('span')?.textContent?.trim()
      if (!match || !name) return null
      const location = Array.from(time.parentElement?.querySelectorAll('div:not(.time) span') ?? [],
        part => part.textContent?.trim() ?? '').filter(Boolean).join(' ')
      rows.push({ name, date: match[1], startTime: match[2], endTime: match[3], location,
        type: nameCell.querySelector('.tag-span')?.textContent?.trim() ?? '' })
    }
    return rows
  }

  try {
    const html = await request('/student/for-std/course-table')
    const list = html.match(/(?:var|const|let)\s+semesters\s*=\s*JSON\.parse\(\s*'([\s\S]*?)'\s*\)/)
    if (!list) throw new Error('Missing semester list')
    const encoded = JSON.parse('"' + list[1].replace(/\\'/g, "'") + '"')
    const semesters = JSON.parse(encoded)
      .filter(value => value?.id && /^\d{4}-\d{2}-\d{2}$/.test(value.startDate ?? ''))
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
    if (!semesters.length) throw new Error('Empty semester list')
    let chosen = semesters.findIndex(value => value.startDate <= today && (!value.endDate || today <= value.endDate))
    if (chosen < 0) chosen = semesters.findIndex(value => value.startDate > today)
    if (chosen < 0) chosen = semesters.length - 1

    const hidden = html.match(/id=["']studentId["'][^>]*value=["']([^"']+)["']/i)
      || html.match(/value=["']([^"']+)["'][^>]*id=["']studentId["']/i)
    const variable = html.match(/(?:var|const|let)\s+studentId\s*=\s*["']?([^;"'\s]+)["']?\s*;/)
    let student = hidden?.[1] || variable?.[1] || document.querySelector('#studentId')?.value || window.studentId
    if (!student) student = (await request('/student/for-std/student-portrait/getStdInfo', true))?.student?.id
    if (!student) throw new Error('No authenticated student')

    let semester
    let rows
    for (;;) {
      if (chosen >= semesters.length) throw new Error('No semester')
      semester = semesters[chosen]
      const id = encodeURIComponent(semester.id)
      try {
        const details = await request(`/student/ws/semester/get/${id}`, true)
        if (details?.id && details?.startDate) semester = details
      } catch { /* The same-term entry in the semester list is the fallback. */ }
      const table = await request(`/student/for-std/course-table/semester/${id}/print-data/${encodeURIComponent(student)}`, true)
      rows = table?.studentTableVm?.activities ?? table?.activities
      if (!Array.isArray(rows)) throw new Error('Invalid timetable response')
      if (today <= datesFor(semester, rows) || chosen === semesters.length - 1) break
      chosen++
    }

    const { id, code, nameZh, name, startDate, endDate } = semester
    const activities = rows.map(row => row && ({
      courseName: row.courseName, courseCode: row.courseCode, weekday: row.weekday,
      startUnit: row.startUnit, endUnit: row.endUnit, weekIndexes: row.weekIndexes,
      campus: row.campus, building: row.building, room: row.room, credits: row.credits,
      teachers: Array.isArray(row.teachers) ? row.teachers.map(teacher => typeof teacher === 'object' && teacher
        ? { nameZh: teacher.nameZh, name: teacher.name, teacherName: teacher.teacherName } : teacher) : [],
    }))
    let examRows = null
    try {
      examRows = examRowsFrom(await request(`/student/for-std/exam-arrange/info/${encodeURIComponent(student)}`))
    } catch { /* A failed exam request leaves the previous exam cache in place. */ }
    deliver({ ok: true, semester: { id, code, nameZh, name, startDate, endDate }, activities, examRows })
  } catch {
    deliver({ ok: false })
  }
}
