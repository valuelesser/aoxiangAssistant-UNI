/* Runs only in the authenticated JWXT document. */
async function collectGrades(installation) {
  const origin = 'https://jwxt.nwpu.edu.cn'
  const sheet = '/student/for-std/grade/sheet/'
  if (location.origin !== origin || !location.pathname.startsWith('/student/')) return
  function deliver(result) {
    const json = JSON.stringify(result)
    window.__aoxiangPortalResult = new TextEncoder().encode(json).length <= 1200000
      ? json : '{"ok":false,"stage":"size"}'
  }
  async function request(path, json = true) {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 10000)
    try {
      const response = await fetch(path, { credentials: 'same-origin', mode: 'same-origin', cache: 'no-store',
        signal: controller.signal, headers: json ? { Accept: 'application/json' } : undefined })
      if (!response.ok) throw new Error('Grade request failed')
      return json ? await response.json() : await response.text()
    } finally {
      clearTimeout(timeout)
    }
  }
  function semesterRows(html) {
    if (Array.isArray(window.semesters) && window.semesters.length) return window.semesters
    const script = html.match(/(?:var|const|let)\s+semesters\s*=\s*JSON\.parse\(\s*'([\s\S]*?)'\s*\)/)
    return script ? JSON.parse(JSON.parse('"' + script[1].replace(/\\'/g, "'") + '"')) : []
  }
  function number(value) {
    if (value === null || value === undefined || typeof value === 'boolean' || String(value).trim() === '') return null
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  function cleanDetail(value) {
    if (typeof value !== 'string') return ''
    let result = value
    for (let step = 0; step < 2; step++) {
      result = new DOMParser().parseFromString(result.replace(/<br\s*\/?>/gi, ' '), 'text/html').body.textContent ?? ''
    }
    return result.replace(/\s+/g, ' ').trim().slice(0, 2000)
  }
  let stage = 'grade-page'
  try {
    const html = location.pathname.startsWith(sheet) && document.documentElement?.outerHTML
      ? document.documentElement.outerHTML : await request(sheet, false)
    stage = 'grade-terms'
    const seen = new Set()
    const semesters = semesterRows(html).flatMap(row => {
      const id = String(row?.id ?? '')
      if (!id || seen.has(id)) return []
      seen.add(id)
      return [{ id, name: String(row.nameZh || row.name || row.code || id) }]
    }).slice(0, 100)
    if (!semesters.length) throw new Error('No grade terms')
    stage = 'grade-student'
    const hidden = html.match(/id=["']studentId["'][^>]*value=["']([^"']+)["']/i)
      || html.match(/value=["']([^"']+)["'][^>]*id=["']studentId["']/i)
    const variable = html.match(/(?:var|const|let)\s+studentId\s*=\s*["']?([^;"'\s]+)["']?\s*;/)
    const student = document.querySelector('#studentId')?.value || window.studentId || hidden?.[1] || variable?.[1]
      || (await request('/student/for-std/student-portrait/getStdInfo'))?.student?.id
    if (!student || !/^[a-f0-9]{32}$/.test(installation)) throw new Error('No authenticated student')
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(installation + ':' + String(student)))
    const owner = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
    const id = encodeURIComponent(student)
    const portrait = '/student/for-std/student-portrait/'
    const [gpa, ranks] = await Promise.all([
      request(portrait + 'getMyGpa?studentAssoc=' + id).then(value =>
        number(value?.stdGpaRankDto?.gpa ?? value?.gpa)).catch(() => null),
      request(portrait + 'getMyGradesByProgram?studentAssoc=' + id).then(value => value?.courseItemMap).catch(() => null),
    ])
    const terms = []
    for (let offset = 0; offset < semesters.length; offset += 4) {
      const batch = await Promise.all(semesters.slice(offset, offset + 4).map(async term => {
        try {
          const report = await request(sheet + 'info/' + id + '?semester=' + encodeURIComponent(term.id))
          const rows = report?.semesterId2studentGrades?.[term.id]
          if (!Array.isArray(rows)) throw new Error('Invalid grade report')
          const grades = rows.flatMap((row, index) => {
            if (!row || (row.published === false && number(row.gp) === null && number(row.gaGrade) === null)) return []
            const course = row?.course?.nameZh || row?.lessonNameZh
            if (typeof course !== 'string' || !course.trim()) throw new Error('Invalid grade row')
            const rank = ranks?.[row.course?.id]
            const position = number(rank?.stdLessonRank)
            const count = number(rank?.stdCount)
            const score = typeof row.gaGrade === 'number' || typeof row.gaGrade === 'string'
              ? number(row.gaGrade) ?? (String(row.gaGrade).trim() || null) : null
            return [{ id: term.id + ':' + index, semesterId: term.id, course, score,
              credits: number(row.course?.credits), point: number(row.gp), detail: cleanDetail(row.gradeDetail),
              rank: position > 0 && count > 0 ? `${position}/${count}` : undefined }]
          })
          return { ...term, grades }
        } catch {
          return { ...term, grades: null }
        }
      }))
      terms.push(...batch)
    }
    deliver({ ok: true, owner, terms, portraitGpa: gpa })
  } catch {
    deliver({ ok: false, stage })
  }
}
