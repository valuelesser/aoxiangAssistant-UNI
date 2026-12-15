import { webview } from '@kit.ArkWeb';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { getAbilityContext } from '@dcloudio/uni-app-runtime';
import { clearAccount } from './EducationVault';

const ENTRY = 'https://jwxt.nwpu.edu.cn/student/sso-login';
const ELECTRICITY = 'https://yktapp.nwpu.edu.cn/berserker-auth/cas/login/supwisdom?targetUrl=https%3A%2F%2Fyktapp.nwpu.edu.cn%2Fplat';
const NETWORK = 'https://zizhu.nwpu.edu.cn:8900/home';
const BUS = 'https://hq-bus.nwpu.edu.cn/h5/';
const CHUNK_SIZE = 16000;

let entryUrl = '';
let collectScript = '';
let result = '';
let offset = 0;
let active = false;
let requestId = 0;
let entryMode = false;
let gradeMode = false;
let campusService = '';

export function openPortal(url: string, script: string, accountMode: boolean = false, grades: boolean = false,
  service: string = ''): string {
  if (active || result) return '教务窗口正在使用中。';
  const context = getAbilityContext();
  const expected = service === 'electricity' ? ELECTRICITY : service === 'network' ? NETWORK : service === 'bus' ? BUS : ENTRY;
  if (!context || url !== expected) return '无法打开校园服务窗口。';
  entryUrl = url;
  collectScript = script;
  entryMode = accountMode;
  gradeMode = grades;
  campusService = service;
  active = true;
  const id = ++requestId;
  hilog.info(0x0001, 'AoxiangPortal', 'Opening campus sign-in');
  void context.startAbility({
    bundleName: context.abilityInfo.bundleName,
    abilityName: 'PortalAbility'
  }).catch(() => finishPortal(id, 'error:无法打开教务登录窗口。'));
  return '';
}

export function getPortalEntry(): string {
  return entryUrl;
}

export function getPortalAccountMode(): boolean {
  return entryMode;
}

export function getPortalGradeMode(): boolean {
  return gradeMode;
}

export function getPortalCampusService(): string {
  return campusService;
}

export function getPortalScript(): string {
  return collectScript;
}

export function getPortalRequestId(): number {
  return requestId;
}

export function finishPortal(id: number, message: string): void {
  if (!active || id !== requestId) return;
  active = false;
  entryUrl = '';
  collectScript = '';
  entryMode = false;
  gradeMode = false;
  campusService = '';
  result = message;
  offset = 0;
  hilog.info(0x0001, 'AoxiangPortal', 'Portal closed with status %{public}s',
    message === 'cancel' ? 'cancel' : message.startsWith('{"ok":true,') ? 'collected' : 'error');
}

export function readPortal(): string {
  if (!result) return '';
  if (result.length - offset > CHUNK_SIZE) {
    const end = offset + CHUNK_SIZE;
    const last = result.charCodeAt(end - 1);
    const safeEnd = last >= 0xD800 && last <= 0xDBFF ? end - 1 : end;
    const chunk = result.slice(offset, safeEnd);
    offset = safeEnd;
    return 'chunk:' + chunk;
  }
  const message = offset === 0 && (result === 'cancel' || result.startsWith('error:')) ? result
    : 'done:' + result.slice(offset);
  result = '';
  offset = 0;
  return message;
}

export function clearBrowserSession(): void {
  webview.WebviewController.initializeWebEngine();
  webview.WebCookieManager.clearAllCookiesSync();
  webview.WebCookieManager.saveCookieSync();
  webview.WebStorage.deleteAllData();
}

export function clearPortalSession(): boolean {
  const context = getAbilityContext();
  if (active || !context) return false;
  try {
    clearBrowserSession();
    clearAccount(context);
    hilog.info(0x0001, 'AoxiangPortal', 'Cleared browser session');
    return true;
  } catch {
    return false;
  }
}
