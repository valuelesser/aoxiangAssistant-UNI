<template>
  <view class="grid">
    <view class="axis">
      <view class="header section-label">节次</view>
      <view v-for="period in axis" :key="period.section" class="axis-period">
        <text class="section-label">{{ period.section }}</text>
        <text class="time">{{ period.start }}</text>
        <text class="time">{{ period.end }}</text>
      </view>
    </view>
    <view v-for="day in days" :key="day.index" class="day">
      <view class="header" :class="{ today: day.today }">
        <text>{{ day.label }}</text>
        <text v-if="day.date" class="date">{{ day.date }}</text>
      </view>
      <view class="periods" :style="{ gridTemplateRows: `repeat(${axis.length}, var(--period-height))` }">
        <button v-for="block in day.blocks" :key="block.start" class="course"
          :class="{ overlap: block.meetings.length > 1 }"
          :style="{ gridRow: `${block.start} / ${block.end + 1}`, borderColor: block.meetings[0].course.color ?? 'var(--accent)' }"
          @click="$emit('meetings', block.meetings)">
          <text v-if="block.meetings.length > 1" class="note">{{ block.meetings.length }} 个时段</text>
          <text class="course-name">{{ block.meetings[0].course.name }}</text>
          <text v-if="week === undefined && block.meetings.length === 1" class="note">{{ block.meetings[0].slot.weekRange }} 周</text>
          <text v-else-if="block.meetings.length === 1" class="note">
            {{ block.meetings[0].slot.location || block.meetings[0].course.location }}
          </text>
        </button>
        <button v-for="entry in day.events" :key="entry.event.id" class="event-overlay"
          :style="{ top: `${entry.top}%`, height: `${entry.height}%`, borderColor: entry.event.color }"
          @click="$emit('event', entry.event)">
          <text class="course-name">{{ entry.event.title }}</text>
          <text class="note">{{ entry.event.startTime }}–{{ entry.event.endTime }}</text>
        </button>
        <button v-for="entry in day.exams" :key="entry.exam.id" class="event-overlay exam-overlay"
          :style="{ top: `${entry.top}%`, height: `${entry.height}%` }" @click="$emit('exam', entry.exam)">
          <text class="course-name">考试 · {{ entry.exam.name }}</text>
          <text class="note">{{ entry.exam.startTime }}{{ entry.exam.endTime ? `–${entry.exam.endTime}` : '' }}</text>
        </button>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { sectionTime, timetableAxis, weekDate } from '../model/schedule'
import type { ScheduleMeeting, Semester } from '../model/schedule'
import { layoutDay } from '../model/timetable-layout'
import { eventsOn, sectionOffset } from '../model/agenda'
import type { ManualEvent } from '../model/agenda'
import { examsOn } from '../model/exams'
import type { Exam } from '../model/exams'

const props = defineProps<{ semester: Semester; week?: number; meetings: ScheduleMeeting[]; today: number;
  events: ManualEvent[]; exams: Exam[] }>()
defineEmits<{ (event: 'meetings', value: ScheduleMeeting[]): void; (event: 'event', value: ManualEvent): void;
  (event: 'exam', value: Exam): void }>()
const weekdayLabels = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

const axis = computed(() => timetableAxis(props.semester, props.meetings, props.week))

function overlayPosition(periods: Array<{ start: string; end: string }>, startTime: string, endTime: string) {
  const start = sectionOffset(periods, startTime) / periods.length * 100
  const end = endTime ? sectionOffset(periods, endTime) / periods.length * 100
    : Math.min(100, start + 100 / periods.length)
  return { top: Math.min(98, start), height: Math.max(2, end - start) }
}

const days = computed(() => weekdayLabels.map((label, index) => {
  const date = props.week === undefined ? undefined : weekDate(props.semester, props.week, index + 1)
  const periods = axis.value
  const events = date ? eventsOn(props.events, date).map(event => ({
    event, ...overlayPosition(periods, event.startTime, event.endTime),
  })) : []
  const exams = date ? examsOn(props.exams, date, props.semester.id).map(exam => {
    const times = periods.map(period => sectionTime(props.semester, exam.location, date, period.section))
    return { exam, ...overlayPosition(times, exam.startTime, exam.endTime) }
  }) : []
  return {
    index,
    label,
    date: date ? `${date.getUTCMonth() + 1}/${date.getUTCDate()}` : '',
    today: date?.getTime() === props.today,
    blocks: layoutDay(props.meetings.filter(meeting => meeting.slot.dayOfWeek === index + 1), props.semester.sectionCount),
    events,
    exams,
  }
}))
</script>

<style scoped>
.grid { --period-height: 58px; display: grid; grid-template-columns: 36px repeat(7, minmax(0, 1fr));
  border: 1px solid var(--schedule-line); border-radius: 8px; overflow: hidden; background: var(--schedule-panel); }
.axis, .day { min-width: 0; }
.day { border-left: 1px solid var(--schedule-line); }
.header { box-sizing: border-box; height: 43px; padding-top: 7px; text-align: center; font-size: 11px;
  font-weight: 600; border-bottom: 1px solid var(--schedule-line); }
.header.today { color: var(--accent); background: var(--schedule-highlight); }
.date, .time, .course-name, .note { display: block; }
.date, .time, .note { font-size: 9px; color: var(--schedule-muted); }
.date { margin-top: 2px; }
.axis-period { height: var(--period-height); border-bottom: 1px solid var(--schedule-line);
  box-sizing: border-box; padding: 5px 0; text-align: center; }
.section-label { display: block; font-size: 11px; font-weight: 600; }
.time { line-height: 1.35; }
.periods { position: relative; display: grid; background: repeating-linear-gradient(to bottom, transparent 0,
  transparent calc(var(--period-height) - 1px), var(--schedule-line) calc(var(--period-height) - 1px),
  var(--schedule-line) var(--period-height)); }
.course { min-height: 0; min-width: 0; grid-column: 1; margin: 1px; padding: 4px 2px; border: 0;
  border-left: 2px solid; border-radius: 4px; background: var(--schedule-course); color: inherit;
  overflow: hidden; text-align: left; line-height: 1.3; word-break: break-word; }
.course::after { border: 0; }
.course.overlap { background: var(--schedule-highlight); }
.event-overlay { position: absolute; inset-inline: 1px; box-sizing: border-box; margin: 0; padding: 2px;
  border: 1px solid; border-left-width: 2px; border-radius: 3px; background: var(--schedule-panel);
  color: inherit; text-align: left; line-height: 1.1; overflow: hidden; }
.event-overlay::after { border: 0; }
.exam-overlay { background: #fff0f0; border-color: #c93542; color: #7b1a27; }
.exam-overlay .note { color: #7b1a27; }
.course-name { font-size: 11px; font-weight: 600; }
.note { margin-top: 2px; }
</style>
