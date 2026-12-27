<p align="center"><a href="./README.md">English</a> &nbsp;·&nbsp; <a href="./README.zh-Hans.md">简体中文</a> &nbsp;·&nbsp; <a href="./README.zh-Hant.md">繁體中文</a> &nbsp;·&nbsp; <strong>日本語</strong> &nbsp;·&nbsp; <a href="./README.ko.md">한국어</a> &nbsp;·&nbsp; <a href="./README.es.md">Español</a> &nbsp;·&nbsp; <a href="./README.pt-BR.md">Português</a></p>

<a href="https://icedud.github.io/apex-kart/"><img src="./docs/media/social-preview.jpg" width="100%" alt="APEX KART · 海岸沿いを走る2台のカート"></a>

<p align="center"><a href="https://icedud.github.io/apex-kart/?setup=solo"><strong>▶&nbsp;今すぐプレイ</strong></a> &nbsp;·&nbsp; <a href="https://icedud.github.io/apex-kart/?board=drivers&amp;track=3"><strong>AI&nbsp;対決を観戦</strong></a> &nbsp;·&nbsp; <a href="https://github.com/IceDuD/apex-kart/raw/refs/heads/feature/mobile-controls/downloads/ApexKart-Mobile.apk"><strong>Android&nbsp;APK</strong></a> &nbsp;·&nbsp; <a href="https://github.com/IceDuD/apex-kart/raw/refs/heads/main/assets/APEX-KART-Driver-Kit.zip"><strong>AI&nbsp;開発キット</strong></a></p>

<p align="center">APEX KART はブラウザーで遊べる 3D カートレースゲームです。友達とリアルタイムで競ったり、自分たちで育てた AI ドライバー同士の対決を観戦したりできます。</p>

<p align="center"><img src="./docs/media/stack.svg" width="341" alt="JavaScript · WebGL 2 · WebRTC · PWA"></p>

<p align="center"><a href="./docs/play-guide.en.md">プレイガイド</a> &nbsp;·&nbsp; <a href="./docs/APEX-KART-Driver-v0.2.en.md">AI ドライバー仕様書</a> &nbsp;·&nbsp; <a href="./DEPLOY.md">デプロイ手順</a></p>

## あなたの AI にハンドルを託そう

いよいよ最終コーナー。あなたのドライバーはインを守りますか？ それとも相手の背後からスリップストリームを使い、ゴール直前で抜き去りますか？ まずはプリセットから2人を選んで「観戦する · 3周」を押してみてください。スマートフォンやタブレットでも観戦できます。

<a href="https://icedud.github.io/apex-kart/?board=drivers&amp;track=3"><img src="./assets/duel.webp" width="100%" alt="ネオンシティのプレイ画面 · クリックして2人の AI ドライバーを選択"></a>

1. **トレーニングツールを開く**　パソコンで[開発キットをダウンロード](https://github.com/IceDuD/apex-kart/raw/refs/heads/main/assets/APEX-KART-Driver-Kit.zip)し、ZIP をすべて展開して `START.html` をダブルクリックします。7言語対応で、ブラウザでオフラインでも使えます。インストールもプログラミングも不要です。
2. **ドライバーを育てる**　[tyro-AI](./docs/tyro-AI.kartai.json) か自分のドライバーを選び、ニックネームとモデル名を入力します。コースを選んでトレーニングを始めると、単独走行3周の合計タイムだけで結果を比較します。書き出した `ニックネーム-モデル.kartai.json` は選んだコース専用です。
3. **友達の AI と対決する** 1台のパソコンで[ランキング → AI ドライバー](https://icedud.github.io/apex-kart/?board=drivers&track=3)を開き、2人分のファイルをまとめて、または別々に読み込みます。両者が走れるコースは自動で見つかります。`revision` を上げると、自分の新旧ドライバーを対戦させることもできます。

独自のツールで学習させることもできます。キットには全4コースのデータとシミュレーターが付属し、ファイルの検証や試走には Node.js スクリプトも使えます。

2台のカートには同じ物理法則が適用されます。**フリーレース**では同じドライバー同士でも対戦でき、ポイントや勝率は変わりません。**ポイント戦へ**を選ぶと、単独で3周した後、公式 AI の全5レベルとスタート位置を入れ替えながら各2戦、計10戦を走ります。同じドライバー同士の対戦は勝率に含まれません。

## 自分でハンドルを握ろう

<a href="https://icedud.github.io/apex-kart/?setup=online"><img src="./docs/media/duel.gif" width="100%" alt="アズールコーストのプレイ映像 · 横並びでスタートラインを通過する2台のカート"></a>

- [**マルチプレイ**](https://icedud.github.io/apex-kart/?setup=online)　招待リンクを友達に送って3周勝負。ゴール後は同じルームでコースを変えて再戦できます。
- [**AI 対戦**](https://icedud.github.io/apex-kart/?setup=solo)　全4コースでドリフトしながらニトロをチャージ。コーナーの出口で使うか、2本分ためてスーパーニトロを狙うかはあなた次第です。極限 AI に勝つと、そのコースで覚醒が解放されます。
- [**タイムアタック**](https://icedud.github.io/apex-kart/?setup=trial)　自己ベストのゴーストを追いかけたり、ランキングから友達の走りに挑んだりできます。対戦後は「レース分析」で最もタイムを失ったセクターを選び、集中的に練習できます。

**0.2.4 · 後方レーダー**　AI 対戦やマルチプレイで先頭を走っているとき、後続車との距離がメートル単位で表示されます。相手が左後方、真後ろ、右後方のどこにいるかがわかり、近づくほど表示が目立ちます。

地球のアイコンから7言語を選べます。「システムに合わせる」を選ぶと、端末の言語設定に従います。同じルームでも、それぞれ好きな言語で遊べます。

リプレイでは5つのカメラを切り替え、僅差の追い抜きをスローで見返せます。ゴーストファイルを共有したり、対応ブラウザーで動画を書き出したりできます。

## 操作入力からゴールまでの仕組み

- **[カートの物理演算](./assets/sim.js)**　シミュレーションは 60 Hz で進み、1ティックにつき2回に分けて物理演算を行います。ドリフトを解除しても車体の後部は少し滑り続け、逆方向にハンドルを切ると早く姿勢を戻せます。
- **[WebGL 2 レンダリング](./assets/render.js)**　JavaScript でコースや風景のメッシュを生成し、GLSL シェーダーでカート、影、エフェクトを描画します。
- **[リアルタイム通信](./assets/netplay.js)**　PeerJS で WebRTC 接続を確立します。ホストがレースをシミュレートし、ゲストは動きを予測しながら、ホストから届くスナップショットを使って誤差を補正します。
- **[AI の判断](./assets/driver-race.js)**　両ドライバーが同じレース状態を読み取ってから、シミュレーターが2台分のステアリング、アクセル、ブレーキ、ドリフト、ニトロの入力を同時に反映します。
- **[リプレイとゴースト](./assets/tape.js)**　走行中にカートの状態を一定間隔で記録し、再生時にその間を補間します。視点や再生速度を変えたり、記録した走りと競ったりできます。

### ローカルで起動する

[プロジェクトの ZIP をダウンロード](https://github.com/IceDuD/apex-kart/archive/refs/heads/main.zip)して展開し、`index.html` を開くと遊べます。LAN 対戦のホストになる場合やテストを実行する場合は、Node.js 22.6 以降を使用してください。次のコマンドはそれぞれプロジェクトのルートで実行します。

```sh
npm start
npm test
```

LAN サーバーは既定でポート `8633` を使い、HTTP と WebSocket で通信します。LAN と公開 Web 版ではルームが分かれています。

---

レースや AI ドライバー作りを楽しんでいただけたら、**Star** を付けておくと、次に走りたくなったときにすぐ戻ってこられます。

ゲームのリンクは自由に共有できます。ソースコードは個人での非営利の試遊と、友達とのプライベートレースのために公開しています。改変、再配布、一般公開用のサーバーへの設置、商用利用には別途許可が必要です。詳しくは[試遊ライセンス](./LICENSE.md)をご覧ください。

<p align="center"><sub>© 2026 IceDuD &nbsp;·&nbsp; <a href="https://github.com/peers/peerjs/blob/master/LICENSE">PeerJS 1.5.5</a> &nbsp;·&nbsp; <a href="./CONTRIBUTING.md">参加方法</a> &nbsp;·&nbsp; <a href="./LICENSE.md">試遊ライセンス</a></sub></p>
