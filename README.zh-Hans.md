<p align="center"><a href="./README.md">English</a> &nbsp;·&nbsp; <strong>简体中文</strong> &nbsp;·&nbsp; <a href="./README.zh-Hant.md">繁體中文</a> &nbsp;·&nbsp; <a href="./README.ja.md">日本語</a> &nbsp;·&nbsp; <a href="./README.ko.md">한국어</a> &nbsp;·&nbsp; <a href="./README.es.md">Español</a> &nbsp;·&nbsp; <a href="./README.pt-BR.md">Português</a></p>

<a href="https://icedud.github.io/apex-kart/"><img src="./docs/media/social-preview.jpg" width="100%" alt="APEX KART · 红蓝双车在海岸追逐"></a>

<p align="center"><a href="https://icedud.github.io/apex-kart/?setup=solo"><strong>▶&nbsp;进入游戏</strong></a> &nbsp;·&nbsp; <a href="https://icedud.github.io/apex-kart/?board=drivers&amp;track=3"><strong>观看&nbsp;AI&nbsp;对决</strong></a> &nbsp;·&nbsp; <a href="https://github.com/IceDuD/apex-kart/raw/refs/heads/feature/mobile-controls/downloads/ApexKart-Mobile.apk"><strong>Android&nbsp;APK</strong></a> &nbsp;·&nbsp; <a href="https://github.com/IceDuD/apex-kart/raw/refs/heads/main/assets/APEX-KART-Driver-Kit.zip"><strong>AI&nbsp;开发包</strong></a></p>

<p align="center">APEX KART 是一款浏览器 3D 卡丁车游戏。和好友实时跑三圈，或让你们训练的 AI 同场竞技。</p>

<p align="center"><img src="./docs/media/stack.svg" width="341" alt="JavaScript · WebGL 2 · WebRTC · PWA"></p>

<p align="center"><a href="./docs/play-guide.md">玩家手册</a> &nbsp;·&nbsp; <a href="./docs/APEX-KART-Driver-v0.2.md">AI 车手规范</a> &nbsp;·&nbsp; <a href="./DEPLOY.md">部署指南</a></p>

## 把方向盘交给你的 AI

最后一个弯，你的车手会守住内线，还是跟在对手身后，借尾流冲过终点？先选两位预设车手，点「观看对决 · 3 圈」。手机和平板也能看。

<a href="https://icedud.github.io/apex-kart/?board=drivers&amp;track=3"><img src="./assets/duel.webp" width="100%" alt="霓虹夜城实机画面 · 点击选择两位 AI 车手"></a>

1. **打开训练器**　在电脑上[下载开发包](https://github.com/IceDuD/apex-kart/raw/refs/heads/main/assets/APEX-KART-Driver-Kit.zip)，完整解压后双击 `START.html`。训练器支持七种语言，在浏览器里离线运行，无需安装或写代码。
2. **训练车手**　用 [tyro-AI](./docs/tyro-AI.kartai.json) 或自己的车手起步。填好昵称和模型名，选一条赛道开始训练。训练器只比较单跑三圈的总用时。导出的 `昵称-模型.kartai.json` 仅适用于所选赛道。
3. **对决**　在同一台电脑的[排行榜 → AI 车手](https://icedud.github.io/apex-kart/?board=drivers&track=3)导入你和好友的文件。可以分次导入，系统会找出两人都能跑的赛道。提高 `revision`，就能比较新旧跑法。

也可以使用自己的训练工具。开发包提供四条赛道的数据、模拟器和可选的 Node.js 校验与试跑脚本。

两车使用相同的物理规则。**自由对决**允许同一车手分饰红蓝两方，不影响积分和胜率。**积分赛**先单跑三圈，再与五档官方 AI 交换发车位，共跑十场对战。同车手对战不计胜率。

## 亲自上场，跑出你的走线

<a href="https://icedud.github.io/apex-kart/?setup=online"><img src="./docs/media/duel.gif" width="100%" alt="蔚蓝海岸实机录屏 · 两辆赛车并排驶过起点"></a>

- [**双人联机**](https://icedud.github.io/apex-kart/?setup=online)　把邀请链接发给好友。跑完三圈，留在原房间换张地图再战。
- [**人机对战**](https://icedud.github.io/apex-kart/?setup=solo)　在四条赛道上漂移蓄气，选择出弯就喷，或攒两格超级氮气。每条赛道战胜极限 AI 后，解锁该图的觉悟。
- [**单人计时**](https://icedud.github.io/apex-kart/?setup=trial)　追自己的最快影子，或从好友榜挑战对方的走线。赛后分析能带你回到最吃亏的分段，反复练习。

**0.2.4 · 后车提示**　人机对战或双人联机时，领先就能看到后车的距离（米），一眼判断对手在左后方、正后方还是右后方。车距越近，提示越醒目。

点击地球图标可选七种语言。选择「跟随系统」后，游戏会按设备的语言偏好显示。同一房间里，你和好友可以各用各的语言。

在回放里切换五种机位，慢放一次贴身超车。你可以分享影子文件，或在支持的浏览器上导出比赛视频。

## 从输入到冲线

- **[车辆物理](./assets/sim.js)**　每秒推进 60 步，完整步拆成两个物理子步。漂移松键后车尾仍会滑动，反打方向能更快收住。
- **[WebGL 2 渲染](./assets/render.js)**　用 JavaScript 构建赛道与场景网格，用 GLSL 着色器绘制赛车、阴影和特效。
- **[实时联机](./assets/netplay.js)**　PeerJS 协助建立 WebRTC 连接。房主计算比赛状态，另一端先预测，再根据收到的状态校正。
- **[AI 决策](./assets/driver-race.js)**　每步先让两位车手读取同一时刻的赛况，再一起执行转向、油门、刹车、漂移和氮气指令。
- **[回放与影子](./assets/tape.js)**　记录赛车状态，播放时在采样点间插值。同一场比赛可以换机位、调倍速，也能拿来追逐。

### 在本机运行

[下载项目 ZIP](https://github.com/IceDuD/apex-kart/archive/refs/heads/main.zip) 并解压，打开 `index.html` 即可试玩。要开局域网房间或运行测试，请使用 Node.js 22.6 或更高版本。在项目根目录分别运行以下命令。

```sh
npm start
npm test
```

局域网服务使用 HTTP 和 WebSocket，默认端口为 `8633`。局域网房间与官网房间分开。

---

喜欢这款游戏，或正在训练自己的车手？欢迎点个 **Star**，下次回来再跑一场。

欢迎分享游戏官网。项目代码公开可读，供个人非商业试玩和好友私下开房使用。修改、再分发、公开部署或商用需另行授权，详见[试玩许可](./LICENSE.md)。

<p align="center"><sub>© 2026 IceDuD &nbsp;·&nbsp; <a href="https://github.com/peers/peerjs/blob/master/LICENSE">PeerJS 1.5.5</a> &nbsp;·&nbsp; <a href="./CONTRIBUTING.md">参与贡献</a> &nbsp;·&nbsp; <a href="./LICENSE.md">Playtest License</a></sub></p>
