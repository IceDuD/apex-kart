<p align="center"><strong>简体中文</strong> &nbsp;·&nbsp; <a href="./README.en.md">English</a></p>

<h1 align="center"><img src="./assets/mark.svg" width="32" alt=""> APEX KART</h1>

<p align="center">浏览器里的 3D 卡丁车赛。约好友跑三圈，或独自挑战三个紫色分段。</p>

<p align="center">
  <a href="https://icedud.github.io/apex-kart/?lang=zh#start"><strong>▶ 进入游戏</strong></a>
  &nbsp; &nbsp; <a href="https://icedud.github.io/apex-kart/?lang=zh">浏览官网</a>
</p>

<a href="https://icedud.github.io/apex-kart/?lang=zh#start"><img src="./docs/race.webp" width="100%" alt="APEX KART 实机竞速画面，点击前往游戏入口"></a>

> **试玩分支**　[下载影子与回放试玩版](https://github.com/IceDuD/apex-kart/archive/refs/heads/feature/ghost-replay.zip)。解压后打开 `index.html` 体验单人模式，和朋友一起测试请使用下方的局域网玩法。上方官网链接通往稳定版。

## 选一条赛道

<table>
  <tr>
    <td width="25%" align="center"><img src="./assets/circuit.webp" alt="海湾公路"><br><strong>蔚蓝海岸</strong><br>960 米 · 入门</td>
    <td width="25%" align="center"><img src="./assets/canyon.webp" alt="砂岩峡谷"><br><strong>赤岩峡谷</strong><br>1,346 米 · 进阶</td>
    <td width="25%" align="center"><img src="./assets/alpine.webp" alt="雪山公路"><br><strong>雪峰环线</strong><br>1,538 米 · 困难</td>
    <td width="25%" align="center"><img src="./assets/neon.webp" alt="夜间街道"><br><strong>霓虹夜城</strong><br>1,440 米 · 极限</td>
  </tr>
</table>

第一次跑，推荐选 **蔚蓝海岸 → 人机对战 → 新秀**。在第一个左弯按住漂移，等车头对准出弯方向再松开。攒满一格氮气后，在直道上按空格加速。

- [**人机对战**](https://icedud.github.io/apex-kart/?lang=zh&setup=solo)　从新秀到极限共四档。双方赛车的动力和抓地力相同，先跑完三圈获胜。
- [**单人计时**](https://icedud.github.io/apex-kart/?lang=zh&setup=trial)　过起点开始计时，不限圈数。紫色表示最快分段，把三段最佳成绩相加，就能看到自己的理论最快圈。
- [**双人联机**](https://icedud.github.io/apex-kart/?lang=zh&setup=online)　房主选好赛道，点击「创建双人房间」并分享邀请链接。好友打开链接加入，倒计时后发车。

## 与自己较量，和好友复盘

**单人计时 · 最佳圈影子**　在单人计时中打开「显示最佳圈影子」。暂停页先列出当前影子的来源和圈速，下方可切换「显示影子车」。第一圈有效成绩会留下路线，从下一圈起，浅蓝色的影子车和你一起过起点。它不会碰撞，也不参与计时。试试在同一个弯晚一点刹车，看出弯时谁更靠前。

开关默认关闭，只控制显示。每条赛道只保留当前浏览器在这个入口录到的最快有效圈。回正过的圈不会覆盖影子。旧版的圈速记录仍然有效，第一次使用影子需要重新跑出一个有效圈。

**交换影子**　贴近影子车时，它仍保持半透明。青色的双轮印标出了它的漂移路线。用「导出我的影子」保存这条赛道的最佳圈文件（`.ghost.json`），也可以暂停后导出。好友在同一条赛道选「导入影子」，就能跟你的路线跑。导入只在当前页面生效，不会改写个人成绩。跑出比导入影子更快的有效圈后，从下一圈起自动追逐自己的最快影子。平手和无效圈会保留导入的目标。

**好友对战 · 观看回放**　双人联机或人机对战结束后，在成绩页点「观看回放」。默认使用双车航拍和简洁界面。点底栏「详细」，左侧显示 01 红车，右侧显示 02 蓝车，两边都能看到时速和两格氮气进度。点「简洁」收起数据。点车号切换跟随对象。在双车航拍、航拍、跟车、斜后和迎面五个机位中，均可用右侧滑杆、滚轮或双指捏合调整远近。点百分比恢复默认距离。

双车航拍在两车进度差和实际间距都不超过 32 米时同框，任一差距超过 36 米后跟随选中的车，追近后自动恢复同框。拖动进度条回看超车瞬间，点倍速按钮可选择 0.25× 到 2×。选速时暂停，收起列表后恢复原先的播放状态。

**保存视频**　点右上角音量按钮左边的导出图标，选整场或从当前时间开始。浏览器按所选倍速实时录制，可随时切换机位、缩放或提前结束。请保持页面在前台，完成后点「保存视频」。导出包含赛道画面和游戏音效，画面不叠加仪表或按钮，想要无声视频可在导出前静音。格式优先 MP4，也支持 WebM，取决于浏览器的录制能力。

双方各自控制回放，好友先退出也能继续看。点击「成绩」或按 Esc 返回，左右方向键可跳转 5 秒。回放只在本场结算期间保留，开始下一场、返回大厅或刷新后清除。

## 驾驶指南

| 默认按键 | 操作 |
| --- | --- |
| <kbd>W</kbd> / <kbd>↑</kbd>　<kbd>S</kbd> / <kbd>↓</kbd> | 加速、刹车。停稳后继续按刹车可倒车 |
| <kbd>A</kbd> <kbd>D</kbd> / <kbd>←</kbd> <kbd>→</kbd> | 左右转向，转弯时按住 <kbd>Shift</kbd> 漂移蓄能 |
| <kbd>空格</kbd> | 消耗一格氮气，加速 1.85 秒。最多存两格，再按一次可续喷 |
| <kbd>R</kbd> | 回正赛车。双人联机时计时继续，圈速和分段成绩仍有效。人机对战和单人计时中，该圈不计入最佳成绩 |
| <kbd>Esc</kbd> | 单人暂停，联机时打开退出提示 |

**手机操控**　比赛自动横屏，左手转向，右手控制漂移、氮气和刹车。默认开启自动油门，按下刹车会自动松油，停稳后继续按住可倒车，松开刹车就会恢复加速。在「键位设置」中关闭自动油门即可显示手动油门键。浏览器会记住选择，键盘操作不受影响。

键位可自定义。浏览器会记住语言、键位和各赛道的个人最佳成绩。切换浏览器或访问地址时，记录可能不同。

## 和好友联机

**网页版** 通过 PeerJS Cloud 交换连接信息，随后两台浏览器通过 WebRTC 直连。房主的浏览器负责计算双方的比赛状态，请保持游戏标签页在前台。游戏不采集音视频，直连时双方可能获知彼此的公网 IP，请只把邀请发给信任的好友。

**局域网** 两台设备接入同一个允许互访的 Wi-Fi 时，可以让比赛数据只在本地传输，减少外网波动的影响。只有房主需要下载游戏。

1. 房主安装 [Node.js](https://nodejs.org/) 22.6 或更高版本，[下载游戏 ZIP](https://github.com/IceDuD/apex-kart/archive/refs/heads/feature/ghost-replay.zip) 并解压。Windows 下双击 `启动游戏.cmd`，或在项目根目录运行 `npm start`。比赛期间保留终端窗口。
2. 房主在启动器打开的本地网页中选择「双人联机」→「创建双人房间」，复制邀请链接发给好友。
3. 好友在浏览器中打开链接，点击「加入比赛」。也可打开房主终端显示的「同网联机」地址，输入六位房间号。局域网和官网的房间号不互通。

在项目根目录运行 `npm test` 即可测试。自建房间服务请参阅[部署指南](./DEPLOY.md)。

## 试玩与分享

欢迎把[游戏链接](https://icedud.github.io/apex-kart/)发给朋友。个人试玩和好友私下开房都可以。项目代码公开可读，公开架设副本、再分发或商用需另行授权。详见[试玩许可](./LICENSE.md)。

<p align="center"><sub>© 2026 IceDuD　·　网页版双人联机使用 <a href="https://github.com/peers/peerjs/blob/master/LICENSE">PeerJS 1.5.5</a>，感谢 PeerJS 社区。</sub></p>
