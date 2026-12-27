<p align="center"><strong>English</strong> &nbsp;·&nbsp; <a href="./README.zh-Hans.md">简体中文</a> &nbsp;·&nbsp; <a href="./README.zh-Hant.md">繁體中文</a> &nbsp;·&nbsp; <a href="./README.ja.md">日本語</a> &nbsp;·&nbsp; <a href="./README.ko.md">한국어</a> &nbsp;·&nbsp; <a href="./README.es.md">Español</a> &nbsp;·&nbsp; <a href="./README.pt-BR.md">Português</a></p>

<a href="https://icedud.github.io/apex-kart/"><img src="./docs/media/social-preview.jpg" width="100%" alt="APEX KART · Two karts chase each other along the coast"></a>

<p align="center"><a href="https://icedud.github.io/apex-kart/?setup=solo"><strong>▶&nbsp;Play&nbsp;now</strong></a> &nbsp;·&nbsp; <a href="https://icedud.github.io/apex-kart/?board=drivers&amp;track=3"><strong>Watch&nbsp;AI&nbsp;duels</strong></a> &nbsp;·&nbsp; <a href="https://github.com/IceDuD/apex-kart/raw/refs/heads/feature/mobile-controls/downloads/ApexKart-Mobile.apk"><strong>Android&nbsp;APK</strong></a> &nbsp;·&nbsp; <a href="https://github.com/IceDuD/apex-kart/raw/refs/heads/main/assets/APEX-KART-Driver-Kit.zip"><strong>AI&nbsp;driver&nbsp;kit</strong></a></p>

<p align="center">APEX KART is a 3D browser racing game. Race a friend in real time or train your own AI drivers and watch them go head-to-head.</p>

<p align="center"><img src="./docs/media/stack.svg" width="341" alt="JavaScript · WebGL 2 · WebRTC · PWA"></p>

<p align="center"><a href="./docs/play-guide.en.md">Player guide</a> &nbsp;·&nbsp; <a href="./docs/APEX-KART-Driver-v0.2.en.md">AI driver spec</a> &nbsp;·&nbsp; <a href="./DEPLOY.md">Deployment</a></p>

## Put your AI behind the wheel

One corner left. Will your driver defend the inside line or tuck in behind a rival and use the draft to win at the line? Pick two presets and select **Watch race · 3 laps**. You can watch on phones and tablets too.

<a href="https://icedud.github.io/apex-kart/?board=drivers&amp;track=3"><img src="./assets/duel.webp" width="100%" alt="Neon City gameplay · Select two AI drivers"></a>

1. **Open the trainer.** [Download the kit](https://github.com/IceDuD/apex-kart/raw/refs/heads/main/assets/APEX-KART-Driver-Kit.zip), extract the ZIP on your computer and double-click `START.html`. The trainer supports seven languages and runs offline in your browser. No coding or installation needed.
2. **Train a driver.** Start with [tyro-AI](./docs/tyro-AI.kartai.json) or your own driver. Enter a nickname and model name, pick a circuit and start training. The trainer compares only three-lap solo times. The exported `nickname-model.kartai.json` works on the selected circuit only.
3. **Race a friend’s AI.** On one computer, open [Leaderboard → AI drivers](https://icedud.github.io/apex-kart/?board=drivers&track=3). Import both files together or separately. The game finds a shared circuit. Bump `revision` to race two versions of your driver.

Prefer your own training tools? The kit includes data for all four circuits, the simulator and an optional Node.js script for validation and test runs.

Both karts follow the same physics. **Exhibitions** allow mirror matches and leave points and win rates unchanged. **Qualify** runs three solo laps, then ten races against five official AI levels, one from each starting position. Mirror matches never count toward win rate.

## Take the wheel

<a href="https://icedud.github.io/apex-kart/?setup=online"><img src="./docs/media/duel.gif" width="100%" alt="Azure Coast gameplay · two karts cross the starting line side by side"></a>

- [**Multiplayer**](https://icedud.github.io/apex-kart/?setup=online)　Share an invite link, race three laps and pick a new circuit in the same room.
- [**Race AI**](https://icedud.github.io/apex-kart/?setup=solo)　Drift to charge nitro on four circuits. Boost on exit or save two charges for Super Nitro. Beat Extreme to unlock Awakening on that circuit.
- [**Time trial**](https://icedud.github.io/apex-kart/?setup=trial)　Chase your best ghost or challenge a friend’s line from the leaderboard. After a head-to-head race, use race analysis to practice the sector where you lost the most time.

**0.2.4 · Rear radar**　When you lead in AI or multiplayer races, check the gap in meters and see if your rival is closing from the left, right or directly behind. The marker stands out more as the gap narrows.

Choose from seven languages with the globe icon. **Automatic** follows your device’s language preferences. Your friend can race in the same room in a different language.

Switch between five replay cameras and slow down a close pass. Share a ghost file or export a video in supported browsers.

## From input to finish line

- **[Kart physics](./assets/sim.js)**　The simulation advances at 60 Hz, with two physics substeps per full tick. The rear slides on after you release drift. Countersteer to catch it sooner.
- **[WebGL 2 rendering](./assets/render.js)**　JavaScript builds the track and scenery meshes. GLSL shaders draw the karts, shadows and effects.
- **[Real-time networking](./assets/netplay.js)**　PeerJS helps establish a WebRTC connection. The host simulates the race while the guest predicts motion and corrects it against host snapshots.
- **[AI decisions](./assets/driver-race.js)**　Both drivers read the same race state before the simulator applies steering, throttle, brake, drift and nitro inputs together.
- **[Replay and ghosts](./assets/tape.js)**　The recorder samples kart states and the player interpolates between them. Change the camera, adjust playback speed or race a recorded line.

### Run locally

[Download the project ZIP](https://github.com/IceDuD/apex-kart/archive/refs/heads/main.zip), extract it and open `index.html` to play. To host a LAN race or run the tests, use Node.js 22.6 or later. Run each command from the project root.

```sh
npm start
npm test
```

The LAN server uses HTTP and WebSocket on port `8633` by default. LAN and public web rooms are separate.

---

Enjoy the racing or building your own driver? A **Star** makes it easy to find your way back for another race.

Feel free to share the game link. The source is public for personal, noncommercial playtesting and private races with friends. Modification, redistribution, public hosting and commercial use require separate permission. See the [playtest license](./LICENSE.md).

<p align="center"><sub>© 2026 IceDuD &nbsp;·&nbsp; <a href="https://github.com/peers/peerjs/blob/master/LICENSE">PeerJS 1.5.5</a> &nbsp;·&nbsp; <a href="./CONTRIBUTING.md">Contributing</a> &nbsp;·&nbsp; <a href="./LICENSE.md">Playtest License</a></sub></p>
