<p align="center"><a href="./README.md">简体中文</a> &nbsp;·&nbsp; <strong>English</strong></p>

<h1 align="center"><img src="./assets/mark.svg" width="32" alt=""> APEX KART</h1>

<p align="center">3D kart racing in your browser. Take on a friend over three laps or chase three purple sectors on your own.</p>

<p align="center">
  <a href="https://icedud.github.io/apex-kart/?lang=en#start"><strong>▶ Enter Game</strong></a>
  &nbsp; &nbsp; <a href="https://icedud.github.io/apex-kart/?lang=en">Explore the site</a>
  &nbsp; &nbsp; <a href="https://icedud.github.io/apex-kart/?lang=en&amp;board=drivers&amp;track=0">AI duels</a>
  &nbsp; &nbsp; <a href="https://github.com/IceDuD/apex-kart/raw/refs/heads/feature/mobile-controls/downloads/ApexKart-Mobile.apk">Android preview 0.1.4</a>
</p>

<a href="https://icedud.github.io/apex-kart/?lang=en#start"><img src="./docs/race.webp" width="100%" alt="APEX KART gameplay. Click to open the game page."></a>

> **Compare times with friends** — Export the full leaderboard or share a ghost with your nickname. [Download the game ZIP](https://github.com/IceDuD/apex-kart/archive/refs/heads/main.zip), extract it and open `index.html` to play offline. For shared LAN standings, run `启动游戏.cmd` or `npm start`.

## Boost now or save for Super Nitro?

Use a full tank for **1.85 seconds** of nitro and keep any progress toward the next tank. Two separate boosts cover **3.7 seconds**, handy for successive corner exits. Save both tanks and they merge into **Super Nitro**, a stronger **2.8-second** burst for a long straight. Drifting recharges nitro even during a boost. Press again with another full tank to extend the boost.

At speed, the rear slides a little farther when you release drift. Countersteer briefly or tap the brake to settle the kart. If you brush the right barrier while boosting, steer left to pull away, and vice versa. Braking cuts the boost.

## Pick a circuit

<table>
  <tr>
    <td width="25%" align="center"><img src="./assets/circuit.webp" alt="Coastal highway"><br><strong>Azure Coast</strong><br>960 m · Beginner</td>
    <td width="25%" align="center"><img src="./assets/canyon.webp" alt="Sandstone cliffs"><br><strong>Redrock Canyon</strong><br>1,346 m · Intermediate</td>
    <td width="25%" align="center"><img src="./assets/alpine.webp" alt="Mountain pass"><br><strong>Alpine Circuit</strong><br>1,583 m · Hard</td>
    <td width="25%" align="center"><img src="./assets/neon.webp" alt="City streets at night"><br><strong>Neon City</strong><br>1,488 m · Extreme</td>
  </tr>
</table>

**Boost strips** — Alpine Circuit and Neon City now have wider main roads at 15.4 m. Each shortcut entrance is just under two karts wide.

Take the shortcut for an automatic boost that costs no nitro. On the strip, hitting a rail or another kart won’t slow you down or interrupt a nitro burst. The nitro timer keeps running. Braking or resetting still ends the burst. The distances above follow the main routes. Both routes count toward your lap and sector times.

For a first run, choose **Azure Coast → Race AI → Rookie**. Hold drift through the first left turn and release as the kart lines up with the exit. Once you have a full nitro charge, hit Space on the straight.

- [**Race AI**](https://icedud.github.io/apex-kart/?lang=en&setup=solo) — Five levels. Beat Extreme in a three-lap race to unlock **Awakening** on that circuit. This browser saves each circuit’s progress separately. The old global unlock did not record which track you won, so each circuit starts locked on upgrade. It uses short drifts to charge on straights and links boosts to suit each racing line. Both top levels attempt shortcuts from lap one.
- [**Time Trial**](https://icedud.github.io/apex-kart/?lang=en&setup=trial) — Cross the start line and run as many laps as you like. Purple marks the fastest time for a sector. Your three best sector times add up to your theoretical best lap.
- [**Multiplayer**](https://icedud.github.io/apex-kart/?lang=en&setup=online) — Pick a circuit, select **Create Room**, then **Copy Invite Link**. Send it to a friend. The countdown starts when they join. After the race, the host can change **Next track** in the results. This clears both ready votes. Select **Ready up** on both devices to race again. Both drivers need the update. For LAN races, restart the updated server too.

**Sector practice** — Select S1, S2 or S3 in **Race analysis** to repeat that sector. The suggested sector is where you lost the most time across laps both drivers completed. Start 55 m before the gate with a rolling kart and one nitro tank. The clock starts at the gate. The reference is the fastest sector by either driver, excluding the standing start for S1. A reset during timing invalidates the attempt. Practice times stay with this race only. Entering practice after multiplayer asks you to confirm leaving the room.

**Race a friend’s ghost** — Select **Race** next to a replay on the leaderboard or a driver profile. In Time Trial, beat the ghost on a valid lap to start chasing your personal best. On the race board, chase the listed driver for all three laps and check the gap at each gate. Ghosts have no collisions or slipstream. Three-lap challenges have separate results.

## Turn a small gap into an overtake

Tuck in behind the leader, build a slipstream boost and pull alongside on corner exit. Rookie and Pro drivers use the burst to pass on straights and still brake for corners. Watch two Awakening drivers duel in Neon City from the grid or jump to the final 12 seconds. Compare laps to find the turning point.

## AI duels

**Can your AI beat a friend’s over three laps?** Start with [a race in Neon City](https://icedud.github.io/apex-kart/?lang=en&board=drivers&track=3). Put Extreme up against Awakening, swap their grid positions and see who takes the inside line into turn one.

<a href="https://icedud.github.io/apex-kart/?lang=en&amp;board=drivers&amp;track=3"><img src="./assets/duel.webp" width="100%" alt="Red and blue karts racing through Neon City. Click to pick two AI drivers."></a>

### Race your drivers

1. On one computer, open [Leaderboard → AI drivers](https://icedud.github.io/apex-kart/?lang=en&board=drivers&track=0) and select **Import drivers**. Choose both `.kartai.json` files at once or add them one at a time.
2. The game pairs them on a circuit they both support. Pick a name in the red or blue seat to change drivers, then select **Watch race · 3 laps**.
3. To compare strategies, increase `revision` when updating a driver. Both versions can race each other. This browser keeps your drivers and results.

**Exhibitions** let you put the same driver in both seats and leave points and win rates unchanged. Select **Qualify** for three solo laps followed by ten races against the five official drivers, once from each grid position.

[Download the driver kit](https://github.com/IceDuD/apex-kart/raw/refs/heads/main/assets/APEX-KART-Driver-Kit.zip) · [File specification](./docs/APEX-KART-Driver-v0.2.md) · [tyro-AI example](./docs/tyro-AI.kartai.json)

The kit includes four circuits, the simulator and a sample driver. Train however you like and name the file after your nickname and model, e.g. `Icedudu-GPT 6.3 Astra.kartai.json`. Phones and tablets let you choose drivers, tracks and replay cameras. Use a computer for imports and downloads.

## Friends’ leaderboards

Choose **Leaderboard** on the lobby’s circuit photo. Races rank three-lap totals. Time trials rank single laps.

**Swap files**

- Save a result after a race or while paused in a time trial. On the local board, **Export all** bundles every circuit, both categories and any saved replays.
- For a single race, open the replay and select the share icon next to the sound button. Export a ghost to share both karts (`.race.json`) or a single time trial lap (`.ghost.json`). The file name includes the driver’s nickname.
- Choose **Import**, check the preview and confirm. Enter a name for older unsigned ghosts. The fastest result per driver, circuit and category wins. A tie can add a missing replay. Imports go to the local board only, leaving personal bests and shared rankings untouched. Export before clearing browser data.

**Share on a local network**

One host starts the game server. Select **Copy link** on the shared board or send friends the LAN address from the launcher. Keep the server running. You can also export the entire shared board.

1. **AI & multiplayer** ranks three-lap race times per circuit. Finish all three laps and select **Post race**. **Time trial** ranks single laps. Pause to **Post lap** and choose a valid lap. Both boards also let you post a local best.
2. Claim a permanent nickname on the first post. Names are unique per server, case insensitive and 2–16 letters, digits, underscores or hyphens. The account key lives in this browser at this address. Clearing site data loses access. Other devices or addresses do not sign in automatically.
3. You can include both karts’ paths and times from the start to the end of the race, including an unfinished run by a rival. The rival’s name and account stay private. Time trials can include a solo ghost. Each board keeps your best time. You can attach a replay to a matching result. A faster time replaces the previous result and replay.
4. Select a name or search for an exact nickname to see that driver's ranks and lap times. Watch replays with camera, speed and seek controls, then return to the same list.

Upgrades keep accounts and time trial records. Old single-lap race results stay off the three-lap board. After the host restarts the server, all drivers should reload the game.

These are self-reported results between friends. The server checks basic timing bounds, rule versions and submitted trajectories. It cannot verify all driving inputs. Use a trusted host. See [DEPLOY.md](DEPLOY.md) for storage and deployment.

## Chase your ghost and review a race

**Drafting** — In AI and multiplayer races, follow the blue wake within 65 m. A close, aligned line charges in about a second. Brief detours drain charge gradually. Braking or resetting clears it. The burst waits for a corner exit or, if you’re tucked under the rear bumper, for you to pull out. It adds 1.05 seconds of acceleration on top of any active nitro, then cools down for 6 seconds. A gold outline highlights the kart and driver both live and in replays. Kart contact keeps nitro running. Hard wall strikes outside a boost strip interrupt it.

**Time Trial · Best lap ghost** — Turn on **Show best lap ghost** before the start. The pause menu lists the current ghost’s source and lap time above the **Show ghost** switch. Complete a valid lap, then cross the line alongside a translucent blue kart on your next lap. It cannot collide with you or affect the clock. Try braking a little later and see who pulls ahead on the exit.

The switch starts off and controls visibility only. This browser saves the fastest recorded valid lap for each circuit at the current site address, even with the ghost hidden. Reset laps never replace it. The revised Alpine Circuit and Neon City layouts save lap times and ghosts separately from their earlier versions. Your old records stay with the old layouts. Complete a valid lap on each new layout to race your ghost on the next lap.

**Swap ghosts** — The ghost stays translucent at close range. Twin cyan tire marks trace each drift. Select **Export my ghost** in Time Trial or **Export ghost** while paused to save your fastest recorded lap as a `.ghost.json` file. Friends can select the same circuit and choose **Import ghost**. Imported runs last only for the current page and never replace personal records. Beat an imported time on a valid lap and your fastest recorded ghost takes over at the line. Ties and invalid laps keep the imported target.

**Race analysis** — Finish ahead of the AI and the camera will follow it to the line. Choose **Skip to results** or press Esc to fast-forward the remaining race and keep the full replay. After AI or multiplayer races, select **Race analysis** to compare both drivers’ sectors, lap times and finishing gap. A green minus means you were faster. An orange plus means you were slower. Sector totals use only laps that both drivers completed.

**Multiplayer · Watch replay** — After a race with a friend or the AI, select **Watch replay** on the results screen. Replays start with **Both** selected and a clean view. Tap **Details** on the playback bar to see speed and nitro reserves for the red kart (01) on the left and blue kart (02) on the right. Tap **Simple** to hide them. Tap the red or blue kart number to change focus. Use the slider, mouse wheel or pinch gesture to zoom in any of the five views. Tap the percentage to reset the zoom.

Choose **Both** to frame both karts from the air when their distance and race progress differ by at most 32 m. If either gap exceeds 36 m, the camera follows your selected kart until they close up again. Scrub to an overtake and tap the speed button to choose from 0.25× to 2×. Choosing a speed pauses the replay, then restores your previous play or pause state.

**Save a video** — Tap the share icon to the left of the sound button and choose **Export video**. Record the whole race or start at the current position. The browser records in real time at the chosen speed. You can change cameras, zoom and finish early. Keep the tab in front, then select **Save video**. The recording includes the racing view and game audio. Controls and stats stay off the video. Mute before recording for a silent clip. The browser uses MP4 when available, with WebM as a fallback.

Each driver controls their own replay and can keep watching if the other leaves. Use the arrow keys to skip five seconds or press Esc to return to results. The replay stays in memory until you start another race, return to the lobby or reload.

## Controls

| Default keys | Action |
| --- | --- |
| <kbd>W</kbd> / <kbd>↑</kbd>　<kbd>S</kbd> / <kbd>↓</kbd> | Accelerate and brake. Keep braking after you stop to reverse. |
| <kbd>A</kbd> <kbd>D</kbd> / <kbd>←</kbd> <kbd>→</kbd> | Steer. Hold <kbd>Shift</kbd> while turning to drift and charge nitro. |
| <kbd>Space</kbd> | Spend one full tank for a 1.85-second boost. When both are full, one press uses both for 2.8 seconds of Super Nitro. |
| <kbd>R</kbd> | Reset the kart 10 m back along the track. The active boost ends and you keep any unused nitro. |
| <kbd>Esc</kbd> | Pause a solo run or open the exit prompt in multiplayer. |

**After a reset** — Your kart turns translucent and pulses for 3 seconds. You can keep driving and pass through other karts, but nitro and reset are locked until the effect ends. In multiplayer and AI races, the clock keeps running and all lap and sector times count toward session bests. Only Time Trial excludes the reset lap from personal bests and ghost records.

**Mobile controls** — Race in landscape. Steer on the left and drift, boost and brake on the right. Reset sits halfway up the left edge. The nitro bar reaches the center mark for one tank and turns gold for Super Nitro. Auto gas is on by default. Hold Brake to slow down, then keep holding to reverse.

Open **Touch layout** in the driving guide, lobby or solo pause menu. Drag a button to move it, then adjust its size and angle. Switch off Auto gas to show the gas pedal. Tap **Save** to keep your settings in this browser for this site.

You can remap the keys. Your browser saves your language, controls and personal bests for each circuit. Switching browsers or site addresses may give you a separate set of records.

### Launch from the Home Screen

On iPhone or iPad, open the [site](https://icedud.github.io/apex-kart/?lang=en) in Safari and choose **Share → Add to Home Screen**. Keep **Open as Web App** enabled if shown. Stay online during the first launch. Once cached, Race AI and Time Trial work offline. The Home Screen app and browser may store records separately.

On Android and in the iOS or iPadOS Home Screen app, tap **Play** on the right edge to open Race Setup or **Update** to check for a new release. On older Android builds, first install 0.1.4 over the existing app to keep your records.

## Racing with a friend

Both drivers should refresh the page before racing to load the same circuits and rules.

**Online** — PeerJS Cloud handles signaling, then the browsers connect directly over WebRTC. The host’s browser runs the race simulation for both drivers, so keep its game tab in the foreground. The game captures no audio or video. A direct connection may reveal your public IP addresses to each other. Share invites only with people you trust.

**Local network** — If both devices can reach each other on the same Wi-Fi, a LAN race keeps traffic local and can reduce the impact of an unstable internet connection. Only the host needs to download the game.

1. The host installs [Node.js](https://nodejs.org/) 22.6 or later, [downloads the game ZIP](https://github.com/IceDuD/apex-kart/archive/refs/heads/main.zip) and extracts it. On Windows, double-click `启动游戏.cmd`. Alternatively, run `npm start` in the project root. Leave the terminal open.
2. On the local page opened by the launcher or listed in the terminal, select **Multiplayer → Create Room** and send your friend the invite link.
3. Your friend opens the link in a browser and selects **Join Race**. They can also open the LAN address marked **同网联机** in the host’s terminal and enter the six-digit code. LAN and public rooms use separate codes.

Run `npm test` from the project root. For self-hosted rooms, see the [deployment guide (Chinese)](./DEPLOY.md).

## Playing and sharing

Share the [game link](https://icedud.github.io/apex-kart/) with friends. Personal playtesting and private races are welcome. The code is public for review. Public hosting, redistribution and commercial use require separate permission. See the [playtest license](./LICENSE.md#english).

<p align="center"><sub>© 2026 IceDuD　·　Thanks to the <a href="https://github.com/peers/peerjs/blob/master/LICENSE">PeerJS 1.5.5</a> community for supporting online play.</sub></p>

