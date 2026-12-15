import { common } from '@kit.AbilityKit';
import { webview } from '@kit.ArkWeb';
import { finishPortal, getPortalEntry, getPortalRequestId, getPortalScript } from '../entryability/EducationPortal';

const CAMPUS_HTTPS = /^https:\/\/(?:[a-z0-9-]+\.)*nwpu\.edu\.cn(?::443)?(?:[/?#]|$)/;
const STUDENT_PAGE = /^https:\/\/jwxt\.nwpu\.edu\.cn(?::443)?\/student\/(?!sso-login(?:[/?#]|$)|login(?:[/?#]|$))/;

@Entry
@Component
struct EducationPortal {
  private controller: webview.WebviewController = new webview.WebviewController();
  private entry: string = getPortalEntry();
  private requestId: number = getPortalRequestId();
  private readTimer: number = -1;
  private generation: number = 0;
  private completed: boolean = false;
  @State collecting: boolean = false;

  private stopCollecting(): void {
    this.generation++;
    clearTimeout(this.readTimer);
    this.collecting = false;
  }

  private close(message: string): void {
    if (this.completed) return;
    this.completed = true;
    this.stopCollecting();
    finishPortal(this.requestId, message);
    const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
    void context.terminateSelf().catch(() => {});
  }

  private async collect(url: string): Promise<void> {
    if (this.collecting || this.completed || !STUDENT_PAGE.test(url)) return;
    this.collecting = true;
    const generation = ++this.generation;
    const deadline = Date.now() + 70000;
    try {
      // Return immediately from the injected call. Read the eventual value on this same document.
      await this.controller.runJavaScript(`window.__aoxiangPortalResult = ''; void (${getPortalScript()});`);
      await this.readResult(generation, deadline);
    } catch {
      if (generation === this.generation) this.close('error:教务数据读取失败。');
    }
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
          try {
            webview.WebCookieManager.saveCookieSync();
          } catch {
            // Current WebView authentication remains available in memory.
          }
        }
        this.close(payload);
        return;
      }
      if (Date.now() >= deadline) {
        this.close('error:教务课表读取超时。');
        return;
      }
      this.readTimer = setTimeout(() => {
        void this.readResult(generation, deadline);
      }, 350);
    } catch {
      if (generation === this.generation) this.close('error:教务数据读取失败。');
    }
  }

  onBackPress(): boolean {
    this.close('cancel');
    return true;
  }

  aboutToDisappear(): void {
    this.stopCollecting();
    finishPortal(this.requestId, 'cancel');
  }

  build() {
    Column() {
      Row({ space: 12 }) {
        Button('关闭').onClick(() => this.close('cancel'))
        Text(this.collecting ? '正在读取课表与考试…' : '教务登录与课表同步')
          .fontSize(18)
          .fontWeight(FontWeight.Medium)
      }
      .width('100%')
      .padding(12)
      Web({ src: this.entry, controller: this.controller })
        .width('100%')
        .layoutWeight(1)
        .fileAccess(false)
        .enableAutoFill(false)
        .domStorageAccess(true)
        .mixedMode(MixedMode.None)
        .onLoadIntercept(event => !CAMPUS_HTTPS.test(event.data.getRequestUrl()) && event.data.isMainFrame())
        .onPageBegin(() => this.stopCollecting())
        .onPageEnd(event => {
          void this.collect(event.url);
        })
        .onSslErrorEventReceive(event => event.handler.handleCancel())
        .onErrorReceive(event => {
          if (event.request.isMainFrame()) this.close('error:教务网页加载失败，请检查网络后重试。');
        })
    }
    .width('100%')
    .height('100%')
  }
}
