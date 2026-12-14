import type { Course, ScheduleMeeting } from './schedule'

export interface TimetableBlock {
  start: number
  end: number
  meetings: ScheduleMeeting[]
}

function splitIntoRuns(sections: number[]) {
  const runs: number[][] = []
  for (const section of sections) {
    const current = runs[runs.length - 1]
    if (current && current[current.length - 1] + 1 === section) current.push(section)
    else runs.push([section])
  }
  return runs
}

export function layoutDay(meetings: ScheduleMeeting[], sectionCount: number): TimetableBlock[] {
  const byCourse = new Map<Course, Map<string, ScheduleMeeting>>()
  for (const meeting of meetings) {
    const { course, slot } = meeting
    let slots = byCourse.get(course)
    if (!slots) {
      slots = new Map()
      byCourse.set(course, slots)
    }
    const id = JSON.stringify([slot.dayOfWeek, slot.weekRange, slot.repeatRule, slot.teacher, slot.location])
    const group = slots.get(id)
    if (group) group.slot.classSections.push(...slot.classSections)
    else slots.set(id, { ...meeting, slot: { ...slot, classSections: [...slot.classSections] } })
  }

  const runs = [...byCourse.values()].flatMap(slots => [...slots.values()].flatMap(meeting => {
    const sections = [...new Set(meeting.slot.classSections)].filter(section => section <= sectionCount).sort((a, b) => a - b)
    return splitIntoRuns(sections).map(run => ({
      start: run[0], end: run[run.length - 1],
      meeting: { ...meeting, key: `${meeting.key}-${run[0]}`, slot: { ...meeting.slot, classSections: run } },
    }))
  })).sort((a, b) => a.start - b.start || a.end - b.end)

  const blocks: TimetableBlock[] = []
  for (const run of runs) {
    const current = blocks[blocks.length - 1]
    if (current && run.start <= current.end) {
      current.end = Math.max(current.end, run.end)
      current.meetings.push(run.meeting)
    } else {
      blocks.push({ start: run.start, end: run.end, meetings: [run.meeting] })
    }
  }
  return blocks
}
