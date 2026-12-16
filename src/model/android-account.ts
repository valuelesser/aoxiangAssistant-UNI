const accountClass = 'com.valuelesser.aoxiangassistant.uniapp.EducationAccount'
const installationKey = 'education-installation-v1'

export type AndroidAccountStatus = { username: string; active: boolean }
export type AndroidAccountReply = {
  stage: 'sms' | 'verified' | 'cleared' | 'expired' | 'error'
  phone?: string
  message?: string
  saved?: boolean
}

export function androidInstallation(): string {
  const stored = uni.getStorageSync(installationKey)
  if (typeof stored === 'string' && /^[a-f0-9]{32}$/.test(stored)) return stored
  const generated = plus.android.invoke('com.valuelesser.aoxiangassistant.uniapp.PortalWebView', 'installationId')
  if (typeof generated !== 'string' || !/^[a-f0-9]{32}$/.test(generated)) throw new Error('无法初始化校园服务。')
  uni.setStorageSync(installationKey, generated)
  return generated
}

export function androidAccountStatus(): AndroidAccountStatus | undefined {
  const data = plus.android.invoke(accountClass, 'status', plus.android.runtimeMainActivity())
  return typeof data === 'string' && data ? JSON.parse(data) : undefined
}

export function androidAccountEntry(service: 'education' | 'electricity'): string {
  const entry = Reflect.apply(plus.android.invoke, plus.android,
    [accountClass, 'entry', plus.android.runtimeMainActivity(), service])
  return typeof entry === 'string' ? entry : ''
}

function request(method: string, args: unknown[]): Promise<AndroidAccountReply> {
  return new Promise((resolve, reject) => {
    const callback = plus.android.implements('android.webkit.ValueCallback', {
      onReceiveValue(raw: string) {
        try {
          const reply = JSON.parse(raw) as AndroidAccountReply
          if (reply.stage === 'error') throw new Error(reply.message || '教务账号操作失败。')
          resolve(reply)
        } catch (error) {
          reject(error)
        }
      },
    })
    const posted = Reflect.apply(plus.android.invoke, plus.android, [accountClass, method, ...args, callback])
    if (posted !== true) reject(new Error('无法启动安卓教务账号操作。'))
  })
}

export function beginAndroidAccount(username: string, password: string) {
  return request('begin', [plus.android.runtimeMainActivity(), username, password, androidInstallation()])
}

export function renewAndroidAccount() {
  return request('renew', [plus.android.runtimeMainActivity(), androidInstallation()])
}

export function confirmAndroidAccount(code: string) {
  return request('confirm', [plus.android.runtimeMainActivity(), code])
}

export function resetAndroidBrowser() {
  return request('resetBrowser', [])
}

export function clearAndroidAccount() {
  return request('clear', [plus.android.runtimeMainActivity()])
}

export function cancelAndroidAccount() {
  plus.android.invoke(accountClass, 'cancel')
}
