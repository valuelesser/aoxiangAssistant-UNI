<script setup lang="ts">
import { onShow, onHide } from '@dcloudio/uni-app'
import { pendingReminders, reminderKey } from './model/agenda'
import { loadAgenda, persistAgenda } from './model/agenda-storage'

let reminderTimer: ReturnType<typeof setInterval> | undefined

function deliverReminders() {
  try {
    const agenda = loadAgenda()
    const due = pendingReminders(agenda.checklists, Date.now())
    if (!due.length) return
    for (const checklist of due) checklist.reminded = reminderKey(checklist)
    persistAgenda(agenda)
    const title = due.length === 1 ? `清单提醒：${due[0].title}` : `有 ${due.length} 张清单到达提醒时间`
    uni.showToast({ title, icon: 'none', duration: 3000 })
  } catch (error) {
    console.warn('清单提醒状态无法读取或保存。', error instanceof Error ? error.message : '')
  }
}

onShow(() => {
  if (reminderTimer !== undefined) clearInterval(reminderTimer)
  deliverReminders()
  reminderTimer = setInterval(deliverReminders, 15_000)
})

onHide(() => {
  if (reminderTimer !== undefined) clearInterval(reminderTimer)
  reminderTimer = undefined
})
</script>
<style>
@import './app-shell.css';
</style>
