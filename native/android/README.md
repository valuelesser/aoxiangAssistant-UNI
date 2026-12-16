# Android 本地打包

在 Windows 使用 JDK 17、Android SDK Platform 36、Build-Tools 36.0.0，以及配对的 HBuilderX `5.39.2026120809` 和 DCloud Android 离线 SDK `5.39.82703`。宿主使用自己的 Gradle Wrapper。Android 最低支持 API 26，应用包名为 `com.valuelesser.aoxiangassistant.uniapp.android`。鸿蒙预览包名为 `com.valuelesser.aoxiangassistant.uniapp`。

## 首次配置

1. 解压 `Android-SDK@5.39.82703_20261209.zip`。脚本默认读取 `%LOCALAPPDATA%/DCloud/AndroidOfflineSDK/5.39.82703/Android-SDK@5.39.82703_20261209`，也可以在 `android-packaging.properties` 中用 `dcloud.sdk` 指向包含 `SDK` 和 `HBuilder-Integrate-AS` 的目录。[DCloud 下载页](https://nativesupport.dcloud.net.cn/AppDocs/download/android.html)
2. 用 HBuilderX 打开 UNI 仓库。登录 DCloud 并在 `src/manifest.json` 填入该应用的 AppID，再从 **发行 → 原生 App 本地打包 → 生成本地打包 App 资源** 导出。宿主默认从仓库 `dist/resources` 或 `unpackage/resources` 中读取唯一的 App 导出；也可用 `uni.resources` 指定含有 `manifest.json` 和 `app-service.js` 的 `www` 目录。[导出说明](https://nativesupport.dcloud.net.cn/AppDocs/importfeproject/export.html)
3. 在本目录把 `android-packaging.properties.example` 复制为 `android-packaging.properties`。填写 `dcloud.appKey`。在 DCloud 开发者中心申请 AppKey 时，AppID、`com.valuelesser.aoxiangassistant.uniapp.android` 和实际用于签包的证书 SHA‑1 必须一致。[AppKey 申请](https://nativesupport.dcloud.net.cn/AppDocs/usesdk/appkey)
4. 用自己的签名证书时，填写示例中的四项签名配置，调试包和正式包都会使用该证书。省略四项时，调试包使用当前系统用户的 Android 调试证书，正式构建要求配置证书。可通过 `./gradlew.bat :app:signingReport` 查看已有证书的 SHA‑1。证书、密码和 AppKey 配置应保留在本机。

## 构建

在本目录打开 PowerShell，运行 `./gradlew.bat :app:assembleDebug`。调试包位于 `app/build/outputs/apk/debug/app-debug.apk`。配置正式签名后，运行 `./gradlew.bat :app:assembleRelease`，正式包位于 `app/build/outputs/apk/release/app-release.apk`。

也可用 Android Studio 打开本目录。SDK 路径从 `ANDROID_HOME` 或 `local.properties` 读取。前端代码变动后，重新在 HBuilderX 导出资源再构建。Gradle 会使用当前导出覆盖打包资源，并从中同步 AppID 与版本号。
