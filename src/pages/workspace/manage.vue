<template>
  <view class="screen app-shell" :class="{ dark: backup.settings.darkMode }">
    <view class="page-content">
      <view class="page-heading">
        <text class="page-title">管理</text>
        <text class="page-caption">课程、学期与数据工具</text>
      </view>
      <text v-if="status" class="feedback" role="status">{{ status }}</text>

      <template v-if="!semesterDraft && !courseDraft">
        <!-- #ifdef H5 || APP-HARMONY || APP-PLUS -->
        <view v-if="canQueryCampus" class="section-header"><text class="section-label">校园网费</text></view>
        <view v-if="canQueryCampus" class="inset-card">
          <button class="navigation-row" @click="emit('navigate', 'home')"><text>查看校园余额</text><text aria-hidden="true">›</text></button>
        </view>
        <!-- #endif -->
        <view class="section-header"><text class="section-label">课程数据</text></view>
        <view class="inset-card">
          <button class="navigation-row" @click="emit('navigate', 'index')">
            <!-- #ifdef H5 -->
            <text>导入与导出课表</text>
            <!-- #endif -->
            <!-- #ifndef H5 -->
            <text>同步与扫码导入课表</text>
            <!-- #endif -->
            <text aria-hidden="true">›</text>
          </button>
        </view>
        <view class="section-header">
          <text class="section-label">学期</text>
          <button size="mini" @click="editSemester()">新增学期</button>
        </view>
        <view class="panel list-panel">
          <text v-if="!backup.settings.semesters.length" class="empty">还没有学期</text>
          <view v-for="semester in backup.settings.semesters" :key="semester.id" class="item">
            <view class="row">
              <view class="item-main">
                <text class="item-name">{{ semester.name }}</text>
                <text class="meta">{{ semester.startDate }} 至 {{ semester.endDate }} · {{ semester.weekCount }} 周 · {{ semester.sectionCount }} 节</text>
              </view>
              <view class="actions">
                <button size="mini" @click="editSemester(semester)">编辑学期</button>
                <button size="mini" class="danger" @click="removeSemester(semester)">删除学期</button>
              </view>
            </view>
          </view>
        </view>
        <view class="section-header">
          <text class="section-label">课程</text>
          <button v-if="selectedSemester" size="mini" @click="editCourse(selectedSemester)">新增课程</button>
        </view>
        <view class="panel list-panel">
          <picker v-if="selectedSemester" :range="backup.settings.semesters" range-key="name" :value="semesterIndex"
            @change="selectSemester(Number($event.detail.value))">
            <view class="navigation-row picker-row"><text>{{ selectedSemester.name }}</text><text aria-hidden="true">⌄</text></view>
          </picker>
          <view v-for="entry in selectedCourses" :key="entry.index" class="row course-row">
            <view class="item-main">
              <text class="item-name">{{ entry.course.name }}</text>
              <text class="meta">{{ entry.course.timeSlots.length }} 个上课时段</text>
            </view>
            <view class="actions">
              <button v-if="selectedSemester" size="mini" @click="editCourse(selectedSemester, entry.index)">编辑课程</button>
              <button size="mini" class="danger" @click="removeCourse(entry.index)">删除课程</button>
            </view>
          </view>
          <text v-if="!selectedCourses.length" class="empty">{{ selectedSemester ? '该学期还没有课程' : '新增学期后可登记课程和上课时段' }}</text>
        </view>
      </template>

      <view v-if="semesterDraft" class="panel">
        <text class="title">{{ semesterDraft.existing ? '编辑学期' : '新增学期' }}</text>
        <label class="field">学期名称<input v-model="semesterDraft.name" placeholder="例如 2026-2027 秋季" /></label>
        <view class="field">开始日期
          <picker mode="date" :value="semesterDraft.startDate" @change="setStartDate(String($event.detail.value))">
            <view class="picker-value">{{ semesterDraft.startDate }}</view>
          </picker>
        </view>
        <view class="field-grid">
          <label class="field">周数<input v-model="semesterDraft.weekCount" type="number" /></label>
          <label class="field">每天节次数<input v-model="semesterDraft.sectionCount" type="number" /></label>
        </view>
        <label class="field">自定义节次时间
          <textarea v-model="semesterDraft.sectionTimes" placeholder="每行一节，如 08:30-09:15。留空使用默认作息。" :maxlength="-1" />
        </label>
        <view class="form-actions">
          <button size="mini" @click="cancelEdit">取消</button>
          <button size="mini" class="primary" @click="commitSemester">保存学期</button>
        </view>
      </view>

      <view v-if="courseDraft" class="panel">
        <text class="title">{{ courseDraft.index === undefined ? '新增课程' : '编辑课程' }}</text>
        <label class="field">课程名称<input v-model="courseDraft.data.name" /></label>
        <view class="field-grid">
          <label class="field">课程代码<input v-model="courseDraft.code" /></label>
          <label class="field">学分<input v-model="courseDraft.credits" type="digit" /></label>
          <label class="field">授课教师<input v-model="courseDraft.teacher" /></label>
          <label class="field">上课地点<input v-model="courseDraft.location" /></label>
          <view class="field">考核方式
            <picker :range="assessmentLabels" :value="courseDraft.assessmentIndex" @change="setAssessment(Number($event.detail.value))">
              <view class="picker-value">{{ assessmentLabels[courseDraft.assessmentIndex] }}</view>
            </picker>
          </view>
          <label class="field">课程颜色<input v-model="courseDraft.color" placeholder="#2F80ED" /></label>
        </view>
        <label class="field">备注<textarea v-model="courseDraft.notes" /></label>

        <view v-for="(slot, index) in courseDraft.slots" :key="slot.key" class="slot">
          <view class="row">
            <text class="subtitle">时段 {{ index + 1 }}</text>
            <button size="mini" class="danger" @click="courseDraft.slots.splice(index, 1)">删除时段</button>
          </view>
          <view class="field-grid">
            <view class="field">星期
              <picker :range="weekdays" :value="slot.dayOfWeek - 1" @change="slot.dayOfWeek = Number($event.detail.value) + 1">
                <view class="picker-value">{{ weekdays[slot.dayOfWeek - 1] }}</view>
              </picker>
            </view>
            <view class="field">重复规则
              <picker :range="repeatLabels" :value="slot.repeatIndex" @change="slot.repeatIndex = Number($event.detail.value)">
                <view class="picker-value">{{ repeatLabels[slot.repeatIndex] }}</view>
              </picker>
            </view>
            <label class="field">周次<input v-model="slot.weekRange" placeholder="1-4,7" /></label>
            <label class="field">节次<input v-model="slot.sections" placeholder="1,2" /></label>
            <label class="field">时段教师<input v-model="slot.teacher" placeholder="沿用课程教师" /></label>
            <label class="field">时段地点<input v-model="slot.location" placeholder="沿用课程地点" /></label>
          </view>
        </view>
        <button size="mini" class="add-slot" @click="addSlot">新增时段</button>
        <view class="form-actions">
          <button size="mini" @click="cancelEdit">取消</button>
          <button size="mini" class="primary" @click="commitCourse">保存课程</button>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { campusPagesAvailable } from '../../model/campus-platform'
import { computed, ref, watch } from 'vue'
import type { DockPage } from '../../model/dock'
import { deleteSemester, emptySchedule, saveSemester, validateSlot } from '../../model/schedule'
import type { Course, ScheduleBackup, Semester, TimeSlot } from '../../model/schedule'
import { loadSchedule, persistSchedule } from '../../model/schedule-storage'

type SlotDraft = { key: number; dayOfWeek: number; repeatIndex: number; weekRange: string;
  sections: string; teacher: string; location: string }
type SemesterDraft = { existing: boolean; id: string; name: string; startDate: string;
  weekCount: string; sectionCount: string; sectionTimes: string }
type CourseDraft = { semester: Semester; index?: number; data: Course; slots: SlotDraft[]; code: string;
  teacher: string; location: string; credits: string; color: string; notes: string; assessmentIndex: number }

const weekdays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
const repeatRules = ['', '仅单周', '仅双周'] as const
const repeatLabels = ['全部周次', '仅单周', '仅双周']
const assessmentLabels = ['未设置', '考试', '考察', 'PnP']
const backup = ref(emptySchedule())
const semesterId = ref('')
const semesterIndex = computed(() => Math.max(0, backup.value.settings.semesters.findIndex(term => term.id === semesterId.value)))
const selectedSemester = computed(() => backup.value.settings.semesters[semesterIndex.value])
const selectedCourses = computed(() => selectedSemester.value ? semesterCourses(selectedSemester.value.id) : [])
const status = ref('')
const semesterDraft = ref<SemesterDraft>()
const courseDraft = ref<CourseDraft>()
let slotKey = 0

const canQueryCampus = campusPagesAvailable()
const props = defineProps<{ active: boolean }>()
const emit = defineEmits<{ blocked: [value: boolean]; navigate: [page: DockPage] }>()

function selectSemester(index: number) {
  const semester = backup.value.settings.semesters[index]
  if (semester) semesterId.value = semester.id
}
watch(() => Boolean(semesterDraft.value || courseDraft.value), value => emit('blocked', value), { flush: 'sync' })
watch(() => props.active, active => {
  if (!active || semesterDraft.value || courseDraft.value) return
  try {
    backup.value = loadSchedule() ?? emptySchedule()
  } catch {
    status.value = '本地课表无法读取，请返回课表页重新导入。'
  }
}, { immediate: true })

function today() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function newId(prefix: string, values: Array<{ id: string }>) {
  let candidate = Date.now()
  while (values.some(value => value.id === `${prefix}-${candidate}`)) candidate++
  return `${prefix}-${candidate}`
}

function editSemester(semester?: Semester) {
  status.value = ''
  semesterDraft.value = {
    existing: Boolean(semester), id: semester?.id ?? newId('semester', backup.value.settings.semesters),
    name: semester?.name ?? '', startDate: semester?.startDate ?? today(),
    weekCount: String(semester?.weekCount ?? 17), sectionCount: String(semester?.sectionCount ?? 13),
    sectionTimes: semester?.sectionTimes.map(time => `${time.start}-${time.end}`).join('\n') ?? '',
  }
}

function setStartDate(startDate: string) {
  if (semesterDraft.value) semesterDraft.value.startDate = startDate
}

function parsedSectionTimes(source: string, count: number) {
  const lines = source.split('\n').map(line => line.trim()).filter(Boolean)
  if (lines.length > count) throw new Error('自定义时间行数不能超过每天节次数。')
  return lines.map(line => {
    const match = line.match(/^([01]\d:[0-5]\d|2[0-3]:[0-5]\d)\s*[-–]\s*([01]\d:[0-5]\d|2[0-3]:[0-5]\d)$/)
    if (!match || match[1] >= match[2]) throw new Error('节次时间须为有效的开始和结束时间，如 08:30-09:15。')
    return { start: match[1], end: match[2] }
  })
}

function commitSemester() {
  const draft = semesterDraft.value
  if (!draft) return
  try {
    const sectionCount = Number(draft.sectionCount)
    const current = backup.value.settings.semesters.find(semester => semester.id === draft.id)
    const weekCount = Number(draft.weekCount)
    const next = saveSemester(backup.value, {
      id: draft.id, name: draft.name, startDate: draft.startDate, weekCount, sectionCount,
      sectionTimes: parsedSectionTimes(draft.sectionTimes, sectionCount),
    })
    if (current && (weekCount < current.weekCount || sectionCount < current.sectionCount)) {
      uni.showModal({ title: '缩短学期范围', content: '超出新周数或节次范围的上课时段将被裁剪。',
        success: result => { if (result.confirm) applyChange(next, '学期已保存。') } })
    } else applyChange(next, '学期已保存。')
  } catch (error) {
    status.value = error instanceof Error ? error.message : '学期保存失败。'
  }
}

function removeSemester(semester: Semester) {
  uni.showModal({ title: '删除学期', content: `删除「${semester.name}」及该学期的全部课程？`,
    success: result => {
      if (result.confirm) applyChange(deleteSemester(backup.value, semester.id), '学期和课程已删除。')
    } })
}

function semesterCourses(semesterId: string) {
  return backup.value.courses.flatMap((course, index) => course.semesterId === semesterId ? [{ course, index }] : [])
}

function slotDraft(semester: Semester, slot?: TimeSlot): SlotDraft {
  return { key: slotKey++, dayOfWeek: slot?.dayOfWeek ?? 1,
    repeatIndex: repeatRules.indexOf(slot?.repeatRule ?? ''), weekRange: slot?.weekRange ?? `1-${semester.weekCount}`,
    sections: slot?.classSections.join(',') ?? '1', teacher: slot?.teacher ?? '', location: slot?.location ?? '' }
}

function editCourse(semester: Semester, index?: number) {
  status.value = ''
  const existing = index === undefined ? undefined : backup.value.courses[index]
  const data: Course = existing ?? {
    id: newId('course', backup.value.courses), semesterId: semester.id, name: '', timeSlots: [],
    code: null, teacher: null, location: null, credits: null, assessmentMethod: null, notes: null, color: null,
  }
  courseDraft.value = {
    semester, index, data: { ...data },
    slots: existing?.timeSlots.map(slot => slotDraft(semester, slot)) ?? [slotDraft(semester)],
    code: data.code ?? '', teacher: data.teacher ?? '', location: data.location ?? '',
    credits: data.credits === null ? '' : String(data.credits), notes: data.notes ?? '', color: data.color ?? '',
    assessmentIndex: Math.max(0, assessmentLabels.indexOf(data.assessmentMethod ?? '')),
  }
}

function addSlot() {
  if (courseDraft.value) courseDraft.value.slots.push(slotDraft(courseDraft.value.semester))
}

function setAssessment(index: number) {
  if (courseDraft.value) courseDraft.value.assessmentIndex = index
}

function optional(value: string) {
  return value.trim() || null
}

function commitCourse() {
  const draft = courseDraft.value
  if (!draft) return
  try {
    const name = draft.data.name.trim()
    if (!name) throw new Error('请输入课程名称。')
    const creditsInput = String(draft.credits).trim()
    const credits = creditsInput === '' ? null : Number(creditsInput)
    if (credits !== null && (!Number.isFinite(credits) || credits < 0)) throw new Error('学分应为非负数字。')
    const color = optional(draft.color)
    if (color && !/^#[\da-f]{6}$/i.test(color)) throw new Error('颜色应使用 #RRGGBB 格式。')
    const timeSlots = draft.slots.map(slot => validateSlot({
      dayOfWeek: slot.dayOfWeek, repeatRule: repeatRules[slot.repeatIndex], weekRange: slot.weekRange,
      classSections: slot.sections.split(/[,，、]/).map(part => Number(part.trim())),
      location: optional(slot.location), teacher: optional(slot.teacher),
    }, draft.semester))
    const data = { ...draft.data, name, credits, color, timeSlots,
      code: optional(draft.code), location: optional(draft.location), teacher: optional(draft.teacher),
      notes: optional(draft.notes), assessmentMethod: draft.assessmentIndex ? assessmentLabels[draft.assessmentIndex] : null }
    const courses = [...backup.value.courses]
    if (draft.index === undefined) courses.push(data)
    else courses[draft.index] = data
    applyChange({ ...backup.value, courses }, '课程已保存。')
  } catch (error) {
    status.value = error instanceof Error ? error.message : '课程保存失败。'
  }
}

function removeCourse(index: number) {
  const course = backup.value.courses[index]
  uni.showModal({ title: '删除课程', content: `删除「${course.name}」及其全部上课时段？`, success: result => {
    if (result.confirm) applyChange({ ...backup.value, courses: backup.value.courses.filter((_, i) => i !== index) }, '课程已删除。')
  } })
}

function cancelEdit() {
  semesterDraft.value = undefined
  courseDraft.value = undefined
  status.value = ''
}

function applyChange(next: ScheduleBackup, message: string) {
  try {
    persistSchedule(next)
    backup.value = next
    cancelEdit()
    status.value = message
  } catch {
    status.value = '本地存储写入失败，课表未更新。'
  }
}
</script>

<style scoped>
.screen { min-height: 100vh; background: var(--shell-bg); color: var(--shell-text); }
.panel { background: var(--shell-panel); padding: 16px; border-radius: var(--shell-radius); }
.list-panel { padding: 0 14px; }
.row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.title { display: block; font-size: 20px; font-weight: 700; }
.subtitle, .item-name { display: block; font-weight: 600; }
.slot { padding: 12px 0; margin-top: 12px; border-top: 1px solid var(--shell-line); }
.item, .course-row { padding: 11px 0; }
.item + .item, .course-row + .course-row, picker + .course-row { border-top: 1px solid var(--shell-line); }
.item-main { flex: 1 1 140px; min-width: 0; overflow-wrap: anywhere; }
.meta, .empty, .feedback { font-size: 13px; }
.meta, .empty { display: block; color: var(--shell-muted); }
.meta { margin-top: 5px; }
.empty { padding: 14px 0; }
.navigation-row { display: flex; align-items: center; justify-content: space-between; gap: 8px;
  width: 100%; min-height: 46px; margin: 0; padding: 8px 14px; box-sizing: border-box; text-align: left;
  background: transparent; color: inherit; font-size: 14px; line-height: inherit; }
.navigation-row::after, .section-header button::after { border: 0; }
.navigation-row text:last-child { color: var(--shell-accent); }
.picker-row { padding-inline: 0; }
.section-header button { margin: 0; padding: 0 9px; color: var(--shell-accent); background: var(--shell-selection); }
.actions, .form-actions { display: flex; flex-wrap: wrap; gap: 6px; }
.actions button, .form-actions button, .row button { margin: 0; }
.feedback { display: block; margin-bottom: 10px; color: #235482; }
.dark .feedback { color: #a3d0ff; }
.danger { color: #a01f33; }
.primary { background: #0066d8; color: #fff; }
.field { display: block; min-width: 0; margin-top: 12px; font-size: 13px; }
.field input, .field textarea, .picker-value { display: block; box-sizing: border-box; width: 100%;
  margin-top: 5px; padding: 7px 9px; border: 1px solid var(--shell-line); border-radius: 9px; color: inherit; }
.field input { height: 37px; }
.field textarea { height: 70px; }
.field-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0 10px; }
.form-actions { margin-top: 16px; justify-content: flex-end; }
.add-slot { margin: 8px 0 0; }
</style>
