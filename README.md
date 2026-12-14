<p align="center"><strong>简体中文</strong> &nbsp;·&nbsp; <a href="./README.en.md">English</a></p>

<h1 align="center"><img src="./assets/mark.svg" width="32" alt=""> APEX KART</h1>

<p align="center">浏览器里的 3D 卡丁车赛。约好友跑三圈，或独自挑战三个紫色分段。</p>

<p align="center">
  <a href="https://icedud.github.io/apex-kart/?lang=zh#start"><strong>▶ 进入游戏</strong></a>
  &nbsp; &nbsp; <a href="https://icedud.github.io/apex-kart/?lang=zh">浏览官网</a>
</p>

<a href="https://icedud.github.io/apex-kart/?lang=zh#start"><img src="./docs/race.webp" width="100%" alt="APEX KART 实机竞速画面，点击前往游戏入口"></a>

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

## 驾驶指南

| 默认按键 | 操作 |
| --- | --- |
| <kbd>W</kbd> / <kbd>↑</kbd>　<kbd>S</kbd> / <kbd>↓</kbd> | 加速、刹车。停稳后继续按刹车可倒车 |
| <kbd>A</kbd> <kbd>D</kbd> / <kbd>←</kbd> <kbd>→</kbd> | 左右转向，转弯时按住 <kbd>Shift</kbd> 漂移蓄能 |
| <kbd>空格</kbd> | 消耗一格氮气，加速 1.85 秒。最多存两格，再按一次可续喷 |
| <kbd>R</kbd> | 回正赛车。本圈仍计入比赛圈数，但不会刷新个人最佳成绩 |
| <kbd>Esc</kbd> | 单人暂停，联机时打开退出提示 |

支持改键和触屏多指操作，手机建议横屏。浏览器会记住语言、键位和各赛道的个人最佳成绩。切换浏览器或访问地址时，记录可能不同。

## 和好友联机

**网页版** 通过 PeerJS Cloud 交换连接信息，随后两台浏览器通过 WebRTC 直连。房主的浏览器负责计算双方的比赛状态，请保持游戏标签页在前台。游戏不采集音视频，直连时双方可能获知彼此的公网 IP，请只把邀请发给信任的好友。

**局域网** 适合直连受限且两台设备能在同一网络互访的情况。房主安装 Node.js 22.6 或更高版本，在项目根目录执行 `npm start`，打开终端显示的网址再创建房间。好友使用该房间的邀请链接加入。此时比赛通过本地 WebSocket 服务同步，房主需保留终端窗口。

在项目根目录运行 `npm test` 即可测试。自建房间服务请参阅[部署指南](./DEPLOY.md)。

<p align="center"><sub>感谢 <a href="https://peerjs.com/">PeerJS</a> 社区。网页版双人联机使用 PeerJS 1.5.5。</sub></p>
