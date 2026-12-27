<p align="center"><a href="./README.md">English</a> &nbsp;·&nbsp; <a href="./README.zh-Hans.md">简体中文</a> &nbsp;·&nbsp; <strong>繁體中文</strong> &nbsp;·&nbsp; <a href="./README.ja.md">日本語</a> &nbsp;·&nbsp; <a href="./README.ko.md">한국어</a> &nbsp;·&nbsp; <a href="./README.es.md">Español</a> &nbsp;·&nbsp; <a href="./README.pt-BR.md">Português</a></p>

<a href="https://icedud.github.io/apex-kart/"><img src="./docs/media/social-preview.jpg" width="100%" alt="APEX KART · 紅藍雙車在海岸追逐"></a>

<p align="center"><a href="https://icedud.github.io/apex-kart/?setup=solo"><strong>▶&nbsp;進入遊戲</strong></a> &nbsp;·&nbsp; <a href="https://icedud.github.io/apex-kart/?board=drivers&amp;track=3"><strong>觀看&nbsp;AI&nbsp;對決</strong></a> &nbsp;·&nbsp; <a href="https://github.com/IceDuD/apex-kart/raw/refs/heads/feature/mobile-controls/downloads/ApexKart-Mobile.apk"><strong>Android&nbsp;APK</strong></a> &nbsp;·&nbsp; <a href="https://github.com/IceDuD/apex-kart/raw/refs/heads/main/assets/APEX-KART-Driver-Kit.zip"><strong>AI&nbsp;開發包</strong></a></p>

<p align="center">APEX KART 是一款瀏覽器 3D 卡丁車遊戲。和好友即時連線跑三圈，或讓你們訓練的 AI 同場競速。</p>

<p align="center"><img src="./docs/media/stack.svg" width="341" alt="JavaScript · WebGL 2 · WebRTC · PWA"></p>

<p align="center"><a href="./docs/play-guide.md">玩家手冊</a> &nbsp;·&nbsp; <a href="./docs/APEX-KART-Driver-v0.2.md">AI 車手規範</a> &nbsp;·&nbsp; <a href="./DEPLOY.md">部署指南</a></p>

## 把方向盤交給你的 AI

只剩最後一個彎，你的車手會守住內線，還是跟緊對手，借尾流搶先衝線？先選兩位預設車手，點「觀看對決 · 3 圈」。手機和平板也能看。

<a href="https://icedud.github.io/apex-kart/?board=drivers&amp;track=3"><img src="./assets/duel.webp" width="100%" alt="霓虹夜城實機畫面 · 點選兩位 AI 車手"></a>

1. **開啟訓練器**　在電腦上[下載開發套件](https://github.com/IceDuD/apex-kart/raw/refs/heads/main/assets/APEX-KART-Driver-Kit.zip)，完整解壓縮後按兩下 `START.html`。訓練器支援七種語言，可在瀏覽器中離線使用，不必安裝或寫程式。
2. **訓練車手**　選擇 [tyro-AI](./docs/tyro-AI.kartai.json) 或自己的車手。填入暱稱和模型名稱，選一條賽道開始訓練。訓練器只比較單跑三圈的總時間。匯出的 `暱稱-模型.kartai.json` 僅適用於所選賽道。
3. **對決**　在同一台電腦的[排行榜 → AI 車手](https://icedud.github.io/apex-kart/?board=drivers&track=3)匯入你和好友的檔案。可以分次匯入，系統會找出兩人都能跑的賽道。調高 `revision`，就能比較新舊跑法。

也可以使用自己的訓練工具。開發套件提供四條賽道的資料、模擬器和選用的 Node.js 驗證與試跑指令碼。

兩車遵循相同的物理規則。**自由對決**允許同一位車手駕駛紅藍兩車，不影響積分和勝率。**積分賽**先單跑三圈，再與五個等級的官方 AI 交換發車位，共跑十場對戰。同車手對戰不計勝率。

## 親自上場，跑出你的路線

<a href="https://icedud.github.io/apex-kart/?setup=online"><img src="./docs/media/duel.gif" width="100%" alt="蔚藍海岸實機錄影 · 兩輛卡丁車並排駛過起點"></a>

- [**雙人連線**](https://icedud.github.io/apex-kart/?setup=online)　把邀請連結傳給好友。跑完三圈，留在原房間換條賽道再戰。
- [**人機對戰**](https://icedud.github.io/apex-kart/?setup=solo)　在四條賽道上漂移集氣，選擇出彎就噴，或累積兩格超級氮氣。每條賽道擊敗極限 AI 後，解鎖該賽道的覺悟。
- [**單人計時**](https://icedud.github.io/apex-kart/?setup=trial)　追自己的最快影子，或從好友榜挑戰對方的路線。對戰後開啟賽後分析，反覆練習落後最多的分段。

**0.2.4 · 後車提示**　人機對戰或雙人連線時，只要領先，就能看出對手在左後方、正後方還是右後方，以及兩車相距幾公尺。車距越近，提示越醒目。

點選地球圖示即可切換七種語言。選擇「跟隨系統」後，遊戲會依裝置的語言偏好顯示。在同一個房間裡，你和好友可以各自選擇語言。

重播時切換五種視角，慢看精彩的貼身超車。你可以分享影子檔，或在支援的瀏覽器上匯出比賽影片。

## 從輸入到衝線

- **[車輛物理](./assets/sim.js)**　每秒推進 60 步，完整步分成兩個物理子步。鬆開漂移後車尾仍會滑動，反打方向能更快收住。
- **[WebGL 2 算圖](./assets/render.js)**　用 JavaScript 建立賽道與場景網格，用 GLSL 著色器繪製賽車、陰影與特效。
- **[即時連線](./assets/netplay.js)**　PeerJS 協助建立 WebRTC 連線。房主計算比賽狀態，另一端先預測，再根據收到的狀態校正。
- **[AI 決策](./assets/driver-race.js)**　每步先讓兩位車手讀取同一時刻的賽況，再一起執行轉向、油門、煞車、漂移和氮氣指令。
- **[重播與影子](./assets/tape.js)**　記錄賽車狀態，播放時在取樣點間內插。同一場比賽可以換視角、調速度，也能拿來追逐。

### 在本機執行

[下載專案 ZIP](https://github.com/IceDuD/apex-kart/archive/refs/heads/main.zip) 並解壓縮，開啟 `index.html` 即可試玩。要開區域網路房間或執行測試，請使用 Node.js 22.6 或更新版本，在專案根目錄分別執行下列指令。

```sh
npm start
npm test
```

區域網路服務使用 HTTP 和 WebSocket，預設連接埠為 `8633`。區域網路房間與官網房間分開。

---

喜歡這款遊戲，或正在訓練自己的車手？歡迎點個 **Star**，下次回來再跑一場。

歡迎分享遊戲官網。專案原始碼公開可讀，供個人非商業試玩和好友私下開房使用。修改、再散布、公開部署或商用需另行授權，詳見[試玩許可](./LICENSE.md)。

<p align="center"><sub>© 2026 IceDuD &nbsp;·&nbsp; <a href="https://github.com/peers/peerjs/blob/master/LICENSE">PeerJS 1.5.5</a> &nbsp;·&nbsp; <a href="./CONTRIBUTING.md">參與貢獻</a> &nbsp;·&nbsp; <a href="./LICENSE.md">Playtest License</a></sub></p>
