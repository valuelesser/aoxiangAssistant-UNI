# 翱翔助手 · uni-app

此目录来自远程分支 `codex/uniapp-release-v3.0.1` 的 `86c7189a`，当前仓库从这里构建 HarmonyOS。HarmonyOS 使用 `app-harmony` 编译目标和 `ao-campus` UTS 插件。目录内 Android 桥接代码对应上游的原生 Android 宿主，当前仓库的 Android APK 仍由根目录的既有工程构建。

## 本地构建

需要 Node.js 20+、JDK 17 和 Android SDK。HarmonyOS 签名 HAP 需要 HBuilderX/DevEco Studio、HarmonyOS SDK 与发布签名。

```bash
npm ci
npm test
npm run build
npm run build:app
npm run build:harmony
```

Linux glibc 构建使用锁文件中的 DCloud UTS 原生编译器 `gnu/glibc` 标记；保留该标记后使用 `npm ci` 安装，无需额外手工下载二进制。

在本仓库使用 [鸿蒙打包脚本](../scripts/build-harmony-preview.ps1) 构建未签名 HAP。鸿蒙包名沿用 `com.valuelesser.aoxiangassistant.uniapp`。v1.0.1 的课表、考试、事项、成绩和校园服务缓存会在新版首次读取时迁移。手动同步复用原生校园服务窗口和 ArkWeb 会话，可使用原先保存在 HUKS 的教务账号。退出校园账号时会清除该凭据和网页会话。

## 页面与数据

首页、周/月课表、成绩、清单/日程/考试、学期课程管理、校车、设置与备份均由 `src/components/` 和 `src/pages/` 提供。页面采用本地快照首屏；校方结构化接口和页面回退采集代码位于 `src/assets/`，账号密码不进入应用备份或卡片快照。成绩提醒按课程最终分数、绩点和学分比较并合并重复课程；不完整成绩页不会覆盖完整成绩。课表更新保留本地课程、手动日程、个性化节次时间和未能确认完整的数据。

关闭事项后，事项导航、首页待办、日程展示、事项系统提醒与桌面卡片日程随之停用；现有清单和日程数据仍保留，可重新打开。

## 鸿蒙卡片接入

`npm run build:harmony` 生成 uni-app 鸿蒙项目。对 HBuilderX/DevEco 生成的原生工程执行：

```bash
npm run register:harmony -- /绝对路径/原生工程
```

注册器幂等地合并 `CampusFormAbility`、卡片资源与六种桌面卡片配置，保留原有 `EntryAbility`、权限和签名文件。卡片刷新内容来自不含学号、凭据的本地快照。再使用 DevEco Studio 选择设备、配置签名并生成 HAP。

## 平台状态

Android 使用本地 `CampusShell` WebView 显示 uni-app 页面；校园认证页面使用独立 WebView，不能调用本地管理桥接。原生后台同步、事项提醒和八种 Android 桌面组件继续复用现有 Java 实现。

HarmonyOS 前台页面、UTS 插件、系统日历提醒和桌面卡片源码已经接入。自动同步在应用前台调度，切到后台时只申请有限的挂起宽限时间。校方网页认证、系统提醒和卡片运行效果仍需使用签名 HAP 在设备上验证。

支持导入旧 Android JSON 和压缩二维码备份。备份中不含账号口令。采集器使用上游项目已记录的校方页面与 API。

`src/assets/uni.webview.1.5.8.js` 的第三方许可见 `THIRD_PARTY_NOTICES.md`。
