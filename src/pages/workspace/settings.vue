<template>
  <view class="app-shell screen" :class="{ dark }">
    <view class="content">
      <text class="page-title page-heading">设置</text>

      <text class="section">外观</text>
      <view class="group">
        <view class="row"><text>深色模式</text><switch :checked="dark" color="#0066d8" @change="changeDark" /></view>
        <view class="row"><text>主题色</text>
          <view class="colors">
            <button v-for="color in colors" :key="color.value" class="swatch" :class="{ chosen: accent === color.value }"
              :aria-label="color.name" :style="{ backgroundColor: color.value }" @click="applyAppearance(dark, color.value)" />
          </view>
        </view>
      </view>

      <text class="section">启动</text>
      <view class="group">
        <picker :range="startupPages" range-key="name" :value="startupIndex" @change="changeStartup">
          <view class="row"><text>默认启动页</text><text class="secondary">{{ startupPages[startupIndex].name }} ›</text></view>
        </picker>
      </view>

      <text class="section">关于</text>
      <view class="group">
        <view class="row"><text>翱翔助手</text><text class="secondary">跨平台内测版</text></view>
        <view class="row"><text>版本</text><text class="secondary">{{ version }}</text></view>
      </view>
      <text v-if="status" class="page-caption" role="status">{{ status }}</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { emptySchedule } from '../../model/schedule'
import { loadSchedule, persistSchedule } from '../../model/schedule-storage'
import { readStartupPage, saveStartupPage, startupPages } from '../../model/preferences'

const props = defineProps<{ active: boolean }>()
const emit = defineEmits<{ appearance: [dark: boolean, accent: string] }>()
const colors = [
  { name: '蓝色', value: '#2F80ED' }, { name: '青色', value: '#00857A' },
  { name: '紫色', value: '#7952C5' }, { name: '玫红色', value: '#C63B65' },
]
const dark = ref(false)
const accent = ref(colors[0].value)
const startup = ref(readStartupPage())
const startupIndex = computed(() => Math.max(0, startupPages.findIndex(page => page.id === startup.value)))
const status = ref('')
const info = uni.getAppBaseInfo()
const version = [info.appVersion, info.appVersionCode].filter(Boolean).join(' / ') || '开发预览'

watch(() => props.active, active => {
  if (!active) return
  try {
    const settings = loadSchedule()?.settings
    dark.value = settings?.darkMode ?? false
    accent.value = settings?.themeColor ?? colors[0].value
    startup.value = readStartupPage()
  } catch {
    status.value = '无法读取本地设置。'
  }
}, { immediate: true })

function changeDark(event: Event) {
  applyAppearance((event as CustomEvent<{ value: boolean }>).detail.value, accent.value)
}

function applyAppearance(nextDark: boolean, nextAccent: string) {
  try {
    const existing = loadSchedule() ?? emptySchedule()
    persistSchedule({ ...existing, settings: { ...existing.settings, darkMode: nextDark, themeColor: nextAccent } })
    dark.value = nextDark
    accent.value = nextAccent
    emit('appearance', nextDark, nextAccent)
    status.value = '外观已保存。'
  } catch {
    status.value = '外观保存失败。'
  }
}

function changeStartup(event: { detail: { value: string | number } }) {
  const page = startupPages[Number(event.detail.value)]
  if (!page) return
  try {
    saveStartupPage(page.id)
    startup.value = page.id
    status.value = '默认启动页已保存，下次打开时生效。'
  } catch {
    status.value = '保存默认启动页失败。'
  }
}
</script>

<style scoped>
.screen { min-height: 100vh; background: var(--shell-bg); color: var(--shell-text); }
.content { max-width: 760px; margin: 0 auto; padding: 12px 14px 0; }
.section { display: block; margin: 15px 4px 6px; color: var(--shell-muted); font-size: 13px; }
.group { padding: 0 13px; border-radius: var(--shell-radius); background: var(--shell-panel); }
.row { min-height: 49px; padding: 4px 0; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.row + .row { border-top: 1px solid var(--shell-line); }
.colors { display: flex; align-items: center; gap: 8px; }
.swatch { width: 27px; height: 27px; margin: 0; padding: 0; border-radius: 50%; }
.swatch::after { border: 0; }
.swatch.chosen { outline: 2px solid var(--shell-text); outline-offset: 2px; }
.secondary { color: var(--shell-muted); font-size: 13px; }
</style>
