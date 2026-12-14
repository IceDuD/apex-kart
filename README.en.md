<p align="center"><a href="./README.md">简体中文</a> &nbsp;·&nbsp; <strong>English</strong></p>

<h1 align="center"><img src="./assets/mark.svg" width="32" alt=""> APEX KART</h1>

<p align="center">3D kart racing in your browser. Take on a friend over three laps or chase three purple sectors on your own.</p>

<p align="center">
  <a href="https://icedud.github.io/apex-kart/?lang=en#start"><strong>▶ Enter Game</strong></a>
  &nbsp; &nbsp; <a href="https://icedud.github.io/apex-kart/?lang=en">Explore the site</a>
</p>

<a href="https://icedud.github.io/apex-kart/?lang=en#start"><img src="./docs/race.webp" width="100%" alt="APEX KART gameplay. Click to open the game page."></a>

## Pick a circuit

<table>
  <tr>
    <td width="25%" align="center"><img src="./assets/circuit.webp" alt="Coastal highway"><br><strong>Azure Coast</strong><br>960 m · Beginner</td>
    <td width="25%" align="center"><img src="./assets/canyon.webp" alt="Sandstone cliffs"><br><strong>Redrock Canyon</strong><br>1,346 m · Intermediate</td>
    <td width="25%" align="center"><img src="./assets/alpine.webp" alt="Mountain pass"><br><strong>Alpine Circuit</strong><br>1,538 m · Hard</td>
    <td width="25%" align="center"><img src="./assets/neon.webp" alt="City streets at night"><br><strong>Neon City</strong><br>1,440 m · Extreme</td>
  </tr>
</table>

For a first run, choose **Azure Coast → Race AI → Rookie**. Hold drift through the first left turn and release as the kart lines up with the exit. Once you have a full nitro charge, hit Space on the straight.

- [**Race AI**](https://icedud.github.io/apex-kart/?lang=en&setup=solo) — Four difficulty levels, from Rookie to Extreme. Both karts use the same physics. The first to complete three laps wins.
- [**Time Trial**](https://icedud.github.io/apex-kart/?lang=en&setup=trial) — Cross the start line and run as many laps as you like. Purple marks the fastest time for a sector. Your three best sector times add up to your theoretical best lap.
- [**Multiplayer**](https://icedud.github.io/apex-kart/?lang=en&setup=online) — Pick a circuit, select **Create Room**, then **Copy Invite Link**. Send it to a friend. The countdown starts when they join.

## Controls

| Default keys | Action |
| --- | --- |
| <kbd>W</kbd> / <kbd>↑</kbd>　<kbd>S</kbd> / <kbd>↓</kbd> | Accelerate and brake. Keep braking after you stop to reverse. |
| <kbd>A</kbd> <kbd>D</kbd> / <kbd>←</kbd> <kbd>→</kbd> | Steer. Hold <kbd>Shift</kbd> while turning to drift and charge nitro. |
| <kbd>Space</kbd> | Spend one charge for a 1.85-second boost. Store up to two and press again to extend the boost. |
| <kbd>R</kbd> | Reset the kart. The lap still counts toward the race but cannot set a personal best. |
| <kbd>Esc</kbd> | Pause a solo run or open the exit prompt in multiplayer. |

Remap the keys or use multi-touch controls in landscape on mobile. Your browser saves your language, controls and personal bests for each circuit. Switching browsers or site addresses may give you a separate set of records.

## Racing with a friend

**Online** — PeerJS Cloud handles signaling, then the browsers connect directly over WebRTC. The host’s browser runs the race simulation for both drivers, so keep its game tab in the foreground. The game captures no audio or video. A direct connection may reveal your public IP addresses to each other. Share invites only with people you trust.

**Local network** — If your network blocks direct connections and both devices can reach each other on the same LAN, the host can use Node.js 22.6 or later. Run `npm start` in the project root, open the address printed in the terminal and create a room there. Send the new invite link to your friend. Keep the terminal open to run the local WebSocket server.

Run `npm test` from the project root. For self-hosted rooms, see the [deployment guide (Chinese)](./DEPLOY.md).

<p align="center"><sub>Thanks to the <a href="https://peerjs.com/">PeerJS</a> community. Online multiplayer uses PeerJS 1.5.5.</sub></p>
