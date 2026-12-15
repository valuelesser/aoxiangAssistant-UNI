<template>
  <view class="screen app-shell" :class="{ dark: backup?.settings.darkMode }"
    :style="{ '--accent': backup?.settings.themeColor ?? '#2F80ED' }">
    <view class="schedule">
      <view class="heading">
        <view>
          <text class="page-title">课表</text>
          <picker v-if="semesters.length" :range="semesters" range-key="name"
            :value="semesterIndex" @change="selectSemester(Number($event.detail.value))">
            <text class="semester">{{ semester?.name }} ▾</text>
          </picker>
        </view>
        <view class="actions">
          <!-- #ifdef APP-PLUS || APP-HARMONY -->
          <button size="mini" :disabled="syncing || balanceBusy" @click="syncPortal()">同步</button>
          <!-- #endif -->
          <!-- #ifdef APP-HARMONY -->
          <button size="mini" :disabled="syncing || balanceBusy" @click="showPortalAccountMenu">账号</button>
          <!-- #endif -->
          <!-- #ifdef H5 -->
          <button size="mini" @click="chooseBackup">导入</button>
          <button v-if="backup" size="mini" @click="exportBackup">导出</button>
          <!-- #endif -->
          <!-- #ifdef APP || APP-HARMONY -->
          <button size="mini" @click="scanBackup">扫码导入</button>
          <!-- #endif -->
        </view>
      </view>

      <!-- #ifdef H5 || APP-HARMONY -->
      <view class="day-agenda grade-overview">
        <view class="heading">
          <text class="agenda-heading">成绩概览</text>
          <button size="mini" :disabled="balanceBusy" @click="openGrades">成绩明细</button>
        </view>
        <view class="overview-metrics">
          <view class="overview-metric">
            <text class="overview-label">总 GPA</text>
            <text class="overview-value">{{ formatGradeMetric(overview?.portraitGpa ?? null, 3) }}</text>
          </view>
          <view class="overview-metric">
            <text class="overview-label">加权成绩</text>
            <text class="overview-value">{{ formatGradeMetric(overviewAverage, 2) }}</text>
          </view>
        </view>
        <!-- #ifdef H5 -->
        <text v-if="demo" class="overview-label">示例数据</text>
        <!-- #endif -->
        <!-- #ifdef APP-HARMONY -->
        <text v-if="overviewDate" class="overview-label">最近同步 {{ overviewDate }}</text>
        <!-- #endif -->
      </view>
      <!-- #endif -->

      <!-- #ifdef H5 || APP-HARMONY -->
      <CampusBalances :key="balanceRevision" :demo="demo" :disabled="syncing" @busy="balanceBusy = $event" />
      <!-- #endif -->

      <view class="day-agenda today-agenda">
        <view class="heading">
          <text class="agenda-heading">今日安排</text>
          <text class="today-date">{{ todayLabel }}</text>
        </view>
        <text v-if="!todayEntries.length" class="empty">今天没有安排</text>
        <button v-for="entry in todayEntries" :key="entry.key" class="agenda-course today-entry" @click="entry.open">
          <text class="today-time">{{ entry.time }}</text>
          <view class="today-entry-content">
            <text class="today-kind" :class="{ 'exam-tag': entry.kind === '考试' }">{{ entry.kind }}</text>
            <text>{{ entry.title }}</text>
            <text v-if="entry.location" class="agenda-note">{{ entry.location }}</text>
          </view>
        </button>
      </view>
      <!-- #ifdef H5 || APP-HARMONY -->
      <view class="day-agenda heading bus-entry">
        <text class="agenda-heading">校车出行</text>
        <button size="mini" :disabled="syncing || balanceBusy" @click="emit('show-bus')">班次与预约</button>
      </view>
      <!-- #endif -->

      <template v-if="semester">
        <view class="modes">
          <button v-for="item in modes" :key="item.value" size="mini" :class="{ active: mode === item.value }"
            @click="changeMode(item.value)">{{ item.label }}</button>
        </view>
        <view v-if="mode === 'week'" class="week-control">
          <button size="mini" :disabled="week <= 1" @click="movePeriod(-1)">上一周</button>
          <text>第 {{ week }} 周</text>
          <button size="mini" :disabled="week >= semester.weekCount" @click="movePeriod(1)">下一周</button>
        </view>
        <view v-else-if="mode === 'month'" class="week-control">
          <button size="mini" :disabled="month === monthBounds?.first" @click="movePeriod(-1)">上个月</button>
          <text>{{ Math.floor(month / 12) }} 年 {{ month % 12 + 1 }} 月</text>
          <button size="mini" :disabled="month === monthBounds?.last" @click="movePeriod(1)">下个月</button>
        </view>

        <view class="swipe-area" @touchstart="startSwipe" @touchend="finishSwipe" @touchcancel="cancelSwipe">
          <ScheduleGrid v-if="mode !== 'month'" :semester="semester" :week="mode === 'week' ? week : undefined"
            :meetings="meetings" :today="today" :events="events" :exams="exams"
            @meetings="chooseMeetings" @event="openEvent" @exam="openExam" />
          <view v-else class="month-grid">
            <text v-for="day in weekdayLabels" :key="day" class="month-heading">{{ day }}</text>
            <view v-for="cell in monthCells" :key="cell.date.getTime()" class="month-cell">
              <button v-if="cell.inMonth" class="month-day" :class="{ active: cell === selectedDay }"
                @click="selectDay(cell.date.getTime())">
                <text>{{ cell.day }}</text>
                <text v-if="cell.meetings.length" class="month-count">{{ cell.meetings.length }} 次课</text>
                <text v-if="cell.events.length" class="month-count">{{ cell.events.length }} 项日程</text>
                <text v-if="cell.exams.length" class="exam-tag">{{ cell.exams.length }} 场考试</text>
              </button>
            </view>
          </view>
        </view>
        <view v-if="mode === 'month' && selectedDay" class="day-agenda">
          <text class="agenda-heading">{{ selectedDay.date.getUTCMonth() + 1 }} 月 {{ selectedDay.day }} 日安排</text>
          <text v-if="!selectedDay.meetings.length && !selectedDay.events.length && !selectedDay.exams.length" class="empty">当天没有安排</text>
          <button v-for="exam in selectedDay.exams" :key="exam.id" class="agenda-course" @click="openExam(exam)">
            <text>考试 · {{ exam.name }}</text>
            <text class="agenda-note">{{ exam.startTime }}{{ exam.endTime ? `–${exam.endTime}` : '' }} {{ exam.location }}</text>
          </button>
          <button v-for="meeting in selectedDay.meetings" :key="meeting.key" class="agenda-course"
            @click="openMeeting(meeting, selectedDay.date)">
            <text>{{ meeting.course.name }}</text>
            <text class="agenda-note">第 {{ meeting.slot.classSections.join('、') }} 节 · {{ meeting.slot.location || meeting.course.location || '地点未设置' }}</text>
          </button>
          <button v-for="event in selectedDay.events" :key="event.id" class="agenda-course" @click="openEvent(event)">
            <text>{{ event.title }}</text>
            <text class="agenda-note">日程 · {{ event.startTime }}–{{ event.endTime }}</text>
          </button>
        </view>
        <text v-if="mode !== 'month' && !meetings.length" class="empty">{{ mode === 'week' ? '本周没有课程' : '该学期没有课程' }}</text>
      </template>
      <text v-if="!semester" class="empty">新建学期或导入课表后可查看课程和周次。</text>
      <text v-if="status" class="status" role="status">{{ status }}</text>
    </view>
    <view v-if="overlap.length" class="scrim" @click="overlap = []">
      <view class="overlap-panel" @click.stop>
        <view class="heading">
          <text class="agenda-heading">该时段的课程</text>
          <button size="mini" @click="overlap = []">关闭</button>
        </view>
        <button v-for="meeting in overlap" :key="meeting.key" class="agenda-course" @click="openMeeting(meeting)">
          <text>{{ meeting.course.name }}</text>
          <text class="agenda-note">{{ meeting.slot.weekRange }} 周 · 第 {{ meeting.slot.classSections.join('、') }} 节</text>
        </button>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import ScheduleGrid from '../../components/ScheduleGrid.vue'
import CampusBalances from '../../components/CampusBalances.vue'
import { currentSemesterWeek, emptySchedule, maxBackupSize, meetingDate, meetingsOn, monthCalendar, monthNumber, readScheduleBackup,
  sectionTime, semesterMonthBounds, weekDate, weekMeetings, writeScheduleBackup } from '../../model/schedule'
import type { ScheduleBackup, ScheduleMeeting, Semester } from '../../model/schedule'
import { loadExams, loadSchedule, persistSchedule } from '../../model/schedule-storage'
import { eventsOn, localDateText } from '../../model/agenda'
import type { ManualEvent } from '../../model/agenda'
import { loadAgenda } from '../../model/agenda-storage'
import { examsOn, includeExamWeeks, mergeExamRows } from '../../model/exams'
import type { Exam } from '../../model/exams'
import { showExamDetails } from '../../model/exam-ui'
// #ifdef H5 || APP-HARMONY
import { bestGrades, formatGradeMetric, weightedScore } from '../../model/grades'
import type { Gradebook } from '../../model/grades'
// #endif
// #ifdef H5
import { exampleGradebook } from '../../model/grades-example'
// #endif
// #ifdef APP-PLUS
import { openPortalSchedule } from '../../model/portal-app'
// #endif
// #ifdef APP-HARMONY
import { openHarmonyPortalSchedule, clearHarmonyPortalSession } from '../../model/portal-app'
import { clearGradebook, loadGradebook } from '../../model/grade-storage'
import { clearBalances } from '../../model/campus-balances'
import { clearBusSnapshot } from '../../model/campus-bus'
// #endif
// #ifdef APP-PLUS || APP-HARMONY
import { mergePortalSchedule } from '../../model/portal-schedule'
import type { PortalScheduleResult } from '../../model/portal-schedule'
// #endif

const backup = ref<ScheduleBackup>()
const modes = [{ value: 'week', label: '本周' }, { value: 'all', label: '全部课程' }, { value: 'month', label: '月历' }] as const
type ScheduleMode = typeof modes[number]['value']
const weekdayLabels = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
const mode = ref<ScheduleMode>('week')
const semesterIndex = ref(0)
const week = ref(1)
const month = ref(0)
const activeDay = ref<number>()
const overlap = ref<ScheduleMeeting[]>([])
const events = ref<ManualEvent[]>([])
const exams = ref<Exam[]>([])
const status = ref('')
const props = defineProps<{ active: boolean; demo: boolean }>()
const emit = defineEmits<{ 'show-grades': []; 'show-bus': []; blocked: [value: boolean]; appearance: [dark: boolean, accent: string] }>()
const balanceBusy = ref(false)
const balanceRevision = ref(0)
// #ifdef H5 || APP-HARMONY
const overview = ref<Gradebook>()
const overviewAverage = computed(() => weightedScore(bestGrades(overview.value?.grades ?? [])))
// #endif
// #ifdef H5
watch(() => props.demo, demo => { overview.value = demo ? exampleGradebook : undefined }, { immediate: true })
// #endif
// #ifdef APP-HARMONY
const overviewDate = ref('')
// #endif
const syncing = ref(false)
const today = ref(Date.parse(localDateText()))
let swipeStart: { x: number; y: number } | undefined
let swallowTap = false
const semesters = computed(() => backup.value?.settings.semesters ?? [])
const semester = computed(() => {
  const selected = semesters.value[semesterIndex.value]
  return selected ? includeExamWeeks(selected, exams.value) : undefined
})
const meetings = computed(() => backup.value && semester.value
  ? weekMeetings(backup.value, semester.value.id, mode.value === 'all' ? undefined : week.value)
  : [])
const todayLabel = computed(() => {
  const date = new Date(today.value)
  return `${date.getUTCMonth() + 1} 月 ${date.getUTCDate()} 日 ${weekdayLabels[(date.getUTCDay() + 6) % 7]}`
})
const todayEntries = computed(() => {
  const date = new Date(today.value)
  const dateText = date.toISOString().slice(0, 10)
  const data = backup.value
  const classes = data ? data.settings.semesters.flatMap(term => meetingsOn(data, term, date).map(meeting => {
    const { course, slot } = meeting
    const location = slot.location || course.location
    return { key: `course:${term.id}:${meeting.key}`, kind: '课程', title: course.name, location,
      time: sectionTime(term, location, date, slot.classSections[0]).start,
      open: () => openMeeting(meeting, date, term) }
  })) : []
  const todayExams = exams.value.filter(exam => exam.date === dateText).map(exam => ({
    key: `exam:${exam.id}`, kind: '考试', title: exam.name, location: exam.location,
    time: exam.startTime, open: () => openExam(exam),
  }))
  const todayEvents = eventsOn(events.value, date).map(event => ({
    key: `event:${event.id}`, kind: '日程', title: event.title, location: '',
    time: event.startTime, open: () => openEvent(event),
  }))
  return [...classes, ...todayExams, ...todayEvents].sort((left, right) => left.time.localeCompare(right.time))
})
const monthBounds = computed(() => semester.value ? semesterMonthBounds(semester.value) : undefined)
const monthCells = computed(() => {
  const selected = semester.value
  if (mode.value !== 'month' || !backup.value || !selected) return []
  return monthCalendar(backup.value, selected, month.value).map(cell => ({
    ...cell, events: cell.inMonth ? eventsOn(events.value, cell.date) : [],
    exams: cell.inMonth ? examsOn(exams.value, cell.date, selected.id) : [],
  }))
})
const selectedDay = computed(() => monthCells.value.find(cell => cell.inMonth && cell.date.getTime() === activeDay.value)
  ?? monthCells.value.find(cell => cell.inMonth && cell.date.getTime() === today.value)
  ?? monthCells.value.find(cell => cell.inMonth))

watch(() => balanceBusy.value || syncing.value, value => emit('blocked', value), { flush: 'sync' })
watch(() => backup.value?.settings, value => {
  if (props.active) emit('appearance', Boolean(value?.darkMode), value?.themeColor ?? '')
})

watch(() => props.active, active => {
  if (!active) return
  today.value = Date.parse(localDateText())
  // #ifdef APP-HARMONY
  overview.value = undefined
  overviewDate.value = ''
  try {
    const grades = loadGradebook()
    overview.value = grades
    overviewDate.value = grades?.updatedAt.slice(0, 10) ?? ''
  } catch { /* The grades page handles invalid cache and recovery. */ }
  // #endif
  try {
    const lastSemesterId = semester.value?.id
    backup.value = loadSchedule()
    emit('appearance', Boolean(backup.value?.settings.darkMode), backup.value?.settings.themeColor ?? '')
    exams.value = loadExams()
    const index = semesters.value.findIndex(item => item.id === lastSemesterId)
    if (index === -1) selectSemester(0)
    else {
      semesterIndex.value = index
      week.value = Math.min(week.value, semester.value?.weekCount ?? 1)
      if (mode.value === 'month' && monthBounds.value) {
        month.value = Math.max(monthBounds.value.first, Math.min(monthBounds.value.last, month.value))
      }
    }
  } catch {
    status.value = '本地课表读取失败，可以重新导入备份。'
  }
  try {
    events.value = loadAgenda().events
  } catch {
    status.value = '本地日程读取失败。'
  }
}, { immediate: true })

// #ifdef H5 || APP-HARMONY
function openGrades() {
  emit('show-grades')
}
// #endif

function selectSemester(index: number) {
  semesterIndex.value = index
  week.value = semester.value ? currentSemesterWeek(semester.value) : 1
  changeMode(mode.value)
}

function changeMode(next: ScheduleMode) {
  mode.value = next
  overlap.value = []
  if (next === 'month' && semester.value) {
    month.value = monthNumber(weekDate(semester.value, week.value, 1))
    activeDay.value = undefined
  }
}

function movePeriod(direction: number): boolean {
  if (mode.value === 'week' && semester.value) {
    const target = week.value + direction
    if (target < 1 || target > semester.value.weekCount) return false
    week.value = target
    return true
  }
  if (mode.value === 'month' && monthBounds.value) {
    const target = month.value + direction
    if (target < monthBounds.value.first || target > monthBounds.value.last) return false
    month.value = target
    activeDay.value = undefined
    return true
  }
  return false
}

function startSwipe(event: TouchEvent) {
  const finger = event.touches[0]
  swipeStart = event.touches.length === 1 && mode.value !== 'all' && finger
    ? { x: finger.clientX, y: finger.clientY } : undefined
}

function finishSwipe(event: TouchEvent) {
  const start = swipeStart
  cancelSwipe()
  const finger = event.changedTouches[0]
  if (!start || !finger || event.touches.length) return
  const dx = finger.clientX - start.x
  const dy = finger.clientY - start.y
  if (Math.abs(dx) >= 42 && Math.abs(dx) > Math.abs(dy) * 1.4 && movePeriod(dx < 0 ? 1 : -1)) {
    swallowTap = true
    setTimeout(() => { swallowTap = false }, 250)
  }
}

function cancelSwipe() {
  swipeStart = undefined
}

function selectDay(day: number) {
  if (!swallowTap) activeDay.value = day
}

function chooseMeetings(items: ScheduleMeeting[]) {
  if (swallowTap) return
  if (items.length === 1) openMeeting(items[0])
  else overlap.value = items
}

function openEvent(event: ManualEvent) {
  if (swallowTap) return
  const content = [`${event.startTime}–${event.endTime}`,
    event.weekly ? `每周重复 · 连续${event.repeatWeeks}周` : '仅一次', event.note].filter(Boolean).join('\n')
  uni.showModal({ title: event.title, content, showCancel: false })
}

function openExam(exam: Exam) {
  if (!swallowTap) showExamDetails(exam)
}

function offerImport(text: string) {
  let parsed: ScheduleBackup
  try {
    parsed = readScheduleBackup(text)
  } catch {
    status.value = '无法识别课表备份，请检查文件或二维码。'
    return
  }

  const save = () => {
    try {
      persistSchedule(parsed)
      backup.value = parsed
      selectSemester(0)
      status.value = `已导入 ${parsed.settings.semesters.length} 个学期、${parsed.courses.length} 门课程。`
    } catch {
      status.value = '课表保存失败，请检查存储空间后重试。'
    }
  }

  if (backup.value) {
    uni.showModal({ title: '替换本地课表', content: '导入会替换本地课程、学期和课表主题。',
      success: result => { if (result.confirm) save() } })
  } else {
    save()
  }
}

// #ifdef APP-PLUS || APP-HARMONY
async function syncPortal(accountMode = false) {
  if (syncing.value || balanceBusy.value) return
  syncing.value = true
  status.value = ''
  try {
    let fetched: PortalScheduleResult | undefined
    // #ifdef APP-PLUS
    fetched = await openPortalSchedule()
    // #endif
    // #ifdef APP-HARMONY
    fetched = await openHarmonyPortalSchedule(accountMode)
    // #endif
    const result = fetched
    if (!result) return
    const examSummary = result.examRows === null ? '考试沿用上次数据' : `${result.examRows.length} 场考试`
    uni.showModal({ title: '保存教务课表', content: `已读取「${result.semester.name}」${result.courses.length} 门课程，${examSummary}。确认后更新该学期的教务数据。`,
      success: response => {
        if (!response.confirm) return
        try {
          const next = mergePortalSchedule(loadSchedule() ?? emptySchedule(), result)
          const cached = loadExams()
          const nextExams = mergeExamRows(cached, result.examRows, result.semester.id)
          persistSchedule(next, nextExams)
          backup.value = next
          exams.value = nextExams
          selectSemester(semesters.value.findIndex(item => item.id === result.semester.id))
          status.value = nextExams === cached ? `已更新 ${result.courses.length} 门课程，考试沿用上次数据。`
            : `已更新 ${result.courses.length} 门课程和 ${nextExams.filter(exam => exam.semesterId === result.semester.id).length} 场考试。`
        } catch {
          status.value = '课表保存失败，本地课表未更新。'
        }
      } })
  } catch (error) {
    status.value = error instanceof Error ? error.message : '教务同步失败，本地课表未更新。'
  } finally {
    syncing.value = false
  }
}
// #endif

// #ifdef APP-HARMONY
function showPortalAccountMenu() {
  uni.showActionSheet({ itemList: ['登录翱翔门户', '退出并清除课表与考试'], success: response => {
    if (response.tapIndex === 0) void syncPortal(true)
    if (response.tapIndex === 1) forgetPortalSession()
  } })
}

function forgetPortalSession() {
  uni.showModal({ title: '退出教务账号', content: '将清除登录信息、成绩、课表、学期、考试、校园余额及校车记录。手动事项和主题设置会保留。',
    success: response => {
      if (!response.confirm) return
      try {
        clearHarmonyPortalSession()
      } catch (error) {
        status.value = error instanceof Error ? error.message : '教务登录状态清理失败，请重试。'
        return
      }
      try {
        clearGradebook()
        clearBalances()
        clearBusSnapshot()
        balanceRevision.value++
        overview.value = undefined
        overviewDate.value = ''
        const next = emptySchedule()
        if (backup.value) next.settings = { ...backup.value.settings, semesters: [] }
        persistSchedule(next, [])
        backup.value = next
        exams.value = []
        selectSemester(0)
        status.value = '已退出教务账号并清除本地教务数据。'
      } catch {
        status.value = '已退出教务账号，课表和考试清理失败，请重试。'
      }
    } })
}
// #endif

// #ifdef H5
function chooseBackup() {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.json,application/json'
  input.onchange = async () => {
    const file = input.files?.[0]
    if (!file) return
    if (file.size > maxBackupSize) {
      status.value = '课表文件过大。'
      return
    }
    try {
      offerImport(await file.text())
    } catch {
      status.value = '无法读取课表文件。'
    }
  }
  input.click()
}

function exportBackup() {
  if (!backup.value) return
  const json = writeScheduleBackup(backup.value)
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'soaring-schedule.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
// #endif

// #ifdef APP || APP-HARMONY
function scanBackup() {
  uni.scanCode({ scanType: ['qrCode'], onlyFromCamera: true,
    success: result => offerImport(result.result),
    fail: error => {
      if (!/cancel/i.test(error.errMsg)) status.value = '扫码失败，请检查相机权限后重试。'
    } })
}
// #endif

function openMeeting(meeting: ScheduleMeeting, dateOverride?: Date, selected: Semester | undefined = semester.value) {
  if (!selected) return
  const { course, slot } = meeting
  overlap.value = []
  const location = slot.location || course.location
  const date = dateOverride ?? meetingDate(selected, meeting, mode.value === 'week' ? week.value : undefined)
  const times = slot.classSections.map(section => sectionTime(selected, location, date, section))
  const lines = [
    `第 ${slot.weekRange} 周${slot.repeatRule ? `（${slot.repeatRule}）` : ''} · 第 ${slot.classSections.join('、')} 节`,
    times.map(time => `${time.start}–${time.end}`).join('、'),
    location,
    slot.teacher || course.teacher,
    course.notes,
  ].filter(Boolean)
  uni.showModal({ title: course.name, content: lines.join('\n'), showCancel: false })
}
</script>

<style scoped>
.screen { --schedule-panel: var(--shell-panel); --schedule-line: var(--shell-line); --schedule-muted: var(--shell-muted);
  --schedule-course: var(--shell-bg); --schedule-highlight: var(--shell-selection);
  min-height: 100vh; background: var(--shell-bg); color: var(--shell-text); }
.schedule { max-width: 980px; padding: 12px 14px 0; margin: 0 auto; }
.heading, .week-control, .actions { display: flex; align-items: center; }
.heading, .week-control { justify-content: space-between; }
.actions { gap: 4px; justify-content: flex-end; flex-wrap: wrap; }
.actions button, .week-control button { border-radius: 12px; color: var(--shell-accent); background: var(--shell-panel); }
.actions button { margin: 0; padding: 0 9px; }
.actions button::after, .week-control button::after { border: 0; }
.semester { display: block; margin-top: 4px; font-size: 13px; color: var(--schedule-muted); }
.modes { display: flex; gap: 4px; padding: 4px; margin: 14px 0 8px; border-radius: 12px;
  background: var(--schedule-panel); }
.modes button { flex: 1; margin: 0; color: inherit; background: transparent; padding: 0 4px; }
.modes button::after, .month-day::after, .agenda-course::after { border: 0; }
.modes button.active, .month-day.active { background: var(--schedule-highlight); }
.week-control { margin: 8px 0; font-size: 14px; font-weight: 600; }
.swipe-area { touch-action: pan-y; }
.month-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr));
  background: var(--schedule-panel); border-radius: var(--shell-radius); overflow: hidden; }
.month-heading { padding: 9px 0; text-align: center; font-size: 12px; font-weight: 600; }
.month-cell { min-width: 0; height: 52px; border-top: 1px solid var(--schedule-line); }
.month-day { display: flex; flex-direction: column; align-items: center; justify-content: center;
  width: 100%; height: 100%; padding: 0; border-radius: 4px; line-height: 1.3;
  font-size: 13px; color: inherit; background: transparent; }
.month-count, .exam-tag { margin-top: 2px; color: var(--schedule-muted); font-size: 9px; }
.exam-tag { color: #ad2737; }
.dark .exam-tag { color: #ffacb7; }
.day-agenda { margin-top: 12px; border-radius: var(--shell-radius); padding: 14px; background: var(--schedule-panel); }
.agenda-heading { display: block; font-size: 14px; font-weight: 600; }
.agenda-course { margin: 8px 0 0; padding: 8px; background: var(--schedule-course); color: inherit;
  text-align: left; line-height: 1.35; font-size: 13px; }
.agenda-note { display: block; margin-top: 3px; color: var(--schedule-muted); font-size: 11px; }
.grade-overview .heading button { margin: 0; background: var(--schedule-course); color: inherit; }
.grade-overview .heading button::after { border: 0; }
.bus-entry button { margin: 0; color: var(--shell-accent); background: var(--shell-selection); }
.bus-entry button::after { border: 0; }
.overview-metrics { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin: 6px 0; }
.overview-metric + .overview-metric { border-left: 1px solid var(--schedule-line); padding-left: 12px; }
.overview-label { display: block; font-size: 12px; color: var(--schedule-muted); }
.overview-value { display: block; color: var(--accent); font-size: 24px; font-weight: 700; font-variant-numeric: tabular-nums; }
.today-date { font-size: 12px; color: var(--schedule-muted); }
.today-entry { display: flex; align-items: baseline; gap: 10px; }
.today-time { flex: 0 0 42px; font-variant-numeric: tabular-nums; }
.today-entry-content { min-width: 0; overflow-wrap: anywhere; }
.today-kind { margin-right: 8px; color: var(--schedule-muted); font-size: 11px; }
.today-kind.exam-tag { color: #ad2737; }
.dark .today-kind.exam-tag { color: #ffacb7; }
.scrim { position: fixed; inset: 0; z-index: 20; display: flex; align-items: center; justify-content: center;
  padding: 14px; background: #0f172a80; }
.overlap-panel { width: 100%; max-width: 420px; max-height: 70vh; overflow-y: auto;
  border-radius: 10px; background: var(--schedule-panel); padding: 14px; }
.empty, .status { display: block; margin-top: 14px; font-size: 13px; }
.empty { text-align: center; }
</style>
