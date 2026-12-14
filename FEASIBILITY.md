# 翱翔助手跨平台版可行性调研

调研范围为 [RPD v1.1](RPD.md)，以安卓 2.6.0（`08e52fb`）为基线。调研日期为 2026-12-14。

RPD v1.2 后续确认的 M0 真机为 Android 12 和 HarmonyOS 7.0。校园 Wi-Fi、普通 Wi-Fi 和移动数据均进入原生在线验收范围。校方页面公网可达性是待真机核对的假设，现有编译结果未覆盖该项。[RPD 网络验收](RPD.md#网络验收)

## 结论

**可以启动开发。Android 和 HarmonyOS NEXT 的基础功能具备可行的工程路径，H5 离线体验也可独立交付。三个原生端的真实校园同步仍需实测，iOS 内测安装目前缺少签名与分发条件。** RPD 对 H5 在线能力以及后台和卡片的降级约定，避开了要求四端具备相同系统权限的问题。

首个开发里程碑应验证两台现有真机的「安装 → 校方登录 → 读取数据 → 杀进程后恢复 → 退出后清理」闭环。影响最大的是 uni-app 应用中原生 WebView 的导航、脚本返回值、会话保存和清理，以及对应校园服务实际是否接受该会话。页面、算法和数据格式可以在这一验证进行时并行开发。[uni-app WebView](https://uniapp.dcloud.net.cn/component/web-view) · [UTS 原生混编](https://uniapp.dcloud.net.cn/plugin/uts-plugin-hybrid.html)

## 已验证的证据

| 检查 | 结果 | 验证范围 |
| --- | --- | --- |
| `npm run type-check` | 通过 | 当前 uni-app 空壳。 |
| `npm run build:h5` | 通过，产出 `dist/build/h5/index.html` | H5 前端构建。体验站部署和离线行为待验证。 |
| 本地 `uni build -p app` | 通过，产出 `dist/build/app/app-service.js` | Android/iOS 共用前端资源。APK、IPA 由原生打包流程生成。 |
| 本地 `uni build -p app-harmony` | 通过，产出 `dist/build/app-harmony/app-service.js` | 鸿蒙前端资源。HAP 仍需工程组装、签名和真机安装。 |
| 本机原生工具 | 确认 DevEco Studio 目录可用，`devecocli` 为 `1.2.0-stable` | HBuilderX 未在所查默认位置确认，Android 的 Java/ADB/SDK 在常用位置或 PATH 未确认。 |
| 旧鸿蒙工程源码 | `Index.ets` 已用 ArkWeb 执行脚本、处理 Cookie 和结构化/网页回退；工程内存在 Form Extension | 可参考 ArkWeb 和卡片实现。实测范围仅包括静态源码检查，uni-app 联编与真机行为待验证。 |

CLI 成功意味着当前模板可生成各端前端资源。原生插件、校园账号、安装包签名及分发流程本次均未运行。[DCloud CLI 构建说明](https://uniapp.dcloud.net.cn/worktile/CLI.html) · [鸿蒙运行与打包](https://uniapp.dcloud.net.cn/tutorial/harmony/runbuild)

## RPD 功能逐项评估

| 范围 | 判断 | 验证重点 |
| --- | --- | --- |
| HOME-01、SCH-01、TODO-01、SET-01 的页面与本地管理 | **可实施** | 路由、主题、课表网格、月历、冲突和重复日程可共享实现。用相同日历和数据对比安卓截图，分别校验窄屏、大字体和安全区。系统提醒、在线刷新属于相应原生能力。 |
| AUTH-01、AUTH-02 统一认证与加密会话 | **原生端可实施，联调风险最高** | Android 复用上游 WebView/Keystore 行为；鸿蒙用 ArkWeb/HUKS；iOS 用 WKWebView/WKHTTPCookieStore/Keychain。逐端验证登录跳转、人工验证、Cookie/长期会话的恢复、旧账号状态清理，以及 Cookie 存储和原生 HTTP 请求的交接。平台文档提供 API，校方对实际客户端和会话的接受性需真机确认。 |
| SCH-02 课表同步、EXAM-01 考试 | **数据模型可先做，在线链路需真机验证** | 上游同时有门户课表请求和教务 WebView 采集路径。按基线分别验证两条路径，避免某一路成功后误判考试已一并更新。空数据、结构化不可用、解析失败和跨学期缓存要区分。 |
| GRADE-01 成绩、GPA 和班级排名 | **计算可实施，来源需真机验证** | 固定脱敏样例先验证加权、重修、通过制及部分学期保护。真实成绩、画像 GPA 和排名分别确认，单一来源成功只覆盖该来源的验收。 |
| ELEC-01、NET-01、BUS-01 校园服务 | **应用内查询可实施，三条链路分别验收** | 电量要区分结算、零值和采集失败；网费站点独立登录，验收余额和 Cookie 恢复；校车验收班次及本人预约记录，确认注销后 WebView 站点身份清除。用现有资料确认字段映射，并用真实账号各跑一条完整闭环。 |
| SCH-03 文件和二维码 | **可实施，需要平台文件适配** | 一份解析器处理备份 JSON、上游压缩二维码和纯 JSON 二维码。Android/iOS 使用文档选择器适配或插件，鸿蒙校验目标版本的文件 API。H5 首版支持本地文件导入和导出；浏览器扫码属于额外实现。按中文、边界大小和导出回读验收。 |
| BG-01、WIDGET-01 和系统通知 | **能力存在，跨端触发行为有差异** | Android 精确闹钟受权限约束；iOS 后台任务最早时间只表示调度下限；鸿蒙卡片定时刷新受系统规则约束。首版优先前台同步和应用内状态；卡片、锁屏调度和重启恢复评估后按端交付。 |
| SET-01 关于与更新 | **关于可实施，更新入口依赖分发渠道** | 内测先显示版本和构建编号。各端在正式渠道确定后对接对应更新入口。 |

关键平台依据：[WKHTTPCookieStore](https://developer.apple.com/documentation/webkit/wkhttpcookiestore) · [Keychain](https://developer.apple.com/documentation/security/keychain-services) · [HUKS](https://developer.huawei.com/consumer/en/doc/harmonyos-references/js-apis-huks/) · [文件选择](https://uniapp.dcloud.net.cn/api/media/file) · [扫码支持](https://uniapp.dcloud.net.cn/api/system/barcode) · [Android 闹钟](https://developer.android.com/develop/background-work/services/alarms) · [iOS 后台调度](https://developer.apple.com/documentation/backgroundtasks/bgtaskrequest/earliestbegindate) · [鸿蒙卡片刷新](https://developer.huawei.com/consumer/en/doc/harmonyos-guides/form-refresh-and-data-interaction/)

## 关键边界

### 认证和存储复用

安卓上游的 `AxxtSession.java`、`MainActivity.java` 和 `NetworkFeeSession.java` 提供了验证、恢复、加密及失效回退的基线。旧鸿蒙工程的 `CredentialStore.ets` 将账号密码用 Base64 编码后存入 Preferences，**新项目需要独立实现 HUKS 加密存储**。旧工程可以提供 ArkWeb 导航和采集实现参考。安全存储是上线前的独立验收项，应验证重启恢复、退出删除和账号切换隔离。[安卓上游源码](https://github.com/Lorcas-Zephyr/aoxiang-assistant/tree/08e52fbd825170eaab50fc4f397e06d954fef89c/app/src/main) · [HUKS](https://developer.huawei.com/consumer/en/doc/harmonyos-references/js-apis-huks/)

上游 `docs/API.md` 开头标注的是较早版本，实施时以 2.6.0 源码的实际分支为准。`REA` 适合补充字段和异常响应样例；预算和验收仍需考虑校方改版、会话到期、校园网可达性以及账号权限。对比时记录服务、数据来源、网络类型和结果，用脱敏字段样例复现解析问题。[上游接口文档](https://github.com/Lorcas-Zephyr/aoxiang-assistant/blob/08e52fbd825170eaab50fc4f397e06d954fef89c/docs/API.md)

### H5 在线登录与离线体验

H5 可以交付周课表、月历、学期和课程管理、文件导入导出、日程与清单。建议 M0 测试「访问 HTTPS 网址后断网重新打开」和「刷新或重开同一浏览器后读取数据」两个场景。前者需要缓存应用资源，例如 Service Worker，后者可以用 IndexedDB。导出用于备份浏览器本地数据。[Service Worker](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers) · [IndexedDB](https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Client-side_APIs/Client-side_storage)

H5 体验站与校园业务站点是不同来源。若站点没有为体验站提供允许携带凭据的跨域访问或授权接口，网页无法直接复用原生端在目标站点 WebView 内完成的同源采集。即便能打开校方登录页面，能否把已认证的数据结果回传仍是单独的问题。本次未检测校方线上响应头。按 RPD 先以 H5 离线版为可交付基线，真实在线能力在确认校方接口与浏览器支持后评估。[同源策略](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Same-origin_policy) · [携带凭据的 CORS 请求](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS#requests_with_credentials)

### 三端原生包与分发

- **Android**可通过 HBuilderX 云打包或配置 Android 原生打包链路。M0 的第一个产物应是新包名的可安装 APK，并验证加入 UTS 后仍可出包。[DCloud App 打包](https://uniapp.dcloud.net.cn/tutorial/app-env.html)
- **HarmonyOS NEXT**可用 HBuilderX 与 DevEco 流程，需求方已有自行签名条件。M0 需实际向目标机安装 HAP，验证包名和签名匹配，以及 ArkWeb/HUKS 插件联编。[鸿蒙运行与打包](https://uniapp.dcloud.net.cn/tutorial/harmony/runbuild)
- **iOS**技术上可用 UTS/Swift 和原生 WebKit。Windows 侧可评估 DCloud 云端自定义基座或云打包；本地原生插件联调需要 macOS/Xcode。当前缺少可用签名和内测分发条件，iOS 安装验收因此阻塞。若采用 TestFlight，还要安排开发者团队、App Store Connect 构建上传和外部测试审批流程。[iOS UTS 开发](https://uniapp.dcloud.net.cn/tutorial/run/uts-development-ios.html) · [DCloud UTS 插件](https://uniapp.dcloud.net.cn/plugin/uts-plugin.html) · [Apple 外部测试](https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers/)

## 建议的 M0 验证顺序

1. **先出可安装包。** 为 Android 和鸿蒙定新包名，固定 HBuilderX/编译器、DevEco 及目标 SDK 版本。在现有真机安装空壳，并在包内验证一个 UTS 原生调用以及读写后主动清理的一次安全存储操作。
2. **跑一条真实教务闭环。** 用户在两台真机完成合法登录和需要的人工验证。验证读取同一学期课表和一项成绩、重启后会话恢复、失败后回退以及退出后清理。接受标准是来源与上游相同、脱敏结果一致且旧账号状态已清除。
3. **分开检查三项校园服务。** 验证电量读取、网费独立登录和恢复、校车班次与本人预约读取。各记录一次成功和一次失效或不可用行为。之后扩展考试、排名与完整的学期缓存用例。
4. **独立推进共享功能和 H5。** 先完成周课表、文件回读、离线重开和清单等可验证流程。iOS 并行推进签名渠道，准备好后用同一套真实业务闭环验收 WebKit 适配。

RPD 的目标和范围可以保持。实施验收时建议明确三点：首次登录触发的是应用内的非阻塞同步；定时唤醒、系统到期通知和卡片刷新按平台能力记录；「iOS 前端已编译」与「iOS 测试者已安装」应有独立状态。
