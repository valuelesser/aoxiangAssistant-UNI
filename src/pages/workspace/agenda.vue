<template>
  <view class="screen app-shell" :class="{ dark: schedule?.settings.darkMode }">
    <view class="page-content">
      <view class="page-heading">
        <text class="page-title">事项</text>
        <text class="page-caption">考试、日程与清单</text>
      </view>
      <text v-if="status" class="status" role="status">{{ status }}</text>

      <template v-if="!eventDraft && !checklistDraft">
        <view class="section-header">
          <text class="section-label">考试信息</text>
          <button size="mini" @click="showPastExams = !showPastExams">{{ showPastExams ? '未结束' : '全部考试' }}</button>
        </view>
        <view class="panel overview-panel">
          <button v-for="exam in listedExams" :key="exam.id" class="exam-entry" @click="showExamDetails(exam)">
            <text class="name exam-name">{{ exam.name }}</text>
            <text class="detail">{{ exam.date }} {{ exam.startTime }}{{ exam.endTime ? `–${exam.endTime}` : '' }} {{ exam.location }}</text>
          </button>
          <text v-if="!listedExams.length" class="detail">{{ showPastExams ? '暂无考试安排' : '暂无未结束考试' }}</text>
        </view>
        <view class="section-header">
          <text class="section-label">{{ showAllEvents ? '全部日程' : '今日日程' }}</text>
          <view class="actions">
            <button size="mini" @click="showAllEvents = !showAllEvents">{{ showAllEvents ? '今天' : '全部日程' }}</button>
            <button size="mini" @click="editEvent()">新增日程</button>
          </view>
        </view>
        <view class="panel overview-panel">
          <view v-for="entry in visibleEvents" :key="entry.event.id" class="entry">
            <view class="row">
              <text class="name" :style="{ borderColor: entry.event.color }">{{ entry.event.title }}</text>
              <view class="actions">
                <button size="mini" @click="editEvent(entry.event)">编辑日程</button>
                <button size="mini" class="danger" @click="removeEvent(entry.event)">删除日程</button>
              </view>
            </view>
            <text class="detail">{{ entry.date }} · {{ entry.event.startTime }}–{{ entry.event.endTime }} · {{ entry.event.weekly ? `每周 · 连续${entry.event.repeatWeeks}周` : '仅一次' }}{{ entry.upcoming ? '' : ' · 已结束' }}</text>
            <text v-if="entry.event.note" class="detail">{{ entry.event.note }}</text>
          </view>
          <text v-if="!visibleEvents.length" class="detail">{{ showAllEvents ? '暂无手动日程' : '今天没有手动日程' }}</text>
        </view>

        <view class="section-header">
          <text class="section-label">清单倒计时</text><button size="mini" @click="editChecklist()">新增清单</button>
        </view>
        <view class="panel overview-panel">
          <view v-for="checklist in sortedChecklists" :key="checklist.id" class="entry">
            <view class="row">
              <text class="name">{{ checklist.title }}</text>
              <view class="actions">
                <button size="mini" @click="editChecklist(checklist)">编辑清单</button>
                <button size="mini" class="danger" @click="removeChecklist(checklist)">删除清单</button>
              </view>
            </view>
            <text class="detail">截止 {{ checklist.deadline.replace('T', ' ') }} · {{ countdown(checklist, now) }}</text>
            <text class="detail">{{ checklist.items.filter(item => item.done).length }}/{{ checklist.items.length }} 已完成</text>
            <view v-for="item in checklist.items" :key="item.id" class="item">
              <button size="mini" :class="{ done: item.done }" :aria-pressed="item.done"
                @click="toggleItem(checklist.id, item.id)">{{ item.done ? '✓' : '○' }} {{ item.text }}</button>
            </view>
          </view>
          <text v-if="!sortedChecklists.length" class="detail">暂无清单</text>
        </view>
      </template>

      <view v-if="eventDraft" class="panel">
        <text class="title">{{ eventDraft.existing ? '编辑日程' : '新增日程' }}</text>
        <label class="field">日程名称<input v-model="eventDraft.data.title" /></label>
        <view class="field">日期
          <picker mode="date" :value="eventDraft.data.date" @change="eventDraft.data.date = String($event.detail.value)">
            <view class="picker-value">{{ eventDraft.data.date }}</view>
          </picker>
        </view>
        <view class="columns">
          <label class="field">开始时间<input v-model="eventDraft.data.startTime" placeholder="08:00" /></label>
          <label class="field">结束时间<input v-model="eventDraft.data.endTime" placeholder="09:00" /></label>
          <view class="field">重复规则
            <picker :range="repeatLabels" :value="eventDraft.data.weekly ? 1 : 0" @change="eventDraft.data.weekly = Number($event.detail.value) === 1">
              <view class="picker-value">{{ repeatLabels[eventDraft.data.weekly ? 1 : 0] }}</view>
            </picker>
          </view>
          <label v-if="eventDraft.data.weekly" class="field">持续周数<input v-model="eventDraft.weeks" type="number" /></label>
        </view>
        <label class="field">颜色<input v-model="eventDraft.data.color" placeholder="#FB8C00" /></label>
        <label class="field">备注<textarea v-model="eventDraft.data.note" /></label>
        <view class="form-actions"><button size="mini" @click="cancel">取消</button>
          <button size="mini" class="primary" @click="saveEvent">保存日程</button></view>
      </view>

      <view v-if="checklistDraft" class="panel">
        <text class="title">{{ checklistDraft.existing ? '编辑清单' : '新增清单' }}</text>
        <label class="field">清单名称<input v-model="checklistDraft.data.title" /></label>
        <view class="columns">
          <view class="field">截止日期
            <picker mode="date" :value="checklistDraft.date" @change="checklistDraft.date = String($event.detail.value)">
              <view class="picker-value">{{ checklistDraft.date }}</view>
            </picker>
          </view>
          <label class="field">截止时间<input v-model="checklistDraft.time" placeholder="23:59" /></label>
        </view>
        <view class="field">提醒时间
          <picker :range="reminderLabels" :value="checklistDraft.reminderIndex" @change="checklistDraft.reminderIndex = Number($event.detail.value)">
            <view class="picker-value">{{ reminderLabels[checklistDraft.reminderIndex] }}</view>
          </picker>
        </view>
        <view v-for="(item, index) in checklistDraft.data.items" :key="item.id" class="row edit-item">
          <label class="field">条目 {{ index + 1 }}<input v-model="item.text" /></label>
          <button size="mini" class="danger" @click="checklistDraft.data.items.splice(index, 1)">删除条目</button>
        </view>
        <button size="mini" class="add" @click="addItem">新增条目</button>
        <view class="form-actions"><button size="mini" @click="cancel">取消</button>
          <button size="mini" class="primary" @click="saveChecklist">保存清单</button></view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { checklistComplete, clockMinutes, countdown, eventsOn, firstConflict, localDateText, nextOccurrence, normalizeEvent } from '../../model/agenda'
import type { Agenda, Checklist, ManualEvent } from '../../model/agenda'
import { loadAgenda, persistAgenda } from '../../model/agenda-storage'
import { classPeriodsOn } from '../../model/schedule'
import type { ScheduleBackup } from '../../model/schedule'
import { loadExams, loadSchedule } from '../../model/schedule-storage'
import { sortedExams } from '../../model/exams'
import type { Exam } from '../../model/exams'
import { showExamDetails } from '../../model/exam-ui'

const eventDraft = ref<{ existing: boolean; data: ManualEvent; weeks: string }>()
const checklistDraft = ref<{ existing: boolean; data: Checklist; date: string; time: string; reminderIndex: number }>()
const schedule = ref<ScheduleBackup>()
const agenda = ref<Agenda>({ events: [], checklists: [] })
const exams = ref<Exam[]>([])
const showPastExams = ref(false)
const showAllEvents = ref(false)
const status = ref('')
const now = ref(Date.now())
const props = defineProps<{ active: boolean }>()
const emit = defineEmits<{ blocked: [value: boolean] }>()
const repeatLabels = ['仅一次', '每周重复']
const reminderLabels = ['不提醒', '截止时提醒', '提前 5 分钟', '提前 15 分钟', '提前 30 分钟', '提前 1 小时', '提前 1 天']
const reminderValues = [-1, 0, 5, 15, 30, 60, 1440]
let refreshTimer: ReturnType<typeof setInterval> | undefined
let idSequence = 0

const listedEvents = computed(() => agenda.value.events.map(event => {
  const next = nextOccurrence(event, new Date(now.value))
  return { event, date: next ?? event.date, upcoming: Boolean(next) }
}).sort((a, b) => Number(b.upcoming) - Number(a.upcoming) || a.date.localeCompare(b.date)
  || a.event.startTime.localeCompare(b.event.startTime)))
const visibleEvents = computed(() => {
  if (showAllEvents.value) return listedEvents.value
  const date = localDateText(new Date(now.value))
  return eventsOn(agenda.value.events, new Date(date))
    .sort((a, b) => a.startTime.localeCompare(b.startTime))
    .map(event => ({ event, date, upcoming: true }))
})
const sortedChecklists = computed(() => [...agenda.value.checklists].sort((a, b) =>
  Number(checklistComplete(a)) - Number(checklistComplete(b)) || a.deadline.localeCompare(b.deadline)))
const listedExams = computed(() => sortedExams(exams.value, showPastExams.value ? undefined : new Date(now.value)))

watch(() => Boolean(eventDraft.value || checklistDraft.value), value => emit('blocked', value), { flush: 'sync' })
watch(() => props.active, active => {
  stopClock()
  if (!active) return
  try {
    agenda.value = loadAgenda()
    schedule.value = loadSchedule()
    exams.value = loadExams()
  } catch {
    status.value = '本地数据读取失败。'
  }
  now.value = Date.now()
  refreshTimer = setInterval(() => { now.value = Date.now() }, 15_000)
}, { immediate: true })
onUnmounted(stopClock)

function stopClock() {
  if (refreshTimer !== undefined) clearInterval(refreshTimer)
  refreshTimer = undefined
}

function id(prefix: string) {
  return `${prefix}-${Date.now()}-${idSequence++}`
}

function editEvent(event?: ManualEvent) {
  status.value = ''
  eventDraft.value = { existing: Boolean(event), weeks: event?.weekly ? String(event.repeatWeeks) : '3',
    data: event ? { ...event } : { id: id('event'), title: '', date: localDateText(), startTime: '08:00',
      endTime: '09:00', note: '', color: '#FB8C00', weekly: false, repeatWeeks: 1 } }
}

function saveEvent() {
  const draft = eventDraft.value
  if (!draft) return
  apply(current => {
    const event = normalizeEvent({ ...draft.data, repeatWeeks: Number(draft.weeks) })
    if (!/^#[\da-f]{6}$/i.test(event.color)) throw new Error('颜色应使用 #RRGGBB 格式。')
    const timetable = loadSchedule()
    const conflict = firstConflict(event, current.events, date => classPeriodsOn(timetable, date))
    if (conflict) throw new Error(`时间冲突：${conflict}`)
    current.events = draft.existing ? current.events.map(item => item.id === event.id ? event : item) : [...current.events, event]
  }, '日程已保存。')
}

function removeEvent(event: ManualEvent) {
  confirmRemoval('删除日程', event.title, current => { current.events = current.events.filter(item => item.id !== event.id) })
}

function editChecklist(checklist?: Checklist) {
  status.value = ''
  const data = checklist ? { ...checklist, items: checklist.items.map(item => ({ ...item })) }
    : { id: id('checklist'), title: '', deadline: `${localDateText()}T23:59`, reminderMinutes: -1, reminded: null, items: [] }
  const [date, time] = data.deadline.split('T')
  checklistDraft.value = { existing: Boolean(checklist), data, date, time,
    reminderIndex: Math.max(0, reminderValues.indexOf(data.reminderMinutes)) }
}

function addItem() {
  checklistDraft.value?.data.items.push({ id: id('item'), text: '', done: false })
}

function saveChecklist() {
  const draft = checklistDraft.value
  if (!draft) return
  apply(current => {
    const title = draft.data.title.trim()
    if (!title) throw new Error('请输入清单名称。')
    const deadline = `${draft.date}T${draft.time}`
    const minutes = clockMinutes(draft.time)
    if (!(minutes >= 0 && minutes < 1440) || !Number.isFinite(new Date(deadline).getTime())) {
      throw new Error('请输入有效的截止时间。')
    }
    const reminderMinutes = reminderValues[draft.reminderIndex]
    const existing = current.checklists.find(item => item.id === draft.data.id)
    const reminded = existing?.deadline === deadline && existing.reminderMinutes === reminderMinutes ? existing.reminded : null
    const items = draft.data.items.map(item => ({ ...item, text: item.text.trim() })).filter(item => item.text)
    const updated = { ...draft.data, title, deadline, reminderMinutes, reminded, items }
    current.checklists = draft.existing ? current.checklists.map(item => item.id === updated.id ? updated : item)
      : [...current.checklists, updated]
  }, '清单已保存。')
}

function toggleItem(checklistId: string, itemId: string) {
  apply(current => {
    const item = current.checklists.find(checklist => checklist.id === checklistId)?.items.find(item => item.id === itemId)
    if (item) item.done = !item.done
  }, '')
}

function removeChecklist(checklist: Checklist) {
  confirmRemoval('删除清单', checklist.title, current => {
    current.checklists = current.checklists.filter(item => item.id !== checklist.id)
  })
}

function confirmRemoval(title: string, name: string, change: (current: Agenda) => void) {
  uni.showModal({ title, content: `确认删除「${name}」？`, success: result => {
    if (result.confirm) apply(change, '已删除。')
  } })
}

function cancel() {
  status.value = ''
  eventDraft.value = undefined
  checklistDraft.value = undefined
}

function apply(change: (current: Agenda) => void, message: string) {
  try {
    const current = loadAgenda()
    change(current)
    persistAgenda(current)
    agenda.value = current
    cancel()
    status.value = message
  } catch (error) {
    status.value = error instanceof Error ? error.message : '本地数据保存失败。'
  }
}
</script>

<style scoped>
.screen { min-height: 100vh; color: var(--shell-text); background: var(--shell-bg); }
.panel { padding: 14px; margin-bottom: 12px; border-radius: var(--shell-radius); background: var(--shell-panel); }
.overview-panel { padding: 4px 14px; }
.overview-panel > .detail { padding: 8px 0 12px; margin: 0; }
.row, .actions, .form-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.row { justify-content: space-between; }
.row button, .actions button, .form-actions button { margin: 0; }
.section-header button { margin: 0; padding: 0 9px; color: var(--shell-accent); background: var(--shell-selection); }
.section-header button::after { border: 0; }
.title { display: block; font-size: 19px; font-weight: 700; }
.name { display: block; flex: 1; min-width: 90px; font-weight: 600; border-left: 3px solid #2f80ed; padding-left: 6px; }
.detail, .status { display: block; margin-top: 7px; font-size: 13px; color: var(--shell-muted); }
.status { margin: 0 0 9px; }
.entry { padding: 10px 0; }
.entry + .entry, .exam-entry + .exam-entry { border-top: 1px solid var(--shell-line); }
.exam-entry { display: block; width: 100%; margin: 0; padding: 9px 0; border-radius: 0; color: inherit; background: transparent;
  text-align: left; line-height: 1.4; }
.exam-entry::after { border: 0; }
.exam-name { border-color: #c93542; }
.item button { display: block; margin: 6px 0 0; text-align: left; }
.item button.done { text-decoration: line-through; }
.danger { color: #a01f33; }
.primary { background: #0066d8; color: #fff; }
.field { display: block; min-width: 0; margin-top: 12px; font-size: 13px; }
.field input, .field textarea, .picker-value { display: block; box-sizing: border-box; width: 100%;
  margin-top: 4px; padding: 7px 9px; border: 1px solid var(--shell-line); border-radius: 9px; color: inherit; }
.field input { height: 36px; }
.field textarea { height: 65px; }
.columns { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); column-gap: 9px; }
.edit-item .field { flex: 1; }
.add { margin: 10px 0 0; }
.form-actions { justify-content: flex-end; margin-top: 14px; }
</style>
