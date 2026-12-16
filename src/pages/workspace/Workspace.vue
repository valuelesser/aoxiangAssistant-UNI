<template>
  <view class="workspace app-shell" :class="{ dark }" :style="accent ? { '--shell-accent': accent } : undefined">
    <Home v-if="visited.has('home')" :shown="current === 'home'" :active="active('home')" :demo="demo"
      @navigate="select" @blocked="blocked.home = $event" />
    <Timetable v-if="visited.has('index')" v-show="current === 'index'" ref="timetable" :active="active('index')"
      @manage="select('manage')" @blocked="blocked.index = $event" @appearance="setAppearance" />
    <!-- #ifdef H5 || APP-HARMONY || APP-PLUS -->
    <Grades v-if="visited.has('grades')" v-show="current === 'grades'" :active="active('grades')" :demo="demo"
      @blocked="blocked.grades = $event" />
    <!-- #endif -->
    <Agenda v-if="visited.has('agenda')" v-show="current === 'agenda'" :active="active('agenda')"
      @blocked="blocked.agenda = $event" />
    <Manage v-if="visited.has('manage')" v-show="current === 'manage'" :active="active('manage')"
      @blocked="blocked.manage = $event" @navigate="select" />
    <!-- #ifdef H5 || APP-HARMONY || APP-PLUS -->
    <Bus v-if="visited.has('bus')" v-show="current === 'bus'" :active="active('bus')" :demo="demo"
      @blocked="blocked.bus = $event" @back="select('home')" />
    <!-- #endif -->
    <Settings v-if="visited.has('settings')" v-show="current === 'settings'" :active="active('settings')"
      @appearance="setAppearance" @account="openAccount" @navigate="select" />
    <DockBar v-show="!blocked[current]" :current="current" @select="select" />
  </view>
</template>

<script setup lang="ts">
import { nextTick, reactive, ref } from 'vue'
// #ifdef APP-PLUS
import { watch } from 'vue'
// #endif
import DockBar from '../../components/DockBar.vue'
import type { DockPage } from '../../model/dock'
import { campusPagesAvailable } from '../../model/campus-platform'
import { loadSchedule } from '../../model/schedule-storage'
import Timetable from './index.vue'
import Home from './home.vue'
import Agenda from './agenda.vue'
import Manage from './manage.vue'
import Settings from './settings.vue'
import { readStartupPage } from '../../model/preferences'
// #ifdef H5 || APP-HARMONY || APP-PLUS
import Grades from './grades.vue'
import Bus from './bus.vue'
// #endif

const props = defineProps<{ initial: DockPage; visible: boolean; demo: boolean }>()
const current = ref(props.initial === 'home' ? readStartupPage() : props.initial)
const timetable = ref<InstanceType<typeof Timetable>>()
const visited = reactive(new Set<DockPage>([current.value]))
const blocked = reactive<Partial<Record<DockPage, boolean>>>({})
const dark = ref(false)
const accent = ref('')
try {
  const settings = loadSchedule()?.settings
  setAppearance(settings?.darkMode ?? false, settings?.themeColor ?? '')
} catch { /* The active page displays its storage error. */ }

// #ifdef APP-PLUS
watch([() => props.visible, dark], ([visible, darkMode]) => {
  if (visible && typeof plus !== 'undefined' && plus.os.name === 'Android') {
    plus.navigator.setStatusBarStyle(darkMode ? 'light' : 'dark')
  }
}, { immediate: true })
// #endif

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

async function openAccount() {
  select('index')
  await nextTick()
  // #ifdef APP-HARMONY || APP-PLUS
  if (current.value === 'index' && campusPagesAvailable()) timetable.value?.showPortalAccountMenu()
  // #endif
}
</script>

<style scoped>
.workspace { padding: 0; min-height: 100vh; background: var(--shell-bg); }
</style>
