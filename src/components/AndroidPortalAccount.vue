<template>
  <view class="account-overlay" @click.self="close()">
    <view class="account-panel" role="dialog" aria-label="教务账号">
      <text class="account-title">教务账号</text>
      <template v-if="awaitingSms">
        <text class="account-status">{{ phone ? `验证码已发至 ${phone}` : '请输入短信验证码' }}</text>
        <input v-model="code" type="number" maxlength="10" placeholder="短信验证码" :disabled="busy" />
      </template>
      <template v-else-if="!savedAccount">
        <input v-model="username" maxlength="60" placeholder="学号" :disabled="busy" />
        <input v-model="password" password maxlength="256" placeholder="翱翔门户密码" :disabled="busy" />
      </template>
      <text v-else class="account-status">{{ savedAccount.username }} · {{ savedAccount.active ? '账号已保存' : '会话已过期' }}</text>
      <text v-if="message" class="account-status" role="status">{{ message }}</text>
      <button class="primary" :disabled="busy" @click="verify">
        {{ busy ? '验证中…' : awaitingSms ? '验证短信' : savedAccount ? '验证已保存账号' : '登录并保存账号' }}
      </button>
      <view class="account-actions">
        <button size="mini" @click="close()">取消</button>
        <button size="mini" @click="close('web')">使用校方网页登录</button>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { onUnmounted, ref } from 'vue'
import type { AndroidAccountStatus } from '../model/android-account'
import { beginAndroidAccount, cancelAndroidAccount, confirmAndroidAccount, renewAndroidAccount, resetAndroidBrowser }
  from '../model/android-account'

const props = defineProps<{ savedAccount?: AndroidAccountStatus }>()
const emit = defineEmits<{ close: [mode?: 'web' | 'verified', saved?: boolean] }>()
const username = ref('')
const password = ref('')
const code = ref('')
const phone = ref('')
const message = ref('')
const busy = ref(false)
const awaitingSms = ref(false)
let pending = true
let failures = 0

function close(mode?: 'web' | 'verified', saved?: boolean) {
  pending = false
  password.value = ''
  code.value = ''
  if (mode !== 'verified') cancelAndroidAccount()
  emit('close', mode, saved)
}

onUnmounted(() => {
  if (pending) cancelAndroidAccount()
  pending = false
})

async function verify() {
  if (busy.value) return
  const sms = awaitingSms.value
  if (sms && !/^\d{4,10}$/.test(code.value.trim())) {
    message.value = '请输入短信验证码。'
    return
  }
  if (!sms && !props.savedAccount && (!username.value.trim() || !password.value)) {
    message.value = '请输入学号和翱翔门户密码。'
    return
  }
  busy.value = true
  message.value = ''
  try {
    const result = sms ? await confirmAndroidAccount(code.value.trim())
      : props.savedAccount ? await renewAndroidAccount() : await beginAndroidAccount(username.value.trim(), password.value)
    if (!pending) return
    if (result.stage === 'sms') {
      awaitingSms.value = true
      phone.value = result.phone || ''
    } else if (result.stage === 'verified') {
      await resetAndroidBrowser()
      if (pending) close('verified', result.saved)
    } else if (result.stage === 'expired') {
      awaitingSms.value = false
      message.value = result.message || '短信验证已超时，请重新登录。'
    }
  } catch (error) {
    if (!pending) return
    message.value = error instanceof Error ? error.message : '统一认证失败。'
    if (!sms && ++failures >= 2) {
      uni.showToast({ title: message.value, icon: 'none' })
      close('web')
    }
  } finally {
    code.value = ''
    busy.value = false
  }
}
</script>

<style scoped>
.account-overlay { position: fixed; z-index: 25; inset: 0; display: flex; align-items: center; justify-content: center;
  padding: 16px; background: rgba(0, 0, 0, 0.45); }
.account-panel { width: min(100%, 440px); padding: 18px; box-sizing: border-box; border-radius: 20px;
  color: var(--shell-text); background: var(--shell-panel); }
.account-title, .account-status { display: block; margin-bottom: 12px; }
.account-title { font-size: 19px; font-weight: 700; }
.account-status { color: var(--shell-muted); font-size: 13px; }
.account-panel input { height: 42px; margin-bottom: 10px; padding: 0 10px; border-radius: 8px; background: var(--shell-bg); }
.account-panel button { margin: 0; color: var(--shell-accent); background: var(--shell-selection); }
.account-panel button::after { border: 0; }
.account-panel .primary { width: 100%; margin-top: 8px; }
.account-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; }
</style>
