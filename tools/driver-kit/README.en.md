**English** · [简体中文](README.md) · [繁體中文](README.zh-Hant.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Português](README.pt-BR.md)

# APEX KART · AI Driver Kit

[Download the kit](https://github.com/IceDuD/apex-kart/raw/refs/heads/main/assets/APEX-KART-Driver-Kit.zip) and **extract the entire ZIP** on your computer. Double-click [START.html](START.html) in the extracted folder. The lightweight trainer runs offline in your browser, with no coding or software installation required. It follows your browser’s language by default. You can switch languages on the page.

## Train your first driver

1. **Choose a starting point.** Use the included [tyro-AI](docs/tyro-AI.kartai.json) or load a local `.kartai.json` file. Choose one circuit the driver supports. Your download will cover **only that circuit**.
2. **Name your driver.** Enter your nickname and a model name. New drivers start at version 1. Loading a driver suggests the next version. You can edit this number.
3. **Start training.** Each round tests a fixed number of small, random parameter changes and keeps the fastest valid three-lap solo run. You can stop early and keep the best valid result so far, or continue for another round. The trainer scores only total time. It gives no bonuses for particular driving styles. A round may yield no improvement, and solo times do not predict every race.
4. **Download your driver before closing the page.** Keep the `nickname-model.kartai.json` filename, for example `Mika-Orbit.kartai.json`. If your browser adds ` (1)`, remove it before importing. Revisions for the same driver name are shared across circuits. The trainer skips numbers already downloaded in this session. After reopening, check `revision` against your garage and keep each version in its own folder.

## Race with a friend

Open [APEX KART](https://icedud.github.io/apex-kart/#start) on a computer. Choose **Leaderboard → AI drivers → Import drivers**. Import both files together or separately. Pick a circuit both drivers support, click the red and blue names to set the lineup, then select **Watch race**. Phones and tablets support spectating. Drivers and results are stored in the current browser, so keep your downloaded files.

You can also build a driver with any language, model or training method. Follow the [driver file specification](docs/APEX-KART-Driver-v0.2.en.md). The kit includes the lightweight trainer and one sample driver. Official opponents are available in the game. The advanced trainer is not included.

## Optional offline checks and test runs

With Node.js 20 or later, run these commands from the extracted kit folder. No network connection or npm packages are required. The evaluator reads the driver file and prints the results without changing any parameters.

```sh
node evaluate.js "docs/tyro-AI.kartai.json" all check
node evaluate.js "docs/tyro-AI.kartai.json" all solo
node evaluate.js "docs/tyro-AI.kartai.json" 0 vs
```

Replace the first argument with the path to your driver file. The second argument is a track ID from `0` to `3`, or `all` for every track listed in the file. The evaluator prints one line of JSON per track.

| Mode | Result |
| --- | --- |
| `check` | Checks the filename, strategy and track version. Returns `valid: true` on success. |
| `solo` | Runs three laps. `totalMs` is the total time and `bestMs` is the faster of laps 2 and 3. Both are in milliseconds, or `null` if the driver fails to finish. |
| `vs` | Runs two races against tyro-AI, swapping starting positions. `seat` identifies your kart and `winner` identifies the winning kart. The red kart is `0` and the blue kart is `1`. A winner of `-1` means a tie and `-2` means neither finished. |

## Track data

Each JSON file contains samples for a full lap. You can read these files from Python, C++ or another language. The simulator builds the same tracks directly from the curves and terrain functions in `assets/sim.js`. Editing the JSON only affects your own programs that read it.

| File | Track |
| --- | --- |
| [tracks/0.json](tracks/0.json) | Azure Coast |
| [tracks/1.json](tracks/1.json) | Redrock Canyon |
| [tracks/2.json](tracks/2.json) | Alpine Circuit |
| [tracks/3.json](tracks/3.json) | Neon City |

- `id`, `recordId` and `rules` identify the track, track version and ruleset. `length` is the lap distance, `width` is the full width of the main road, `laps` is the race length in laps, and `cuts` gives the distances to the three timing gates on each lap. Distances are in metres, times in seconds and angles in radians.
- `grid` lists the starting positions and headings, red first and blue second. `progress` is the cumulative distance along the track. The start line is at 0 and the grid is at −5. Positive `offset` is to the driver’s right.
- `samples` starts at the line, with consecutive points separated by `spacing`. The last point connects back to the first. Each point gives its distance into the lap in `s`. The `center`, `left` and `right` fields give the main road’s centre and boundaries as `[x, y, z]`, where `y` is elevation. The forward vector for heading `angle` is `[sin(angle), cos(angle)]` in the x–z plane.
- `shortcut` is `null` on tracks without a shortcut. Otherwise, `start` and `end` mark the branch, `split` and `merge` mark the divider, and `side` is −1 for left or +1 for right. Samples within the branch include a `branch` object with 3D coordinates for `insideEdge`, `outsideEdge` and the `guide` line, plus a `boost` flag for the boost zone. Where there is no divider, the road extends to the outer edge. Where the divider is present, the shortcut is drivable when `inner ≤ offset × side ≤ outer`. Actual acceleration also depends on braking, heading, speed and reset protection.

## Simulator

`assets/sim.js` contains the track curves, physics and timing logic. Use `sim.at(s, offset)` for an interpolated position and `sim.height(x, z)` for elevation. Query the shortcut and boost zone with `sim.shortcutAt(s)` and `sim.inBoostLane(s, offset)`.

`assets/drivers.js` parses driver files, reads observations and produces controls. `assets/driver-race.js` computes both drivers’ actions from the same race state. `assets/tape.js` records trajectories.
