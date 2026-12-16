<template>
  <view class="dock" aria-label="主导航">
    <button v-for="item in items" :key="item.page" class="dock-button"
      :class="{ selected: item.page === current }" :aria-current="item.page === current ? 'page' : undefined"
      @click="select(item.page)">
      <view class="dock-icon" :class="`icon-${item.page}`" aria-hidden="true">
        <view></view><view></view><view></view>
      </view>
      <text>{{ item.label }}</text>
    </button>
  </view>
</template>

<script setup lang="ts">
import type { DockPage } from '../model/dock'

import { campusPagesAvailable } from '../model/campus-platform'

const props = defineProps<{ current: DockPage }>()
const emit = defineEmits<{ select: [page: DockPage] }>()
const items: Array<{ page: DockPage; label: string }> = [
  { page: 'home', label: '首页' },
  { page: 'index', label: '课表' },
  // #ifdef H5 || APP-HARMONY || APP-PLUS
  ...(campusPagesAvailable() ? [{ page: 'grades' as const, label: '成绩' }] : []),
  // #endif
  { page: 'agenda', label: '事项' },
  { page: 'manage', label: '管理' },
  { page: 'settings', label: '设置' },
]

function select(page: DockPage) {
  if (page !== props.current) emit('select', page)
}
</script>

<style scoped>
.dock { position: fixed; z-index: 18; bottom: calc(10px + env(safe-area-inset-bottom, 0px));
  left: 50%; transform: translateX(-50%); width: min(calc(100% - 28px), 440px);
  display: flex; gap: 2px; box-sizing: border-box; padding: 5px;
  border: 1px solid var(--shell-line); border-radius: 26px; background: var(--shell-dock);
  box-shadow: 0 8px 26px var(--shell-shadow); backdrop-filter: blur(20px); }
.dock-button { flex: 1; min-width: 0; min-height: 48px; display: flex; flex-direction: column;
  justify-content: center; align-items: center; gap: 3px; margin: 0; padding: 3px;
  border-radius: 21px; color: var(--shell-muted); background: transparent; font-size: 11px; line-height: 1.1; }
.dock-button::after { border: 0; }
.dock-button.selected { color: var(--shell-accent); background: var(--shell-selection); font-weight: 700; }
.dock-button:active { opacity: .65; }
.dock-icon { position: relative; width: 21px; height: 21px; box-sizing: border-box; }
.icon-home > view:first-child { position: absolute; top: 3px; left: 5px; width: 11px; height: 11px;
  border: solid currentColor; border-width: 1.6px 0 0 1.6px; border-radius: 2px; transform: rotate(45deg); }
.icon-home > view:nth-child(2) { position: absolute; inset: 8px 3px 2px; border: solid currentColor;
  border-width: 0 1.6px 1.6px; border-radius: 0 0 3px 3px; }
.icon-home > view:last-child { position: absolute; bottom: 3px; left: 9px; width: 3px; height: 6px;
  border-radius: 2px 2px 0 0; background: currentColor; }
.icon-index, .icon-agenda, .icon-manage { border: 1.6px solid currentColor; border-radius: 5px; }
.icon-index > view { position: absolute; background: currentColor; border-radius: 2px; }
.icon-index > view:first-child { left: 0; right: 0; top: 5px; height: 1.5px; }
.icon-index > view:nth-child(2), .icon-index > view:nth-child(3) { width: 2px; height: 4px; top: -2px; }
.icon-index > view:nth-child(2) { left: 4px; }
.icon-index > view:nth-child(3) { right: 4px; }
.icon-grades { display: flex; align-items: flex-end; justify-content: center; gap: 2px; padding-bottom: 2px; }
.icon-grades > view { width: 4px; background: currentColor; border-radius: 2px; height: 10px; }
.icon-grades > view:nth-child(2) { height: 17px; }
.icon-grades > view:nth-child(3) { height: 13px; }
.icon-agenda, .icon-manage { display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 2px; }
.icon-agenda > view, .icon-manage > view { width: 11px; height: 1.5px; border-radius: 2px; background: currentColor; }
.icon-agenda > view:last-child { width: 7px; margin-right: 4px; }
.icon-manage > view { position: relative; }
.icon-manage > view::before { content: ''; position: absolute; top: -1px; left: 2px; width: 3.5px; height: 3.5px;
  border-radius: 50%; background: currentColor; }
.icon-manage > view:nth-child(2)::before { left: 6px; }
.icon-settings { border: 2px dotted currentColor; border-radius: 50%; display: grid; place-items: center; }
.icon-settings > view:first-child { width: 7px; height: 7px; border: 1.5px solid currentColor; border-radius: 50%; }
.icon-settings > view:not(:first-child) { display: none; }
</style>
