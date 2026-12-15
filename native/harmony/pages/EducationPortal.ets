import { common } from '@kit.AbilityKit';
import { webview } from '@kit.ArkWeb';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { clearBrowserSession, finishPortal, getPortalAccountMode, getPortalCampusService, getPortalEntry, getPortalGradeMode, getPortalRequestId,
  getPortalScript } from '../entryability/EducationPortal';
import { EducationAuthError, educationSessionUrl, obtainToken, SmsChallenge, startLogin, usableToken,
  validateSms, validateToken } from '../entryability/EducationAuth';
import { deviceId, readAccount, saveAccount } from '../entryability/EducationVault';

const CAMPUS_HTTPS = /^https:\/\/(?:[a-z0-9-]+\.)*nwpu\.edu\.cn(?::443)?(?:[/?#]|$)/;
const STUDENT_PAGE = /^https:\/\/jwxt\.nwpu\.edu\.cn(?::443)?\/student\/(?!sso-login(?:[/?#]|$)|login(?:[/?#]|$))/;
const COURSE_URL = 'https://jwxt.nwpu.edu.cn/student/for-std/course-table';
const GRADES_URL = 'https://jwxt.nwpu.edu.cn/student/for-std/grade/sheet/';
const NETWORK_ORIGIN = /^https:\/\/zizhu\.nwpu\.edu\.cn:8900(?:[/?#]|$)/;
const NETWORK_HOME = /^https:\/\/zizhu\.nwpu\.edu\.cn:8900\/home\/?(?:[?#]|$)/;
const CARD_PAGE = /^https:\/\/yktapp\.nwpu\.edu\.cn(?::443)?\/(?:plat(?:[/?#]|$)|jfdt\/)/;
const BUS_PAGE = /^https:\/\/hq-bus\.nwpu\.edu\.cn(?::443)?\/h5(?:[/?#]|$)/;
const CAS_LOGIN = /^https:\/\/uis\.nwpu\.edu\.cn(?::443)?\/cas\/login(?:[/?#]|$)/;

@Entry
@Component
struct EducationPortal {
  private controller: webview.WebviewController = new webview.WebviewController();
  private entry: string = getPortalEntry();
  private requestId: number = getPortalRequestId();
  private readTimer: number = -1;
  private generation: number = 0;
  private completed: boolean = false;
  private openedTargetPage: boolean = false;
  private gradeMode: boolean = getPortalGradeMode();
  private campusService: string = getPortalCampusService();
  private installation: string = '';
  private verifiedBusAccount: string = '';
  private busToken: string = '';
  private challenge: SmsChallenge | undefined;
  private authenticationAttempt: number = 0;
  private failures: number = 0;
  private credentialEntry: string = getPortalEntry();
  @State collecting: boolean = false;
  @State initializing: boolean = true;
  @State accountMode: boolean = getPortalAccountMode();
  @State verifying: boolean = false;
  @State awaitingSms: boolean = false;
  @State username: string = '';
  @State password: string = '';
  @State code: string = '';
  @State authMessage: string = '';
  @State maskedPhone: string = '';
  @State notice: string = '';
  @State knownAccount: string = '';
  @State busAtCas: boolean = false;

  private abilityContext(): common.UIAbilityContext {
    return this.getUIContext().getHostContext() as common.UIAbilityContext;
  }

  async aboutToAppear(): Promise<void> {
    try {
      if (this.campusService === 'network') return;
      if (this.campusService === 'bus') this.installation = deviceId(this.abilityContext());
      const account = await readAccount(this.abilityContext());
      if (this.completed) return;
      if (account) {
        this.knownAccount = account.username;
        this.username = account.username;
        if (this.campusService === 'bus') this.verifiedBusAccount = account.username;
      }
      if (!this.accountMode && account && usableToken(account.token)) {
        if (this.campusService === 'bus') {
          this.busToken = account.token;
          hilog.info(0x0001, 'AoxiangPortal', 'Bus starting with saved unified token');
        }
        this.entry = this.campusService === 'electricity'
          ? this.credentialEntry + '&idToken=' + encodeURIComponent(account.token)
          : educationSessionUrl(this.credentialEntry, account.token);
      } else if (this.campusService === 'bus') {
        this.entry = educationSessionUrl(this.credentialEntry, '');
        hilog.info(0x0001, 'AoxiangPortal', 'Bus trying existing browser SSO');
      } else if (!this.accountMode && account && !this.campusService) {
        this.accountMode = true;
        this.authMessage = '统一会话已过期，请重新验证账号，或使用校方网页登录。';
      }
    } catch {
      this.close('error:无法初始化校园服务。');
    } finally {
      this.initializing = false;
    }
  }

  private clearLoginFields(): void {
    this.authenticationAttempt++;
    this.challenge = undefined;
    this.password = '';
    this.code = '';
    this.maskedPhone = '';
    this.awaitingSms = false;
    this.verifying = false;
  }

  private showWebLogin(url: string = ''): void {
    this.clearLoginFields();
    this.busAtCas = false;
    if (!url && this.campusService === 'bus') this.busToken = '';
    this.entry = url || (this.campusService === 'bus' ? educationSessionUrl(this.credentialEntry, '') : this.credentialEntry);
    this.accountMode = false;
  }

  private async verifySavedAccount(): Promise<void> {
    if (this.verifying || this.completed) return;
    const attempt = ++this.authenticationAttempt;
    this.verifying = true;
    const saved = await readAccount(this.abilityContext());
    if (attempt !== this.authenticationAttempt) return;
    this.verifying = false;
    if (!saved) {
      this.authMessage = '未能读取保存的密码，请重新输入账号和密码。';
      return;
    }
    this.username = saved.username;
    this.password = saved.password;
    await this.verifyAccount();
  }

  private fallBackToWebLogin(): boolean {
    if (this.campusService === 'bus') {
      if (!this.entry.includes('&idToken=')) return false;
      const ssoEntry = educationSessionUrl(this.credentialEntry, '');
      try {
        this.controller.loadUrl(ssoEntry);
        this.entry = ssoEntry;
        this.busToken = '';
        hilog.info(0x0001, 'AoxiangPortal', 'Bus retrying with browser SSO');
        return true;
      } catch {
        return false;
      }
    }
    if (!this.entry.startsWith('https://uis.nwpu.edu.cn/cas/login?') &&
      !(this.campusService === 'electricity' && this.entry.includes('&idToken='))) return false;
    try {
      this.controller.loadUrl(this.credentialEntry);
      this.entry = this.credentialEntry;
      return true;
    } catch {
      return false;
    }
  }

  private async verifyAccount(): Promise<void> {
    if (this.verifying || this.initializing || this.completed) return;
    const username = this.username.trim();
    const password = this.password;
    if (!username || !password) {
      this.authMessage = '请输入学号和翱翔门户密码。';
      return;
    }
    if (this.knownAccount && username !== this.knownAccount) {
      this.authMessage = '请先在课表页清除当前账号，再登录其他账号。';
      return;
    }
    const code = this.code.trim();
    this.code = '';
    const challenge = this.challenge;
    if (challenge && (!/^\d{4,10}$/.test(code) || Date.now() - challenge.startedAt >= 300000)) {
      if (Date.now() - challenge.startedAt >= 300000) {
        this.challenge = undefined;
        this.awaitingSms = false;
        this.authMessage = '短信验证已超时，请重新开始登录。';
      } else {
        this.authMessage = '请输入短信验证码。';
      }
      return;
    }
    this.verifying = true;
    this.authMessage = '';
    const attempt = ++this.authenticationAttempt;
    try {
      const context = this.abilityContext();
      const installation = deviceId(context);
      let state: string;
      if (challenge) {
        await validateSms(challenge, code);
        if (attempt !== this.authenticationAttempt) return;
        this.challenge = undefined;
        this.awaitingSms = false;
        state = challenge.state;
      } else {
        const login = await startLogin(username, password, installation);
        if (attempt !== this.authenticationAttempt) return;
        const next = login.challenge;
        if (next) {
          this.challenge = next;
          this.awaitingSms = true;
          this.maskedPhone = next.maskedPhone;
          return;
        }
        state = login.state;
      }
      const token = await obtainToken(username, password, installation, state);
      if (attempt !== this.authenticationAttempt) return;
      const verified = await validateToken(token);
      if (attempt !== this.authenticationAttempt) return;
      if (!verified) throw new EducationAuthError('统一会话验证失败，请使用校方网页登录。');
      clearBrowserSession();
      const saved = await saveAccount(context, { username, password, token });
      if (attempt !== this.authenticationAttempt) return;
      if (this.campusService === 'bus') {
        this.verifiedBusAccount = username;
        this.busToken = token;
      }
      this.notice = saved ? '账号已加密保存。' : '本次会话可用，账号未能加密保存。';
      hilog.info(0x0001, 'AoxiangPortal', 'Unified account verified, stored=%{public}s', saved ? 'yes' : 'no');
      this.showWebLogin(educationSessionUrl(this.credentialEntry, token));
    } catch (error) {
      if (attempt !== this.authenticationAttempt) return;
      this.authMessage = error instanceof EducationAuthError ? error.message : '统一认证请求失败，请使用校方网页登录。';
      if (!challenge) {
        this.failures++;
        if (this.failures >= 2) {
          this.notice = this.authMessage;
          this.showWebLogin();
        }
      }
    } finally {
      if (attempt === this.authenticationAttempt) this.verifying = false;
    }
  }

  private stopCollecting(): void {
    this.generation++;
    clearTimeout(this.readTimer);
    this.collecting = false;
  }

  private close(message: string): void {
    if (this.completed) return;
    this.completed = true;
    this.clearLoginFields();
    this.stopCollecting();
    finishPortal(this.requestId, message);
    const context = this.abilityContext();
    void context.terminateSelf().catch(() => {});
  }

  private async collect(url: string): Promise<void> {
    if (this.campusService) {
      if (!this.completed && !this.collecting && this.isServicePage(url)) {
        this.collecting = true;
        await this.pollService(++this.generation, Date.now() + 90000);
      }
      return;
    }
    if (this.collecting || this.completed || !STUDENT_PAGE.test(url)) return;
    const target = this.gradeMode ? GRADES_URL : COURSE_URL;
    if (!this.openedTargetPage && !url.startsWith(target)) {
      this.openedTargetPage = true;
      try {
        this.controller.loadUrl(target);
        return;
      } catch {
        hilog.warn(0x0001, 'AoxiangPortal', 'Cannot navigate to the timetable');
      }
    }
    hilog.info(0x0001, 'AoxiangPortal', 'Started %{public}s collection', this.gradeMode ? 'grades' : 'timetable');
    this.collecting = true;
    const generation = ++this.generation;
    const deadline = Date.now() + 70000;
    try {
      // Return immediately from the injected call. Read the eventual value on this same document.
      const script = this.gradeMode
        ? `(${getPortalScript()})(${JSON.stringify(deviceId(this.abilityContext()))})` : getPortalScript();
      await this.controller.runJavaScript(`window.__aoxiangPortalResult = ''; void (${script}); true;`);
      await this.readResult(generation, deadline);
    } catch {
      if (generation === this.generation) this.close('error:无法启动教务数据采集。');
    }
  }

  private isServicePage(url: string): boolean {
    if (this.campusService === 'bus') return BUS_PAGE.test(url);
    return this.campusService === 'network' ? NETWORK_HOME.test(url) : CARD_PAGE.test(url);
  }

  private seedBusIdentity(): ScriptItem[] {
    if (this.campusService !== 'bus' || !this.verifiedBusAccount) return [];
    const account = JSON.stringify(this.verifiedBusAccount);
    return [{
      scriptRules: ['https://hq-bus.nwpu.edu.cn'],
      script: `(() => {
        if (location.origin !== 'https://hq-bus.nwpu.edu.cn' || window.top !== window) return;
        try {
          const account = ${account};
          const confirmed = localStorage.getItem('aoxiang.bus-confirmed:' + account);
          localStorage.setItem('NO', confirmed || account);
        } catch {}
      })();`
    }];
  }

  private async pollService(generation: number, deadline: number): Promise<void> {
    if (generation !== this.generation) return;
    try {
      if (!this.isServicePage(this.controller.getUrl())) {
        this.stopCollecting();
        return;
      }
      const argument = this.campusService === 'bus'
        ? [this.installation, this.verifiedBusAccount, this.busToken].map(value => JSON.stringify(value)).join(',')
        : JSON.stringify(this.campusService);
      const raw = await this.controller.runJavaScript(`(${getPortalScript()})(${argument})`);
      if (generation !== this.generation) return;
      const result = raw && raw !== 'null' ? JSON.parse(raw) as string : '';
      if (typeof result === 'string' && result.startsWith('{"ok":false')) {
        if (this.campusService === 'bus') {
          const reason = result.includes('"stage":"account"') ? 'account' : result.includes('"stage":"session"') ? 'session' : 'query';
          hilog.warn(0x0001, 'AoxiangPortal', 'Bus query failed at %{public}s', reason);
          if (reason === 'session' && this.fallBackToWebLogin()) return;
        }
        this.close(result);
        return;
      }
      if (typeof result === 'string' && result.startsWith('{"ok":true,')) {
        try {
          webview.WebCookieManager.saveCookieSync();
        } catch { /* The current browser session remains available. */ }
        hilog.info(0x0001, 'AoxiangPortal', 'Collected campus service result');
        this.close(result);
        return;
      }
    } catch {
      if (generation !== this.generation) return;
    }
    if (Date.now() > deadline) {
      if (this.campusService === 'bus') hilog.warn(0x0001, 'AoxiangPortal', 'Bus query timed out');
      this.close(this.campusService === 'bus' ? 'error:未读取到校车数据，请确认已登录校车页面。'
        : 'error:未读取到余额，请确认校方页面已登录并显示账户余额。');
      return;
    }
    this.readTimer = setTimeout(() => { void this.pollService(generation, deadline); }, 700);
  }

  private async readResult(generation: number, deadline: number): Promise<void> {
    if (generation !== this.generation) return;
    try {
      if (!STUDENT_PAGE.test(this.controller.getUrl())) {
        this.stopCollecting();
        return;
      }
      const value = await this.controller.runJavaScript('window.__aoxiangPortalResult || ""');
      if (generation !== this.generation) return;
      if (value && value !== '""' && value !== 'null') {
        const payload = JSON.parse(value) as string;
        if (typeof payload !== 'string' || !payload.startsWith('{"ok":') || payload.length > 1200000) {
          this.close('error:教务返回数据格式无效。');
          return;
        }
        if (payload.startsWith('{"ok":true,')) {
          if (!this.gradeMode) hilog.info(0x0001, 'AoxiangPortal', 'Exam table status %{public}s',
            payload.endsWith('"examRows":null}') ? 'unavailable' : 'received');
          try {
            webview.WebCookieManager.saveCookieSync();
          } catch {
            // Current WebView authentication remains available in memory.
          }
        } else {
          const stage = payload.match(/"stage":"(course-page|semester|student|timetable|session|size|grade-page|grade-terms|grade-student)"/)?.[1];
          hilog.warn(0x0001, 'AoxiangPortal', 'Collection failed at %{public}s', stage ?? 'unknown');
        }
        this.close(payload);
        return;
      }
      if (Date.now() >= deadline) {
        this.close('error:教务数据读取超时。');
        return;
      }
      this.readTimer = setTimeout(() => {
        void this.readResult(generation, deadline);
      }, 350);
    } catch {
      if (generation === this.generation) this.close('error:无法读取鸿蒙网页返回的教务数据。');
    }
  }

  onBackPress(): boolean {
    this.close('cancel');
    return true;
  }

  aboutToDisappear(): void {
    this.clearLoginFields();
    this.stopCollecting();
    finishPortal(this.requestId, 'cancel');
  }

  build() {
    Column() {
      Row({ space: 12 }) {
        Button('关闭').onClick(() => this.close('cancel'))
        Text(this.campusService === 'network' ? '校园网自助服务'
          : this.campusService === 'electricity' ? '一卡通电量查询'
          : this.campusService === 'bus' ? '校车班次与预约'
          : this.gradeMode ? (this.collecting ? '正在读取成绩…' : '教务登录与成绩同步')
          : (this.collecting ? '正在读取课表与考试…' : '教务登录与课表同步'))
          .fontSize(18)
          .fontWeight(FontWeight.Medium)
        if (this.campusService === 'bus' && !this.initializing && !this.accountMode && (this.busAtCas || !this.verifiedBusAccount)) {
          Button('门户账号').fontSize(13).onClick(() => {
            this.stopCollecting();
            this.authMessage = '验证后可保存统一会话，供之后的校车查询使用。';
            this.accountMode = true;
          })
        }
      }
      .width('100%')
      .padding(12)
      if (this.notice) {
        Text(this.notice).fontSize(14).padding({ left: 12, right: 12, bottom: 8 }).width('100%')
      }
      if (this.initializing) {
        LoadingProgress().width(32).height(32)
      } else if (this.accountMode) {
        Column({ space: 12 }) {
          Text('登录翱翔门户').fontSize(20).fontWeight(FontWeight.Medium)
          Text('账号验证成功后，登录信息将加密保存到本机。').fontSize(14)
          if (this.awaitingSms) {
            Text(this.maskedPhone ? `请输入发送至 ${this.maskedPhone} 的验证码` : '请输入短信验证码')
              .fontSize(14)
            TextInput({ placeholder: '短信验证码', text: this.code }).type(InputType.Number).maxLength(10)
              .enabled(!this.verifying).onChange(value => { this.code = value; })
          } else {
            TextInput({ placeholder: '学号', text: this.username }).maxLength(64)
              .enabled(!this.verifying).onChange(value => { this.username = value; })
            TextInput({ placeholder: '翱翔门户密码', text: this.password }).type(InputType.Password).maxLength(256)
              .enableAutoFill(false).enabled(!this.verifying).onChange(value => { this.password = value; })
          }
          if (this.authMessage) {
            Text(this.authMessage).fontSize(14)
          }
          Button(this.awaitingSms ? '验证' : '登录并保存').width('100%').enabled(!this.verifying)
            .onClick(() => { void this.verifyAccount(); })
          if (this.knownAccount && !this.awaitingSms) {
            Button('使用已保存密码验证').width('100%').enabled(!this.verifying)
              .onClick(() => { void this.verifySavedAccount(); })
          }
          Button('使用校方网页登录').width('100%').onClick(() => this.showWebLogin())
        }
        .alignItems(HorizontalAlign.Start)
        .padding(16)
        .width('100%')
      } else {
        Web({ src: this.entry, controller: this.controller })
        .width('100%')
        .layoutWeight(1)
        .fileAccess(false)
        .enableAutoFill(false)
        .domStorageAccess(true)
        .javaScriptOnDocumentStart(this.seedBusIdentity())
        .mixedMode(MixedMode.None)
        .onLoadIntercept(event => event.data.isMainFrame() &&
          !(this.campusService === 'network' ? NETWORK_ORIGIN : CAMPUS_HTTPS).test(event.data.getRequestUrl()))
        .onPageBegin(() => {
          this.busAtCas = false;
          this.stopCollecting();
        })
        .onPageEnd(event => {
          if (this.campusService === 'bus' && CAS_LOGIN.test(event.url)) {
            this.busAtCas = true;
            hilog.info(0x0001, 'AoxiangPortal', 'Bus reached university CAS page');
          }
          void this.collect(event.url);
        })
        .onSslErrorEventReceive(event => event.handler.handleCancel())
        .onErrorReceive(event => {
          if (event.request.isMainFrame() && !this.fallBackToWebLogin()) {
            this.close('error:校园服务网页加载失败，请检查网络后重试。');
          }
        })
        .onHttpErrorReceive(event => {
          const status = event.response.getResponseCode();
          if (event.request.isMainFrame() && (status === 401 || status === 403) &&
            (this.campusService === 'bus' || CAS_LOGIN.test(event.request.getRequestUrl()))) this.fallBackToWebLogin();
        })
      }
    }
    .width('100%')
    .height('100%')
  }
}
