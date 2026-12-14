<template>
  <view class="screen" :class="{ dark: backup?.settings.darkMode }"
    :style="{ '--accent': backup?.settings.themeColor ?? '#2F80ED' }">
    <view class="schedule">
      <view class="heading">
        <view>
          <text class="title">课表</text>
          <picker v-if="semesters.length" :range="semesters" range-key="name"
            :value="semesterIndex" @change="selectSemester(Number($event.detail.value))">
            <text class="semester">{{ semester?.name }} ▾</text>
          </picker>
        </view>
        <view class="actions">
          <button size="mini" @click="openManagement">管理</button>
          <!-- #ifdef H5 -->
          <button size="mini" @click="chooseBackup">导入</button>
          <button v-if="backup" size="mini" @click="exportBackup">导出</button>
          <!-- #endif -->
          <!-- #ifdef APP || APP-HARMONY -->
          <button size="mini" @click="scanBackup">扫码导入</button>
          <!-- #endif -->
        </view>
      </view>

      <view v-if="semester" class="week-control">
        <button size="mini" :disabled="week <= 1" @click="week--">上一周</button>
        <text>第 {{ week }} 周</text>
        <button size="mini" :disabled="week >= semester.weekCount" @click="week++">下一周</button>
      </view>

      <view v-if="semester" class="week-grid">
        <view v-for="day in days" :key="day.number" class="day-column">
          <view class="day-heading">
            <text>{{ day.label }}</text>
            <text class="day-date">{{ day.date }}</text>
          </view>
          <button v-for="meeting in day.meetings" :key="meeting.key" class="course"
            :style="{ borderColor: meeting.course.color ?? 'var(--accent)' }"
            @click="openMeeting(meeting)">
            <text class="sections">{{ meeting.slot.classSections.join('、') }} 节</text>
            <text class="course-name">{{ meeting.course.name }}</text>
            <text v-if="meeting.slot.location || meeting.course.location" class="location">
              {{ meeting.slot.location || meeting.course.location }}
            </text>
          </button>
        </view>
      </view>
      <text v-if="semester && !meetings.length" class="empty">本周没有课程</text>
      <text v-if="!semester" class="empty">新建学期或导入课表后可查看课程和周次。</text>
      <text v-if="status" class="status" role="status">{{ status }}</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { currentSemesterWeek, maxBackupSize, readScheduleBackup, sectionTime, weekDate, weekMeetings, writeScheduleBackup } from '../../model/schedule'
import type { ScheduleBackup } from '../../model/schedule'
import { loadSchedule, persistSchedule } from '../../model/schedule-storage'

const backup = ref<ScheduleBackup>()
const semesterIndex = ref(0)
const week = ref(1)
const status = ref('')
const semesters = computed(() => backup.value?.settings.semesters ?? [])
const semester = computed(() => semesters.value[semesterIndex.value])
const meetings = computed(() => backup.value && semester.value
  ? weekMeetings(backup.value, semester.value.id, week.value)
  : [])
const days = computed(() => ['周一', '周二', '周三', '周四', '周五', '周六', '周日'].map((label, index) => {
  const date = semester.value ? weekDate(semester.value, week.value, index + 1) : undefined
  return {
    label,
    number: index + 1,
    date: date ? `${date.getUTCMonth() + 1}/${date.getUTCDate()}` : '',
    meetings: meetings.value.filter(meeting => meeting.slot.dayOfWeek === index + 1),
  }
}))

onShow(() => {
  try {
    const lastSemesterId = semester.value?.id
    backup.value = loadSchedule()
    const index = semesters.value.findIndex(item => item.id === lastSemesterId)
    if (index === -1) selectSemester(0)
    else {
      semesterIndex.value = index
      week.value = Math.min(week.value, semesters.value[index].weekCount)
    }
  } catch {
    status.value = '本地课表读取失败，可以重新导入备份。'
  }
})

function openManagement() {
  uni.navigateTo({ url: '/pages/manage/index' })
}

function selectSemester(index: number) {
  semesterIndex.value = index
  week.value = semester.value ? currentSemesterWeek(semester.value) : 1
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

function openMeeting({ course, slot }: ReturnType<typeof weekMeetings>[number]) {
  const selected = semester.value
  if (!selected) return
  const location = slot.location || course.location
  const date = weekDate(selected, week.value, slot.dayOfWeek)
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
.screen { min-height: 100vh; background: #f5f7fb; color: #18263b; }
.screen.dark { background: #111827; color: #ecf2ff; }
.schedule { max-width: 980px; padding: 18px 10px 36px; margin: 0 auto; }
.heading, .week-control, .actions { display: flex; align-items: center; }
.heading, .week-control { justify-content: space-between; }
.actions { gap: 6px; }
.title { display: block; font-size: 27px; font-weight: 700; }
.semester { display: block; margin-top: 4px; font-size: 13px; color: #586982; }
.week-control { margin-top: 16px; margin-bottom: 12px; font-weight: 600; }
.week-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 3px; }
.day-column { min-width: 0; min-height: 125px; border-radius: 6px; background: #fff; }
.day-heading { padding: 8px 0; text-align: center; font-size: 12px; font-weight: 600; }
.day-date { display: block; color: #52627c; font-size: 10px; margin-top: 3px; }
.course { display: block; width: 100%; box-sizing: border-box; border: 0; border-left: 2px solid;
  border-radius: 4px; margin: 0 0 4px; padding: 5px 3px; background: #eef3fa; color: inherit;
  line-height: 1.35; text-align: left; word-break: break-word; }
.course::after { border: 0; }
.sections, .course-name, .location { display: block; }
.sections, .location { font-size: 10px; color: #52627c; }
.course-name { font-size: 12px; font-weight: 600; }
.dark .day-column { background: #1a2435; }
.dark .course { background: #28374c; }
.dark .day-date, .dark .semester, .dark .sections, .dark .location { color: #aabbd5; }
.empty, .status { display: block; margin-top: 14px; font-size: 13px; }
.empty { text-align: center; }
</style>
