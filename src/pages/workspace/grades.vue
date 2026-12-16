<template>
  <view class="screen app-shell" :class="{ dark: theme.darkMode }" :style="{ '--accent': theme.themeColor }">
    <view class="page-content">
      <view class="page-header">
        <view>
          <text class="page-title">成绩</text>
          <!-- #ifdef H5 -->
          <text class="page-caption">共 {{ courseCount }} 门课程{{ book ? ' · 示例数据' : '' }}</text>
          <!-- #endif -->
          <!-- #ifdef APP-HARMONY || APP-PLUS -->
          <text class="page-caption">共 {{ courseCount }} 门课程{{ cached ? ' · ' + cached.updatedAt.slice(0, 10) + ' 同步' : '' }}</text>
          <!-- #endif -->
        </view>
        <!-- #ifdef H5 -->
        <button size="mini" class="plain-button" @click="toggleExample">
          {{ book ? '清除示例' : '载入示例' }}
        </button>
        <!-- #endif -->
        <!-- #ifdef APP-HARMONY || APP-PLUS -->
        <button size="mini" class="plain-button" v-if="canQueryCampus" :disabled="syncing" @click="syncGrades">
          {{ syncing ? '同步中…' : '联网同步' }}
        </button>
        <!-- #endif -->
      </view>
      <!-- #ifdef H5 -->
      <text v-if="!book" class="notice">H5 可查看示例成绩。登录教务和同步成绩请使用安卓或鸿蒙版。</text>
      <!-- #endif -->
      <!-- #ifdef APP-HARMONY || APP-PLUS -->
      <text v-if="status" class="notice" role="status">{{ status }}</text>
      <!-- #endif -->

      <view class="summary">
        <view class="gpa">
          <text class="metric-label">总 GPA</text>
          <text class="gpa-value">{{ formatNumber(book?.portraitGpa ?? null, 3) }}</text>
          <text class="metric-label">全学程 · 学生画像</text>
        </view>
        <view class="metrics">
          <view class="metric">
            <text class="metric-label">加权成绩</text>
            <text class="metric-value">{{ formatNumber(average, 2) }}</text>
          </view>
          <view class="metric">
            <text class="metric-label">课程</text>
            <text class="metric-value">{{ grades.length }} 门</text>
          </view>
        </view>
      </view>

      <view class="section-header">
        <text class="section-label">成绩明细</text>
        <picker v-if="book" :range="filters" range-key="name" :value="filterIndex" @change="selectSemester">
          <view class="filter">{{ filters[filterIndex].name }} ▾</view>
        </picker>
      </view>
      <view v-if="!grades.length" class="empty">还没有成绩</view>
      <view v-else class="list">
        <button v-for="grade in grades" :key="grade.id" class="grade-row" @click="openGrade(grade)">
          <view class="course">
            <text class="course-name">{{ grade.course }}</text>
            <text class="course-meta">{{ semesterName(grade.semesterId) }}</text>
            <text v-if="grade.rank" class="course-meta">教学班排名 {{ grade.rank }}</text>
          </view>
          <view class="result">
            <text class="score">{{ grade.score ?? '--' }}</text>
            <text class="course-meta">{{ grade.credits ?? '--' }} 学分 · {{ formatNumber(grade.point, 1) }} 绩点</text>
          </view>
        </button>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { bestGrades, formatGradeMetric as formatNumber, weightedScore } from '../../model/grades'
import type { Grade, Gradebook } from '../../model/grades'
// #ifdef H5
import { exampleGradebook } from '../../model/grades-example'
// #endif
// #ifdef APP-HARMONY || APP-PLUS
import { openCampusGrades } from '../../model/portal-app'
import { clearGradebook, loadGradebook, persistGradebook } from '../../model/grade-storage'
import { mergeGradeSync } from '../../model/grades'
import type { SavedGradebook } from '../../model/grades'
import { localDateText } from '../../model/agenda'
// #endif
import { campusPagesAvailable } from '../../model/campus-platform'
import { loadSchedule } from '../../model/schedule-storage'

const book = ref<Gradebook>()
const props = defineProps<{ active: boolean; demo: boolean }>()
const emit = defineEmits<{ blocked: [value: boolean] }>()
const syncing = ref(false)
const canQueryCampus = campusPagesAvailable()
// #ifdef APP-HARMONY || APP-PLUS
const cached = ref<SavedGradebook>()
const status = ref('')
// #endif
const filterIndex = ref(0)
const theme = ref({ darkMode: false, themeColor: '#2F80ED' })
const filters = computed(() => [{ id: '', name: '全部学期' }, ...(book.value?.semesters ?? [])])
const grades = computed(() => {
  const records = book.value?.grades ?? []
  const semesterId = filters.value[filterIndex.value].id
  return bestGrades(semesterId ? records.filter(grade => grade.semesterId === semesterId) : records)
})
const average = computed(() => weightedScore(grades.value))
const courseCount = computed(() => bestGrades(book.value?.grades ?? []).length)

watch(syncing, value => emit('blocked', value), { flush: 'sync' })
// #ifdef H5
watch(() => props.demo, demo => {
  if (demo) book.value = exampleGradebook
}, { immediate: true })
// #endif
watch(() => props.active, active => {
  if (!active) return
  try {
    const settings = loadSchedule()?.settings
    if (settings) theme.value = settings
  } catch { /* The grades preview can open with the default theme. */ }
  // #ifdef APP-HARMONY || APP-PLUS
  try {
    cached.value = loadGradebook()
    book.value = cached.value
    if (filterIndex.value >= filters.value.length) filterIndex.value = 0
  } catch {
    cached.value = undefined
    book.value = undefined
    filterIndex.value = 0
    status.value = '本地成绩缓存无法读取，请重新同步。'
  }
  // #endif
}, { immediate: true })

function selectSemester(event: { detail: { value: string | number } }) {
  const next = Number(event.detail.value)
  if (Number.isInteger(next) && next >= 0 && next < filters.value.length) filterIndex.value = next
}

// #ifdef H5
function toggleExample() {
  filterIndex.value = 0
  book.value = book.value ? undefined : exampleGradebook
}
// #endif

// #ifdef APP-HARMONY || APP-PLUS
async function syncGrades() {
  if (syncing.value) return
  syncing.value = true
  status.value = ''
  try {
    const result = await openCampusGrades()
    if (!result) return
    const completed = result.terms.filter(term => term.grades !== null).length
    if (!completed && result.portraitGpa === null && cached.value?.owner === result.owner) {
      status.value = '教务本次未返回成绩，已保留上次记录。'
      return
    }
    const next = mergeGradeSync(cached.value, result, localDateText())
    if (cached.value && cached.value.owner !== result.owner) {
      cached.value = undefined
      book.value = undefined
      filterIndex.value = 0
      clearGradebook()
    }
    persistGradebook(next)
    filterIndex.value = 0
    cached.value = next
    book.value = next
    const failed = result.terms.length - completed
    status.value = failed ? `已同步 ${completed} 个学期，${failed} 个学期未能读取。` : `已同步 ${completed} 个学期。`
  } catch (error) {
    status.value = error instanceof Error ? error.message : '教务成绩同步失败。'
  } finally {
    syncing.value = false
  }
}
// #endif

function semesterName(id: string) {
  return book.value?.semesters.find(semester => semester.id === id)?.name ?? ''
}

function openGrade(grade: Grade) {
  const content = [semesterName(grade.semesterId), `成绩 ${grade.score ?? '--'}`,
    `学分 ${grade.credits ?? '--'} · 绩点 ${formatNumber(grade.point, 1)}`,
    grade.rank ? `教学班排名 ${grade.rank}` : '', grade.detail ? `成绩构成：${grade.detail}` : '']
  uni.showModal({ title: grade.course, content: content.filter(Boolean).join('\n'), showCancel: false })
}
</script>

<style scoped>
.screen { --surface: var(--shell-panel); --muted: var(--shell-muted); --line: var(--shell-line); --action: var(--shell-selection);
  min-height: 100vh; background: var(--shell-bg); color: var(--shell-text); }
.metric, .grade-row { display: flex; align-items: center; justify-content: space-between; }
.metric-label, .course-meta { color: var(--muted); font-size: 12px; }
.notice { display: block; margin-bottom: 12px; color: var(--muted); font-size: 13px; }
.plain-button { margin: 0; background: var(--action); color: inherit; }
.plain-button::after, .grade-row::after { border: 0; }
.summary { display: flex; align-items: stretch; padding: 14px 16px; border-radius: var(--shell-radius); background: var(--surface); }
.gpa { flex: 6; display: flex; flex-direction: column; justify-content: center; }
.gpa-value { color: var(--accent); font-size: 32px; line-height: 1.25; font-weight: 700; font-variant-numeric: tabular-nums; }
.metrics { flex: 5; min-width: 0; display: flex; flex-direction: column; justify-content: center;
  padding-left: 14px; border-left: 1px solid var(--line); }
.metric { gap: 5px; padding: 7px 0; }
.metric-value { white-space: nowrap; font-size: 15px; font-weight: 650; }
.filter { padding: 6px 9px; border-radius: 6px; color: inherit; background: var(--action); font-size: 12px; }
.list, .empty { background: var(--surface); border-radius: var(--shell-radius); }
.empty { padding: 20px 12px; text-align: center; color: var(--muted); }
.grade-row { width: 100%; margin: 0; padding: 10px 12px; border-radius: 0; gap: 10px;
  text-align: left; background: transparent; color: inherit; line-height: 1.4; }
.grade-row + .grade-row { border-top: 1px solid var(--line); }
.grade-row:active { background: var(--action); }
.course { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.course-name { display: block; font-size: 15px; font-weight: 650; }
.course-meta { display: block; margin-top: 2px; }
.result { text-align: right; }
.score { font-size: 19px; font-weight: 700; }
</style>
