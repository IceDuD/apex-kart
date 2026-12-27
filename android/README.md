# APEX KART · Android 体验版

[下载 ApexKart-Mobile.apk](https://github.com/IceDuD/apex-kart/raw/refs/heads/feature/mobile-controls/downloads/ApexKart-Mobile.apk) · 0.2.4 · Android 8.0 及以上

在人机对战和双人联机中领跑时，可以通过屏幕上的提示判断后车从左侧、正后方还是右侧接近。距离越近，提示越醒目。提示只显示对手的位置和距离，不改变车速、氮气或碰撞规则。

点击首页或发车大厅的地球图标，可切换七种语言。选择「跟随系统」后，下次启动将自动匹配设备偏好。

从右侧气泡点「发车」直达大厅，或点「更新」检查新版。点下方的 × 可以暂时收起气泡，下次打开应用时会重新显示。滑到介绍页底部也能进入游戏，或点「Star on GitHub」查看项目。

进入「排行榜 → AI 车手」，选好红蓝双方和赛道，即可观看三圈对决。想训练自己的车手或导入朋友的策略，请在电脑上打开[AI 车手 PK](https://icedud.github.io/apex-kart/?board=drivers&track=0)。

在赛后分析中选择分段反复练习，或从排行榜挑战好友的单圈、三圈影子。双方更新后，联机房主可以直接在成绩页换图再战。

在「对战榜」或「计时榜」点「导入文件」，可同时选择多份榜单和影子文件，预览后确认导入。同一玩家在同一赛道和模式下的成绩用 `#01`、`#02` 等序号区分。点昵称即可单独导出或删除一条成绩及其回放。战胜觉悟 AI 的新成绩以淡紫色显示。0811 在蔚蓝海岸的首胜纪录附有奖杯，可以回放和挑战，也是唯一不能删除的成绩。

两车从任意方向相撞时，正在喷射的普通氮气和黄金氮气都会继续计时。车身被撞得旋转时，保险杠轻擦护栏不会打断喷射。在加速带外重撞护栏、主动刹车或回正仍会打断喷射。

冷启动时，五盏起跑灯依次亮起，引擎声和赛车掠过的音效随动画播放。轻点画面可跳过动画，点扬声器图标可切换静音。开屏结束后停在横屏首页顶部，点「进入游戏」打开发车大厅。

请使用支持 WebGL 2 的手机，并将 Android System WebView 更新到最新版本。四条赛道的人机对战和单人计时赛均可离线玩。联网后，可通过六位房间号与同版本的网页版或安卓玩家联机。

**从 0.1.4 及以后版本更新**时，可轻点「更新」下载新版。更早版本请从本页下载。打开新版 APK，按系统提示覆盖安装即可保留本地记录和触控布局。请勿先卸载旧版。应用和浏览器各自保存记录和键位，排行榜和影子可通过文件导入。

应用使用沉浸式横屏，触控键随横屏方向避让摄像头。按住游戏画面不会弹出 WebView 长按菜单，系统导航、双指识屏等手势仍可能响应。遇到误触，可以在大厅点「触控布局」把按钮往内移，或在手机的游戏工具箱里调整防误触选项。

APK 只声明网络权限。导入与导出使用系统选取器，保存时自行选择目的地。体验版的包名为 `io.github.icedud.apexkart.mobile`。

## Build and verify

The app's edge shortcut opens the race lobby. The update button compares its embedded version code against `downloads/version.json` on `feature/mobile-controls`. Only a newer release enables the official APK download. Android handles installation after the user opens the download. Publish the verified, signed APK and its matching `versionCode` and `versionName` in that JSON together in one commit. Keep the manifest aligned with the downloadable build while the next build is in development.

Use JDK 17, Gradle 9.4.1, Android SDK 36 with Build Tools 36.0.0 and Node.js 22.6+. From the repository root run `gradle -p android assembleRelease`. The Gradle task bundles the web assets before packaging and writes the unsigned build to `android/build/outputs/apk/release/`.

For in-place updates, keep the application ID and signing certificate unchanged and increment `versionCode` (11 for 0.2.4). Sign with the original external keystore using the SDK's `apksigner sign`. Run `apksigner verify --verbose --print-certs` on the signed APK and compare the certificate fingerprint below before distribution. Keep all keys and credentials outside this repository.

Run `node --test test/android.test.js` to check the web bundle and Android integration without the Android SDK. Run `node --test` and `node tools/verify.js` for the project checks.

## 0.2.4 verification

- APK SHA-256 `7c93b5c2147649561fdbda3826d51db6a57c739419f0fd2bcc5c49c34a8855e9`
- Signing certificate SHA-256 `f5e27ef9e0fe9399cd678ad7101227a6796d19e01b7714c737da310d7fc72bc1`
