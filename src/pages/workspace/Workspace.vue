<template>
  <view class="workspace app-shell" :class="{ dark }">
    <Timetable v-if="visited.has('index')" v-show="current === 'index'" :active="active('index')" :demo="demo"
      @show-grades="select('grades')" @blocked="blocked.index = $event" @appearance="dark = $event" />
    <!-- #ifdef H5 || APP-HARMONY -->
    <Grades v-if="visited.has('grades')" v-show="current === 'grades'" :active="active('grades')" :demo="demo"
      @blocked="blocked.grades = $event" />
    <!-- #endif -->
    <Agenda v-if="visited.has('agenda')" v-show="current === 'agenda'" :active="active('agenda')"
      @blocked="blocked.agenda = $event" />
    <Manage v-if="visited.has('manage')" v-show="current === 'manage'" :active="active('manage')"
      @blocked="blocked.manage = $event" />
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
// #ifdef H5 || APP-HARMONY
import Grades from './grades.vue'
// #endif

const props = defineProps<{ initial: DockPage; visible: boolean; demo: boolean }>()
const current = ref(props.initial)
const visited = reactive(new Set<DockPage>([props.initial]))
const blocked = reactive<Partial<Record<DockPage, boolean>>>({})
const dark = ref(false)
try {
  dark.value = loadSchedule()?.settings.darkMode ?? false
} catch { /* The active page displays its storage error. */ }

function active(page: DockPage) {
  return props.visible && current.value === page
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
