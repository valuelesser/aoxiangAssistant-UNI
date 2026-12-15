# 翱翔助手 UNI

翱翔助手 UNI 是面向西北工业大学学生的跨平台校园助手。一个应用即可查看课表、考试、成绩和校园服务，也可以记录手动日程和待办清单。项目以 [安卓翱翔助手 2.6.0](https://github.com/Lorcas-Zephyr/aoxiang-assistant/tree/08e52fb) 为参考，采用 uni-app、Vue 3 和 TypeScript 实现。

## 平台支持

| 平台 | 当前可用范围 |
| --- | --- |
| HarmonyOS NEXT | 登录学校门户后可同步课表、考试和成绩，查询宿舍电量、校园网费、校车班次及已有预约。也支持本地课表、日程与清单。 |
| H5 | 可管理课表、导入和导出 JSON、记录日程与清单。加 `?demo=1` 可查看成绩、余额和校车示例。 |
| Android 和 iOS | 共用页面、本地数据逻辑与教务课表、考试同步入口。这两个平台的安装包和真机验收待交付。 |

首页汇总当天课程、考试与校园数据。课表支持周视图、全部课程和月历，成绩页提供 GPA、加权成绩与学期筛选。校车页可按方向查看班次和余位，以及查询已有预约。

## 下载

打开 [GitHub Releases](https://github.com/valuelesser/aoxiangAssistant-UNI/releases) 查看版本说明和附件。首版提供 HarmonyOS NEXT 的未签名 HAP。真机安装前需要使用自己的鸿蒙调试证书及包含目标设备的调试 Profile 签名。 [华为真机签名说明](https://developer.huawei.com/consumer/cn/doc/app/agc-help-debug-overview-0000001955332054/)

## 本地开发

安装 Node.js 后，在仓库根目录运行以下命令。

```sh
npm ci
npm run dev:h5
```

运行 `npm test` 和 `npm run type-check` 检查业务逻辑与类型，运行 `npm run build:h5` 将 H5 产物输出到 `dist/build/h5`。

共享页面和业务逻辑位于 `src/`，鸿蒙原生适配位于 `native/harmony/`。产品目标见 [RPD](RPD.md)，各端实现与验收记录见 [SPEC](SPEC.md)。
