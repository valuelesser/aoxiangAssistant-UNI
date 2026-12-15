import { sectionTime } from './schedule'
import type { ScheduleMeeting, Semester } from './schedule'
import type { ManualEvent } from './agenda'

export function showMeetingDetails(meeting: ScheduleMeeting, semester: Semester, date: Date) {
  const { course, slot } = meeting
  const location = slot.location || course.location
  const times = slot.classSections.map(section => sectionTime(semester, location, date, section))
  const lines = [
    `第 ${slot.weekRange} 周${slot.repeatRule ? `（${slot.repeatRule}）` : ''} · 第 ${slot.classSections.join('、')} 节`,
    times.map(time => `${time.start}–${time.end}`).join('、'),
    location, slot.teacher || course.teacher, course.notes,
  ].filter(Boolean)
  uni.showModal({ title: course.name, content: lines.join('\n'), showCancel: false })
}

export function showManualEventDetails(event: ManualEvent) {
  const content = [`${event.startTime}–${event.endTime}`,
    event.weekly ? `每周重复 · 连续${event.repeatWeeks}周` : '仅一次', event.note].filter(Boolean).join('\n')
  uni.showModal({ title: event.title, content, showCancel: false })
}
