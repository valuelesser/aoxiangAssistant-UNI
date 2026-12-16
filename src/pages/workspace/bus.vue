<template>
  <view class="app-shell screen" :class="{ dark }">
    <view class="content">
      <button class="small-action back" size="mini" :disabled="syncing" @click="emit('back')">‹ 首页</button>
      <view class="page-header">
        <view>
          <text class="page-title">校车</text>
          <text class="page-caption">通勤班次与预约记录</text>
        </view>
        <!-- #ifdef APP-HARMONY || APP-PLUS -->
        <button size="mini" :disabled="syncing" @click="refresh()">{{ syncing ? '查询中…' : '查询校车' }}</button>
        <!-- #endif -->
      </view>
      <!-- #ifdef H5 -->
      <text class="page-caption">{{ demo ? '示例数据' : '联网查询请使用安卓或鸿蒙版。' }}</text>
      <!-- #endif -->
      <text v-if="status" class="page-caption" role="status">{{ status }}</text>
      <view class="section-header"><text class="section-label">校车班次</text></view>
      <view class="group">
        <view class="controls">
          <button v-for="direction in directions" :key="direction" size="mini" :class="{ selected: selected === direction }"
            @click="selected = direction">{{ direction }}</button>
        </view>
        <text v-if="!trips.length" class="empty">暂无该方向班次</text>
        <view v-for="trip in trips" :key="trip.id" class="row">
          <view><text class="time">{{ trip.time }}</text><text class="meta">{{ trip.date }} · {{ trip.route }}</text>
            <text v-if="trip.note" class="meta">{{ trip.note }}</text></view>
          <view class="end"><text :class="{ low: trip.open && trip.remaining !== null && trip.remaining <= 5 }">
            {{ trip.remaining === null ? '余位未知' : `余 ${trip.remaining} 位` }}
          </text><text class="meta">{{ trip.open ? '可预约' : '暂不可约' }}</text></view>
        </view>
      </view>
      <view class="section-header"><text class="section-label">我的预约</text></view>
      <view class="group">
        <text v-if="!reservations.length" class="empty">暂无预约记录</text>
        <view v-for="item in reservations" :key="item.id" class="row">
          <view><text>{{ item.route || '通勤车' }}</text><text class="meta">{{ item.date }} {{ item.time }}</text></view>
          <text>{{ item.status || '状态未知' }}</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
// #ifdef H5
import { exampleBusSnapshot } from '../../model/campus-bus-example'
// #endif
import { loadSchedule } from '../../model/schedule-storage'
import type { BusSnapshot } from '../../model/campus-bus'
// #ifdef APP-HARMONY || APP-PLUS
import { clearBusSnapshot, loadBusSnapshot, mergeBusSync, saveBusSnapshot } from '../../model/campus-bus'
import { openCampusBus } from '../../model/portal-app'
// #endif

const props = defineProps<{ active: boolean; demo: boolean }>()
const emit = defineEmits<{ blocked: [value: boolean]; back: [] }>()
const directions = ['全部方向', '长安 → 友谊', '友谊 → 长安']
const selected = ref(directions[0])
const snapshot = ref<BusSnapshot>()
const status = ref('')
const syncing = ref(false)
const dark = ref(false)
const trips = computed(() => {
  const [from, to] = selected.value.split(' → ')
  return (snapshot.value?.trips ?? []).filter(trip => {
    if (!to) return true
    const first = trip.route.indexOf(from)
    return first >= 0 && trip.route.indexOf(to) > first
  }).sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
})
const reservations = computed(() => [...(snapshot.value?.reservations ?? [])]
  .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`)))

watch(() => [props.active, props.demo] as const, ([active, demo]) => {
  if (!active) return
  try { dark.value = loadSchedule()?.settings.darkMode ?? false } catch { /* Use default theme. */ }
  // #ifdef H5
  snapshot.value = demo ? exampleBusSnapshot() : undefined
  // #endif
  // #ifdef APP-HARMONY || APP-PLUS
  snapshot.value = loadBusSnapshot()
  // #endif
}, { immediate: true })

// #ifdef APP-HARMONY || APP-PLUS
async function refresh() {
  if (syncing.value) return
  syncing.value = true
  status.value = ''
  emit('blocked', true)
  try {
    const incoming = await openCampusBus()
    if (!incoming) return
    const previous = snapshot.value
    if (previous && previous.owner !== incoming.owner) {
      snapshot.value = undefined
      clearBusSnapshot()
    }
    if (!incoming.trips && !incoming.reservations) {
      status.value = '本次未读取到班次或预约。'
      return
    }
    const updated = mergeBusSync(previous, incoming, new Date().toISOString())
    saveBusSnapshot(updated)
    snapshot.value = updated
    status.value = incoming.trips && incoming.reservations ? '校车数据已更新。' : '部分数据暂不可用，保留可用缓存。'
  } catch (error) {
    status.value = error instanceof Error ? error.message : '校车查询失败。'
  } finally {
    syncing.value = false
    emit('blocked', false)
  }
}
// #endif
</script>

<style scoped>
.screen { min-height: 100vh; background: var(--shell-bg); color: var(--shell-text); }
.content { max-width: 760px; margin: 0 auto; padding: 12px 14px 0; }
.controls, .row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
button { margin: 0; color: var(--shell-accent); background: var(--shell-selection); }
button::after { border: 0; }
.group { background: var(--shell-panel); border-radius: var(--shell-radius); padding: 12px; }
.controls { justify-content: flex-start; flex-wrap: wrap; margin-bottom: 8px; }
.controls button { padding: 0 8px; font-size: 12px; background: var(--shell-bg); color: var(--shell-muted); }
.controls .selected { color: var(--shell-accent); background: var(--shell-selection); }
.row { padding: 12px 0; min-height: 44px; }
.row + .row { border-top: 1px solid var(--shell-line); }
.time { font-size: 19px; font-weight: 700; font-variant-numeric: tabular-nums; }
.meta, .empty { display: block; color: var(--shell-muted); font-size: 12px; margin-top: 3px; }
.back { margin-bottom: 12px; }
.end { text-align: right; white-space: nowrap; }
.low { color: var(--shell-accent); font-weight: 700; }
</style>
