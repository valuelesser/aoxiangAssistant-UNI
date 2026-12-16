<template>
  <view class="app-shell home" :class="{ hidden: !shown }">
    <view class="page-content">
      <view class="page-header">
        <view>
          <text class="page-title">翱翔助手</text>
          <text class="page-caption">{{ semester ? semester.name + ' · 第 ' + week + ' 周' : dateLabel }}</text>
        </view>
        <button size="mini" class="small-action" @click="emit('navigate', 'index')">查看课表</button>
      </view>

      <!-- #ifdef H5 || APP-HARMONY || APP-PLUS -->
      <view v-if="showCampusCards" class="section-header">
        <text class="section-label">数据概览</text>
        <button size="mini" class="small-action" :disabled="balanceBusy" @click="emit('navigate', 'grades')">成绩明细</button>
      </view>
      <view v-if="showCampusCards" class="inset-card overview">
        <CampusBalances :page-active="active" :demo="demo" @busy="setBusy">
          <view class="grade-metric">
            <text class="metric-label">总 GPA</text>
            <text class="metric-value">{{ formatGradeMetric(book?.portraitGpa ?? null, 3) }}</text>
          </view>
          <view class="grade-metric">
            <text class="metric-label">加权成绩</text>
            <text class="metric-value">{{ formatGradeMetric(average, 2) }}<text class="metric-unit">分</text></text>
          </view>
        </CampusBalances>
      </view>
      <!-- #ifdef H5 -->
      <text v-if="demo" class="page-caption">成绩、余额与校车为示例数据</text>
      <!-- #endif -->
      <!-- #endif -->

      <view class="section-header">
        <text class="section-label">今日课程和考试</text>
        <text class="section-note">{{ dateLabel }}</text>
      </view>
      <view class="inset-card schedule-preview">
        <text v-if="!entries.length" class="card-empty">今天没有课程和考试</text>
        <button v-for="entry in entries" :key="entry.key" class="preview-row preview-action" @click="entry.open">
          <text class="time">{{ entry.time }}</text>
          <view class="row-main">
            <text class="row-title">{{ entry.title }}</text>
            <text class="row-detail">{{ entry.kind }}{{ entry.location ? ' · ' + entry.location : '' }}</text>
          </view>
        </button>
      </view>

      <!-- #ifdef H5 || APP-HARMONY || APP-PLUS -->
      <view v-if="showCampusCards" class="section-header">
        <text class="section-label">校车出行</text>
        <button size="mini" class="small-action" :disabled="balanceBusy" @click="emit('navigate', 'bus')">班次与预约</button>
      </view>
      <view v-if="showCampusCards" class="inset-card">
        <text v-if="!upcomingTrips.length" class="card-empty">暂无即将发车的班次</text>
        <view v-for="trip in upcomingTrips" :key="trip.id" class="preview-row">
          <text class="time">{{ trip.time }}</text>
          <view class="row-main">
            <text class="row-title">{{ trip.route }}</text>
            <text class="row-detail">{{ trip.date }} · {{ trip.remaining === null ? '余位未知' : '余 ' + trip.remaining + ' 位' }}</text>
          </view>
        </view>
      </view>
      <!-- #endif -->

      <template v-if="todayEvents.length">
        <view class="section-header">
          <text class="section-label">今日日程</text>
          <button size="mini" class="small-action" @click="emit('navigate', 'agenda')">查看事项</button>
        </view>
        <view class="inset-card">
          <button v-for="event in todayEvents" :key="event.id" class="preview-row preview-action" @click="showManualEventDetails(event)">
            <text class="time">{{ event.startTime }}</text>
            <view class="row-main">
              <text class="row-title">{{ event.title }}</text>
              <text v-if="event.note" class="row-detail">{{ event.note }}</text>
            </view>
          </button>
        </view>
      </template>
      <text v-if="status" class="page-caption" role="status">{{ status }}</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { DockPage } from '../../model/dock'
import { currentSemesterWeek, meetingsOn, sectionTime } from '../../model/schedule'
import type { ScheduleBackup } from '../../model/schedule'
import { loadExams, loadSchedule } from '../../model/schedule-storage'
import type { Exam } from '../../model/exams'
import { showExamDetails } from '../../model/exam-ui'
import { showManualEventDetails, showMeetingDetails } from '../../model/schedule-ui'
import { eventsOn, localDateText } from '../../model/agenda'
import type { ManualEvent } from '../../model/agenda'
import { loadAgenda } from '../../model/agenda-storage'
// #ifdef H5 || APP-HARMONY || APP-PLUS
import { campusPagesAvailable } from '../../model/campus-platform'
import CampusBalances from '../../components/CampusBalances.vue'
import { bestGrades, formatGradeMetric, weightedScore } from '../../model/grades'
import type { Gradebook } from '../../model/grades'
import type { BusSnapshot } from '../../model/campus-bus'
// #endif
// #ifdef H5
import { exampleGradebook } from '../../model/grades-example'
import { exampleBusSnapshot } from '../../model/campus-bus-example'
// #endif
// #ifdef APP-HARMONY || APP-PLUS
import { loadGradebook } from '../../model/grade-storage'
import { loadBusSnapshot } from '../../model/campus-bus'
// #endif

const props = defineProps<{ shown: boolean; active: boolean; demo: boolean }>()
const emit = defineEmits<{ navigate: [page: DockPage]; blocked: [value: boolean] }>()
const backup = ref<ScheduleBackup>()
const exams = ref<Exam[]>([])
const events = ref<ManualEvent[]>([])
const dateText = ref(localDateText())
const date = computed(() => new Date(dateText.value))
const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
const dateLabel = computed(() => {
  const day = date.value
  return `${day.getUTCMonth() + 1}月${day.getUTCDate()}日 ${weekdays[day.getUTCDay()]}`
})
const status = ref('')
const semester = computed(() => {
  const terms = backup.value?.settings.semesters ?? []
  return terms.find(term => term.startDate <= dateText.value && dateText.value <= term.endDate)
})
const week = computed(() => semester.value ? currentSemesterWeek(semester.value) : 1)
const todayEvents = computed(() => eventsOn(events.value, date.value).sort((a, b) => a.startTime.localeCompare(b.startTime)))
const entries = computed(() => {
  const schedule = backup.value
  const day = date.value
  const classes = schedule?.settings.semesters.flatMap(term => meetingsOn(schedule, term, day).map(meeting => {
    const { course, slot } = meeting
    const location = slot.location || course.location
    return { key: `course:${term.id}:${meeting.key}`, kind: '课程', title: course.name, location,
      time: sectionTime(term, location, day, slot.classSections[0]).start,
      open: () => showMeetingDetails(meeting, term, day) }
  })) ?? []
  const todayExams = exams.value.filter(exam => exam.date === dateText.value).map(exam => ({
    key: `exam:${exam.id}`, kind: '考试', title: exam.name, location: exam.location,
    time: exam.startTime, open: () => showExamDetails(exam),
  }))
  return [...classes, ...todayExams].sort((a, b) => a.time.localeCompare(b.time))
})

// #ifdef H5 || APP-HARMONY || APP-PLUS
const showCampusCards = campusPagesAvailable()
const balanceBusy = ref(false)
const book = ref<Gradebook>()
const buses = ref<BusSnapshot>()
const campusNow = ref('')
const average = computed(() => weightedScore(bestGrades(book.value?.grades ?? [])))
const upcomingTrips = computed(() => {
  const nearest = new Map<string, NonNullable<BusSnapshot['trips']>[number]>()
  const time = (trip: BusSnapshot['trips'][number]) => `${trip.date}T${trip.time}`
  const trips = (buses.value?.trips ?? []).filter(trip => time(trip) >= campusNow.value).sort((a, b) => time(a).localeCompare(time(b)))
  for (const trip of trips) {
    if (!nearest.has(trip.route)) nearest.set(trip.route, trip)
    if (nearest.size === 2) break
  }
  return [...nearest.values()]
})

function setBusy(value: boolean) {
  balanceBusy.value = value
  emit('blocked', value)
}
// #endif

watch(() => [props.active, props.demo] as const, ([active, demo]) => {
  if (!active) return
  dateText.value = localDateText()
  status.value = ''
  try {
    backup.value = loadSchedule()
    exams.value = loadExams()
    events.value = loadAgenda().events
  } catch {
    status.value = '部分本地数据读取失败。'
  }
  // #ifdef H5 || APP-HARMONY || APP-PLUS
  campusNow.value = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 16)
  // #endif
  // #ifdef H5
  book.value = demo ? exampleGradebook : undefined
  buses.value = demo ? exampleBusSnapshot() : undefined
  // #endif
  // #ifdef APP-HARMONY || APP-PLUS
  try { book.value = loadGradebook() } catch { book.value = undefined }
  try { buses.value = loadBusSnapshot() } catch { buses.value = undefined }
  // #endif
}, { immediate: true })
</script>

<style scoped>
.home { min-height: 100vh; color: var(--shell-text); background: var(--shell-bg); }
.home.hidden { display: none; }
.overview { overflow: hidden; }
.grade-metric { padding: 13px; min-width: 0; }
.grade-metric + .grade-metric { border-left: 1px solid var(--shell-line); }
.metric-label, .metric-value, .row-title, .row-detail { display: block; }
.metric-label, .row-detail, .section-note, .metric-unit { color: var(--shell-muted); font-size: 12px; }
.metric-value { margin-top: 5px; font-size: 25px; font-weight: 720; font-variant-numeric: tabular-nums; }
.metric-unit { margin-left: 4px; font-weight: 400; }
.preview-row { display: flex; align-items: baseline; gap: 12px; padding: 12px 14px; }
.preview-row + .preview-row { border-top: 1px solid var(--shell-line); }
.preview-action { width: 100%; margin: 0; text-align: left; color: inherit; background: transparent; line-height: inherit; }
.preview-action::after { border: 0; pointer-events: none; }
.preview-action:active { background: var(--shell-selection); }
.time { flex: 0 0 44px; color: var(--shell-accent); font-size: 14px; font-weight: 700; font-variant-numeric: tabular-nums; }
.row-main { min-width: 0; overflow-wrap: anywhere; }
.row-title { font-size: 15px; font-weight: 650; }
.row-detail { margin-top: 3px; }
</style>
