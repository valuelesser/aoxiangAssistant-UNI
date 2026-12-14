# 翱翔助手 · uni-app

使用 uni-app、Vue 3、TypeScript 和 Vite。应用入口位于 `src/main.ts`，页面路由配置位于 `src/pages.json`。

在本目录安装依赖并启动 H5 开发服务：

```sh
npm ci
npm run dev:h5
```

运行 `npm run type-check` 检查类型，运行 `npm run build:h5` 生成 H5 构建产物。

查看 [RPD](RPD.md) 了解产品目标，查看 [SPEC](SPEC.md) 了解已实现的功能和验收结果。`npm test` 运行课表格式与周次计算检查。

本地工作区中的 `../aoxiang-assistant/` 是独立的安卓参考仓库，当前参考版本为 2.6.0（`08e52fb`）。本仓库的根目录就是 uni-app 工程目录。
