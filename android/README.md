# APEX KART · Android 体验版

[下载 ApexKart-Mobile.apk](https://github.com/IceDuD/apex-kart/raw/refs/heads/feature/mobile-controls/downloads/ApexKart-Mobile.apk) · 0.1.1 · Android 8.0 及以上

本版让赛道画面铺到挖孔两侧，触控键随横屏方向避让摄像头。冷启动时可轻点跳过起跑灯动画。大厅的触控布局入口位于关闭按钮左侧。

支持 WebGL 2 的手机和新版 Android System WebView。打开后横屏进入大厅，四条赛道、人机和计时赛可离线玩。双人联机需要网络，两台设备都用体验版，通过六位房间号加入。浏览器里的纪录和键位保存在浏览器中，排行榜和影子可手动导入。

应用使用沉浸式横屏，按住游戏画面不会弹出 WebView 长按菜单。系统导航、双指识屏等由系统接管的手势仍可能响应。遇到误触，可以先在键位设置中把按钮往内移，或在手机的游戏工具箱里调整防误触选项。

APK 只声明网络权限。导入与导出使用系统选取器，保存时自行选择目的地。体验版的包名为 `io.github.icedud.apexkart.mobile`。

## Build and verify

Use JDK 17, Gradle 9.4.1, Android SDK 36 with Build Tools 36.0.0 and Node.js 22.6+. From the repository root run `gradle -p android assembleRelease`. The Gradle task bundles the web assets before packaging and writes the unsigned build to `android/build/outputs/apk/release/`.

Use the SDK's `apksigner sign` with your own external keystore, then run `apksigner verify --verbose --print-certs` on the signed APK. Keep all keys and credentials outside this repository. For updates, increment versionCode and sign with the same test identity. Run `node --test` and `node tools/verify.js` for the project checks.

## 0.1.1 verification

- APK SHA-256 `cc1df05032a3a85678921849006aeea4a1a950b26c0e7982d0e1209f3722adda`
- Signing certificate SHA-256 `f5e27ef9e0fe9399cd678ad7101227a6796d19e01b7714c737da310d7fc72bc1`
