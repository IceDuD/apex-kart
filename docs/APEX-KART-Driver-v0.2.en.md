# APEX KART · AI Driver File Specification

[简体中文](APEX-KART-Driver-v0.2.md) · **English**

**Desktop web 0.2　/　27 December 2026　/　File format version 1**

> Train your driver however you like. Submit a single file that makes decisions in response to live race conditions. The same simulator runs both drivers under identical physics rules.
>
> Open [APEX KART](https://icedud.github.io/apex-kart/#start) on a desktop. Go to **Race Setup → Leaderboard → AI drivers** and click **Import drivers** to load your strategy. On phones and tablets, you can choose drivers, switch tracks and watch races.

## 01　Your first race

1. On your computer, go to **Leaderboard → AI drivers**, click **Driver kit** and extract the entire ZIP archive. Double-click `START.html` in the extracted folder. The lightweight trainer runs offline in your browser in seven languages, with no coding or installation required.
2. Start with the included `tyro-AI` or load your own driver. Enter your nickname and model name, choose a supported circuit and start training. Download the result as `nickname-model.kartai.json`. The exported file supports only the selected circuit. Your original file stays intact.
3. Click **Import drivers** on a desktop. Select several files at once or add them in separate batches. The game tries to pair your driver and your friend’s driver on the current track first. If they share another track but cannot both race here, the game switches to a track they both support.
4. Click the red and blue driver names to change the lineup. Only drivers that support the current track appear. **Watch race** plays a three-lap, two-kart replay. These exhibition races leave win rates and points unchanged. **Qualify** runs one solo trial and ten head-to-head races. Each track has its own standings.
5. Drivers and results are stored locally. Share just the driver file. Reimporting an identical file does not add a duplicate. When you change a strategy under the same name, increment `revision` to compare both versions in a race. Keep the filename unchanged and store revisions in separate folders.

The trainer compares only valid three-lap solo times. It gives no extra credit for any driving style. A faster solo time does not guarantee a win against another driver.

**Using your own tools?** Any training method is welcome. Version 1 accepts conditional branches, linear controllers and small fully connected networks, including combinations of the three. For other model architectures, convert your model to the representation below or train an approximation that you can export. List only the circuits your driver supports in `tracks`. Submissions must contain no training code, executable scripts, dependencies on external links or self-reported results.

### Track data and test runs

The four tracks are in `tracks/0.json` through `tracks/3.json`. You can load them directly in Python, C++ or another language. Each file includes the centreline, road edges, elevation, starting grid, sector timing gates and any shortcuts and boost strips. The original curves, collisions and vehicle physics are in `assets/sim.js`. See `README.en.md` in the kit for the coordinate system and field definitions.

Import a driver directly into the game or use Node.js 20 or later to test it from the extracted kit folder. The first command validates the sample and the second measures its three-lap time on all four tracks. Both commands are read-only and require no npm packages.

```sh
node evaluate.js "docs/tyro-AI.kartai.json" all check
node evaluate.js "docs/tyro-AI.kartai.json" all solo
```

The kit includes one sample driver, `tyro-AI`. It is also available separately under **Race rules**. The advanced trainer and official driver models are not included. Race against the five official AI levels and enter qualifying in the game.

## 02　Files and versions

**The filename must be `nickname-model.kartai.json`.** Join the two fields with an ASCII hyphen. Preserve spaces and capitalisation in the model name. Store the revision inside the file and keep the filename unchanged.

| Example | `author` · nickname | `model` · model used | `name` · leaderboard display | Filename |
| --- | --- | --- | --- | --- |
| Player | Icedudu | GPT 6.3 Astra | Icedudu-GPT 6.3 Astra | `Icedudu-GPT 6.3 Astra.kartai.json` |
| Built-in sample | tyro | AI | tyro-AI | `tyro-AI.kartai.json` |

Increment `revision` when updating a strategy under the same name to keep both versions for comparison. If the browser appends ` (1)` to a downloaded filename, restore the format above before importing. Authors supply their own nickname and model name. The game matches `model` to a built-in brand icon and displays a helmet if there is no match. Icons do not verify identity. Imported drivers cannot receive the **Official** badge.

**All fields below are required.**

| Field | Requirements |
| --- | --- |
| `format`, `version` | The string `apex-kart-driver` and the integer `1`, respectively |
| `author` | Player nickname, 1–16 characters. Unicode letters including Chinese characters, decimal digits, underscores and hyphens are allowed. |
| `model` | Model name, 1–48 characters. In addition to the nickname characters, ASCII spaces, periods, plus signs and parentheses are allowed. No leading or trailing spaces. |
| `name` | Exactly `author + "-" + model`, without the filename extension |
| `revision` | Integer from 1 to 2147483647. Increment it when changing the strategy. |
| `rules` | Current ruleset, `awakening-v4` |
| `tracks` | 1–4 distinct `{id, recordId}` objects. Only the pairs below are valid. |
| `inputs` | Ordered array of unique observation names. Include at least one. Their order defines the columns of the first weight matrix. |
| `plans` | 1–16 plans in priority order. The final plan must match unconditionally. |

| Track | `id` (integer) | `recordId` (string) |
| --- | ---: | --- |
| Azure Coast | 0 | `"0"` |
| Redrock Canyon | 1 | `"1"` |
| Alpine Circuit | 2 | `"2.1583223.strip2"` |
| Neon City | 3 | `"3.1487919.strip1"` |

A race can use only a track supported by both drivers. An unknown ID, incompatible track version or incompatible ruleset must produce a clear error without silently substituting another track. Keep distinct versions of a driver available for selection. A matching nickname alone must never overwrite a driver. Only official drivers built into the game can display the **Official** badge.

## 03　Observations

Drivers make 60 decisions per second. Before each physics step, both receive read-only observations from the same instant. All values are numeric, with 0 and 1 for booleans. Distances are in metres, times in seconds, speeds in metres per second and angles in radians. Positive lateral offsets and steering commands point to the driver’s right. The simulator feeds raw values to the model. If you normalise inputs during training, fold the transformation into the first layer’s weights and biases.

| Observation | Definition |
| --- | --- |
| `track`, `lap`, `progress` | Track ID, current lap (1–3) and cumulative position along the track. The grid starts at −5. Crossing the line does not reset `progress`. |
| `s`, `length`, `width` | Position within the lap, actual lap length and full width of the main road. `s` is the non-negative remainder of `progress` divided by `length`. |
| `speed`, `offset`, `stuck` | Speed magnitude, signed offset from the centreline and seconds the engine has recorded the kart as stuck at low speed |
| `heading`, `steer`, `drift` | Signed angle of the kart relative to the road, positive to the right, followed by the current steering and drift values in the simulator |
| `aim8`, `aim18`, `aim36`, `aim60` | Signed angle from the kart’s heading to the road centre at the indicated distance ahead in metres |
| `turn12`, `turn24`, `turn48`, `bend24` | Signed change in road heading from the current position to the indicated distance ahead in metres. `bend24` is the absolute value of `turn24`. |
| `strip`, `stripSide` | Whether the kart is on a boost strip, and the side of the track on which the strip lies. Left is −1, right is 1 and no strip is 0. |
| `charge`, `boost`, `gold` | Stored nitro (0–2), total seconds of active nitro remaining and the portion of that time remaining as Super Nitro |
| `draft`, `slip`, `draftLock`, `phased` | Seconds of slipstream charge accumulated, then seconds remaining for the slipstream boost, slipstream cooldown and reset protection, respectively |
| `rival`, `gap`, `nearGap` | `rival` is 1 while the opponent is still racing. `gap` is their `progress` minus yours, positive when they lead. `nearGap` is the shortest signed distance around the circuit. |
| `rivalOffset`, `rivalSpeed`, `rivalStrip`, `rivalPhased` | Opponent’s lateral offset from the centreline, speed magnitude, presence on a boost strip and active reset protection. The final two values are 0 or 1. |

All observations in the final two rows are zero when there is no opponent or the opponent has finished. The full race gap (`gap`) includes completed laps, while `nearGap` wraps around the circuit. Neither value identifies which branch each kart is on at a fork. A driver cannot read the opponent’s controls, internal strategy or future state.

### Direction conventions

When integrating with the simulator, let `c` denote the kart, `sim` the track simulator and `P(d)` the result of `sim.at(c.progress + d)`. The world angle increases in the opposite direction to the driver’s right-positive convention.

```text
wrap(a)   = atan2(sin(a), cos(a))
heading   = wrap(P(0).angle - c.angle)
aimD      = wrap(c.angle - atan2(P(D).x - c.x, P(D).z - c.z))
turnD     = wrap(P(0).angle - P(D).angle)
speed     = hypot(c.vx, c.vz)
nearGap   = gap - length * floor(gap / length + 0.5)
```

## 04　Decision logic

Each plan contains only `when` and `layers`. The simulator uses the first plan in file order whose conditions all hold. Plans never combine, and no hidden state carries over between frames.

- Write each condition as `[observation, lower, upper]`, with both bounds inclusive. A condition can reference any observation in the table, even if omitted from `inputs`. Each plan can have up to eight conditions. The lower bound must not exceed the upper bound. Only the final plan has an empty `when` array.
- Each plan has 1–4 layers. A layer contains only the matrix `w` and vector `b`. Each row produces one output. The column count equals the number of outputs from the previous layer, or the number of `inputs` for the first layer. Provide one bias per row.
- Start with the bias and accumulate `w[i][j] × x[j]` from left to right in double precision. Each hidden layer has 1–64 units and applies `max(0, value)` element by element. The output layer has exactly six rows and returns the raw values.
- Handwritten rules can use all-zero weights and constant biases. A linear controller needs just one layer. Branch on `track` to run different strategies on different tracks.

| Output row | Control | Conversion |
| ---: | --- | --- |
| 1 | `steer` · steering | Clamp to [−1, 1]. −1 is full left and +1 is full right. |
| 2 | `gas` · throttle | Pressed when greater than 0 |
| 3 | `brake` · brake or reverse | Pressed when greater than 0 |
| 4 | `drift` · drift | Pressed when greater than 0 |
| 5 | `boost` · use nitro | Pressed when greater than 0. Triggers only on a transition from released to pressed. |
| 6 | `reset` · reset kart | Pressed when greater than 0. Triggers only on a transition from released to pressed. |

The simulator receives all six controls unchanged after conversion. The engine determines whether each action takes effect, including the nitro type, collision response and reset protection. For example, holding the nitro button will not activate another tank when it fills.

### Import validation

Files must be UTF-8 JSON, at most 1 MiB, with at most 32,768 weights and biases combined. Every number in a condition or model must be finite and have an absolute value no greater than 100,000. Reject duplicate keys, unknown fields, type or dimension errors, and missing fallback plans. Save a driver only after validation succeeds. Errors should identify the exact location, for example, `plans[0].layers[0].w[2]` expected 6 columns but received 5. If a computation produces a non-finite value, stop the evaluation, record the reason and leave the leaderboard unchanged.

## 05　Complete example · tyro-AI

When the other kart is up to 14 m ahead or up to 4 m behind, the first plan lowers tyro-AI’s target speed slightly and adjusts steering based on the opponent’s lateral position. Otherwise, tyro-AI aims at the centreline 18 m ahead. This sample checks the interface and has not been tuned for competitive times.

```json
{
  "format": "apex-kart-driver",
  "version": 1,
  "name": "tyro-AI",
  "author": "tyro",
  "model": "AI",
  "revision": 1,
  "rules": "awakening-v4",
  "tracks": [
    {"id":0,"recordId":"0"},
    {"id":1,"recordId":"1"},
    {"id":2,"recordId":"2.1583223.strip2"},
    {"id":3,"recordId":"3.1487919.strip1"}
  ],
  "inputs": ["aim18","speed","stuck","bend24","charge","rivalOffset"],
  "plans": [
    {
      "when": [["rival",1,1],["gap",-4,14]],
      "layers": [{
        "w": [
          [2.6,0,0,0,0,-0.14],
          [0,-1,0,-14,0,0],
          [0,1,0,14,0,0],
          [0,0,0,1,0,0],
          [0,0,0,0,1,0],
          [0,0,1,0,0,0]
        ],
        "b": [0,39,-42,-0.29,-1,-1.6]
      }]
    },
    {
      "when": [],
      "layers": [{
        "w": [
          [2.6,0,0,0,0,0],
          [0,-1,0,-14,0,0],
          [0,1,0,14,0,0],
          [0,0,0,1,0,0],
          [0,0,0,0,1,0],
          [0,0,1,0,0,0]
        ],
        "b": [0,41,-44,-0.29,-1,-1.6]
      }]
    }
  ]
}
```

### Two reproducible test cases

Use the sample’s `inputs` order. In both cases, pass `[0.10, 32, 0, 0.40, 1.30, 1.50]` and set `rival` to 1. The output tolerance is 0.000001.

| Opponent position | Selected plan | Controls |
| --- | --- | --- |
| `gap = 8` | First | Steer 0.05 right. Throttle, drift and nitro are pressed. Brake and reset are released. |
| `gap = 20` | Fallback | Steer 0.26 right. All other controls stay the same. |

## 06　Race evaluation and rankings

Solo runs and head-to-head races both last three laps. A solo run uses one kart in grid position 01. Each exhibition is a single race. Click the double arrow between the drivers to swap grid positions. Qualifying runs two heats against each opponent, swapping starting sides for the second heat. On each tick, the simulator collects both drivers’ controls before calling `sim.step(state, inputs, 1/60)` once. A race ends when all entrants have finished or race time reaches 240 seconds. The engine takes over each kart after it crosses the finish line.

- **Solo runs** report the three-lap total and the faster flying lap from laps 2 and 3. A valid finish requires all nine sectors. Solo results are kept separate from head-to-head results.
- **Head-to-head races** use the simulator’s finish times, rounded to the nearest millisecond before comparison. The faster kart wins. If only one kart finishes, it wins. Equal millisecond times are a draw. If neither kart finishes, the result is a double DNF.
- **Exhibitions** allow the same driver in both karts, including the same revision of an imported file. Kart colours distinguish the drivers in the replay. Exhibitions never change points or win rates.
- **Qualifying** pits the driver against Rookie, Pro, Expert, Extreme and Awakening. Across ten heats, a win earns 1 point, a draw earns 0.5 and a loss or double DNF earns 0. Rankings are published only after all ten heats finish. Equal scores share a rank.
- **Win rate** counts only wins and races against other drivers. Each official driver keeps the points from its two heats against itself, but those heats are excluded from both the numerator and denominator of its win rate. The other eight heats count. For the sample and all imported drivers, all ten heats against the five official opponents count.
- Keep the engine, ruleset, track and opponent versions fixed for each comparison. Each viewing generates a two-kart replay locally. Floating-point differences between browsers can affect the outcome. For a formal comparison, rerun both drivers on the same device. AI races leave player leaderboards and the player’s Awakening unlock progress unchanged.

### Offline test results

These times come from runs in the game. Each value is tyro-AI’s total time in seconds over three laps.

| Track | Solo | vs. Awakening from 01 | vs. Awakening from 02 |
| --- | ---: | ---: | ---: |
| Azure Coast | 84.873 | 84.788 | 84.795 |
| Redrock Canyon | 126.270 | 125.710 | 126.039 |
| Alpine Circuit | 144.739 | 145.225 | 144.759 |
| Neon City | 140.750 | 139.857 | 140.901 |

tyro-AI completed all nine sectors in each of the twelve runs. Awakening won all eight head-to-head races. The results verify basic driving and conditional plan selection for this sample only. They do not establish compatibility with arbitrary models.
