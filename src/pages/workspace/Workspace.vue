<template>
  <view class="workspace app-shell" :class="{ dark }" :style="accent ? { '--shell-accent': accent } : undefined">
    <Timetable v-if="visited.has('index')" v-show="current === 'index'" :active="active('index')" :demo="demo"
      @show-grades="select('grades')" @show-bus="select('bus')" @blocked="blocked.index = $event"
      @appearance="setAppearance" />
    <!-- #ifdef H5 || APP-HARMONY -->
    <Grades v-if="visited.has('grades')" v-show="current === 'grades'" :active="active('grades')" :demo="demo"
      @blocked="blocked.grades = $event" />
    <!-- #endif -->
    <Agenda v-if="visited.has('agenda')" v-show="current === 'agenda'" :active="active('agenda')"
      @blocked="blocked.agenda = $event" />
    <Manage v-if="visited.has('manage')" v-show="current === 'manage'" :active="active('manage')"
      @blocked="blocked.manage = $event" />
    <!-- #ifdef H5 || APP-HARMONY -->
    <Bus v-if="visited.has('bus')" v-show="current === 'bus'" :active="active('bus')" :demo="demo" @blocked="blocked.bus = $event" />
    <!-- #endif -->
    <Settings v-if="visited.has('settings')" v-show="current === 'settings'" :active="active('settings')" @appearance="setAppearance" />
    <DockBar v-show="!blocked[current]" :current="current" @select="select" />
  </view>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue'
import DockBar from '../../components/DockBar.vue'
import type { DockPage } from '../../model/dock'
import { loadSchedule } from '../../model/schedule-storage'
import Timetable from './index.vue'
import Agenda from './agenda.vue'
import Manage from './manage.vue'
import Settings from './settings.vue'
import { readStartupPage } from '../../model/preferences'
// #ifdef H5 || APP-HARMONY
import Grades from './grades.vue'
import Bus from './bus.vue'
// #endif

const props = defineProps<{ initial: DockPage; visible: boolean; demo: boolean }>()
const current = ref(props.initial === 'index' ? readStartupPage() : props.initial)
const visited = reactive(new Set<DockPage>([current.value]))
const blocked = reactive<Partial<Record<DockPage, boolean>>>({})
const dark = ref(false)
const accent = ref('')
try {
  const settings = loadSchedule()?.settings
  setAppearance(settings?.darkMode ?? false, settings?.themeColor ?? '')
} catch { /* The active page displays its storage error. */ }

function active(page: DockPage) {
  return props.visible && current.value === page
}

function setAppearance(nextDark: boolean, nextAccent: string) {
  dark.value = nextDark
  accent.value = nextAccent
}

function select(page: DockPage) {
  if (page === current.value || blocked[current.value]) return
  visited.add(page)
  current.value = page
  uni.pageScrollTo({ scrollTop: 0, duration: 0 })
}
</script>

<style scoped>
.workspace { padding: 0; min-height: 100vh; background: var(--shell-bg); }
</style>
