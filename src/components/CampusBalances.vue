<template>
  <view class="balances">
    <slot />
    <view v-for="item in services" :key="item.id" class="balance">
      <view class="balance-heading">
        <text>{{ item.name }}</text>
        <!-- #ifdef APP-HARMONY || APP-PLUS -->
        <button size="mini" :disabled="Boolean(active) || props.disabled" @click="refresh(item.id)">
          {{ active === item.id ? '读取中…' : '查询' }}
        </button>
        <!-- #endif -->
      </view>
      <view class="balance-reading">
        <text class="balance-value">{{ snapshot(item.id)?.value.toFixed(2) ?? '--' }}</text>
        <text class="balance-unit">{{ item.unit }}</text>
      </view>
      <text v-if="item.id === 'electricity' && isLow" class="balance-caption low">低于 {{ threshold }} 度</text>
      <!-- #ifdef APP-HARMONY || APP-PLUS -->
      <text v-if="status[item.id]" class="balance-caption" role="status">{{ status[item.id] }}</text>
      <text v-else-if="recent(item.id)" class="balance-caption">同步于 {{ recent(item.id) }}</text>
      <!-- #endif -->
      <button v-if="item.id === 'electricity'" class="threshold-entry" size="mini" @click="editThreshold">
        提醒阈值 {{ threshold }} 度
      </button>
    </view>
    <view v-if="editing" class="threshold-form">
      <label>低电量提醒阈值
        <input v-model="draft" type="digit" placeholder="输入度数" />
      </label>
      <view class="threshold-actions">
        <button size="mini" @click="editing = false">取消</button>
        <button size="mini" @click="applyThreshold">保存</button>
      </view>
      <text v-if="thresholdError" class="balance-caption low" role="status">{{ thresholdError }}</text>
    </view>
    <!-- #ifdef H5 -->
    <text v-if="!props.demo" class="balance-caption balance-note">联网查询请使用安卓或鸿蒙版。</text>
    <!-- #endif -->
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { balanceServices, validBalance } from '../model/campus-balances'
import type { BalanceService, BalanceSnapshot } from '../model/campus-balances'
// #ifdef APP-HARMONY || APP-PLUS
import { electricitySettling, readBalance, readThreshold, saveBalance, saveThreshold } from '../model/campus-balances'
import { openCampusBalance } from '../model/portal-app'
// #endif

const props = defineProps<{ pageActive: boolean; demo?: boolean; disabled?: boolean }>()
const emit = defineEmits<{ busy: [value: boolean] }>()
const services = [...balanceServices].reverse()
const balances = ref<Partial<Record<BalanceService, BalanceSnapshot>>>({})
const threshold = ref(10)
const draft = ref('')
const editing = ref(false)
const thresholdError = ref('')
// #ifdef APP-HARMONY || APP-PLUS
const active = ref<BalanceService>()
const status = ref<Partial<Record<BalanceService, string>>>({})
watch(() => props.pageActive, value => {
  if (!value) return
  try {
    balances.value = { electricity: readBalance('electricity'), network: readBalance('network') }
    threshold.value = readThreshold()
    status.value = {}
  } catch {
    status.value = { network: '本地余额读取失败。', electricity: '本地电量读取失败。' }
  }
}, { immediate: true })

async function refresh(service: BalanceService) {
  if (active.value || props.disabled) return
  if (service === 'electricity' && electricitySettling()) {
    status.value[service] = '一卡通结算中，01:00 后可查询。'
    return
  }
  status.value[service] = ''
  active.value = service
  emit('busy', true)
  try {
    const value = await openCampusBalance(service)
    if (value !== undefined) balances.value[service] = saveBalance(service, value)
  } catch (error) {
    status.value[service] = error instanceof Error ? error.message : '余额查询失败。'
  } finally {
    active.value = undefined
    emit('busy', false)
  }
}

function recent(service: BalanceService) {
  const saved = snapshot(service)
  return saved ? new Date(saved.updatedAt).toLocaleString('zh-CN', { hour12: false }) : ''
}
// #endif

function snapshot(service: BalanceService): BalanceSnapshot | undefined {
  // #ifdef H5
  if (props.demo) return { value: service === 'electricity' ? 8.6 : -2.5, updatedAt: '' }
  // #endif
  return balances.value[service]
}

const isLow = computed(() => {
  const value = snapshot('electricity')?.value
  return value !== undefined && value < threshold.value
})

function editThreshold() {
  draft.value = String(threshold.value)
  thresholdError.value = ''
  editing.value = true
}

function applyThreshold() {
  const value = Number(draft.value)
  if (!draft.value.trim() || !validBalance('electricity', value)) {
    thresholdError.value = '请输入有效的度数。'
    return
  }
  try {
    // #ifdef APP-HARMONY || APP-PLUS
    saveThreshold(value)
    // #endif
    threshold.value = value
    editing.value = false
  } catch {
    thresholdError.value = '保存失败，请重试。'
  }
}
</script>

<style scoped>
.balances { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.balance { padding: 13px; min-width: 0; border-top: 1px solid var(--shell-line); }
.balance + .balance { border-left: 1px solid var(--shell-line); }
.balance-heading, .threshold-actions { display: flex; align-items: center; justify-content: space-between; gap: 4px; }
.balance-heading { font-size: 14px; font-weight: 650; }
.balance-heading button, .threshold-entry, .threshold-actions button { margin: 0; padding: 0 7px;
  color: var(--shell-accent); background: var(--shell-selection); border-radius: 9px; }
.balance-heading button::after, .threshold-entry::after, .threshold-actions button::after { border: 0; }
.balance-reading { margin-top: 7px; }
.balance-value { font-size: 24px; font-weight: 700; font-variant-numeric: tabular-nums; }
.balance-unit, .balance-caption { font-size: 12px; color: var(--shell-muted); }
.balance-unit { margin-left: 4px; }
.balance-caption { display: block; margin-top: 4px; overflow-wrap: anywhere; }
.balance-caption.low { color: #a62738; }
.dark .balance-caption.low { color: #ff9ba7; }
.threshold-entry { display: inline-block; margin-top: 7px; }
.threshold-form, .balance-note { grid-column: 1 / -1; }
.balance-note { margin: 0; padding: 0 13px 13px; }
.threshold-form { padding: 12px; border-radius: var(--shell-radius); background: var(--shell-panel); }
.threshold-form input { padding: 5px 8px; margin: 8px 0; border-radius: 7px; background: var(--shell-bg); }
.threshold-actions { justify-content: flex-end; }
</style>
