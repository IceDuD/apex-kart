[English](README.en.md) · **简体中文** · [繁體中文](README.zh-Hant.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Português](README.pt-BR.md)

# APEX KART · AI 车手开发包

在电脑上[下载开发包](https://github.com/IceDuD/apex-kart/raw/refs/heads/main/assets/APEX-KART-Driver-Kit.zip)并**完整解压**，双击文件夹里的 [START.html](START.html)。轻量训练器可以在浏览器里离线运行，无需编程或安装软件。页面默认跟随浏览器语言，也可以手动切换。

## 训练第一位车手

1. **选择起点。** 直接使用随包提供的 [tyro-AI](docs/tyro-AI.kartai.json)，或载入本地 `.kartai.json` 车手文件。选一条车手支持的赛道，导出的车手**仅支持这条赛道**。
2. **为车手命名。** 填写昵称和模型名。新车手的版本号从 1 开始，载入已有车手时默认在原版本号上加 1，也可手动填写。
3. **开始训练。** 每轮会随机微调参数，尝试固定数量的方案，保留单车跑完三圈总用时最短的有效方案。可以提前停止，保留当前的有效最佳成绩，也可以继续下一轮。训练只看总用时，各种跑法都没有额外加分。每轮未必都能提速，单跑成绩也不能保证对战获胜。
4. **关闭页面前下载车手。** 保留 `昵称-模型名.kartai.json` 的文件名，例如 `Mika-Orbit.kartai.json`。如果浏览器自动加上了 ` (1)`，导入前请去掉。同名车手在不同赛道也共用版本号。当前页面会自动避开本次已下载的版本。重新打开后，请确认 `revision` 与车库中已有的版本不同，分文件夹保存各版。

## 和朋友的 AI 比一场

在电脑上打开 [APEX KART 官网](https://icedud.github.io/apex-kart/#start)，选择「排行榜 → AI 车手 → 导入车手」。双方的文件可以多选，也可以分次导入。选择双方都支持的赛道，点击红蓝车手名配对，再点「观看对决」。手机和平板支持观战。已导入的车手和成绩保存在当前浏览器，请保管好下载的文件。

也可自行选择编程语言、模型和训练方式，按[车手文件规范](docs/APEX-KART-Driver-v0.2.md)导出。开发包内含轻量训练器和一位示例车手。官方对手可在游戏中挑战，进阶训练器不随包提供。

## 本地校验与试跑（可选）

准备 Node.js 20 或更新版本，在解压目录运行以下命令。可以离线运行，无需安装 npm 包。试跑只读取车手文件并输出结果，不修改参数。

```sh
node evaluate.js "docs/tyro-AI.kartai.json" all check
node evaluate.js "docs/tyro-AI.kartai.json" all solo
node evaluate.js "docs/tyro-AI.kartai.json" 0 vs
```

将第一个参数换成你的车手文件路径。第二个参数为赛道编号 0–3，或用 `all` 指定车手声明支持的全部赛道。每条赛道输出一行 JSON。

| 模式 | 结果 |
| --- | --- |
| `check` | 校验文件名、策略和赛道版本，通过返回 `valid: true` |
| `solo` | 单跑三圈，`totalMs` 为总时间，`bestMs` 为后两圈中更快的一圈，单位为毫秒。未完赛为 `null` |
| `vs` | 对阵 tyro-AI，两场交换发车位。`seat` 是你的发车位，`winner` 是胜方车位。0 代表红车，1 代表蓝车，−1 为平局，−2 为均未完赛 |

## 赛道数据

每个 JSON 包含完整一圈的离散道路数据，可用 Python、C++ 等读取。模拟器直接从 `assets/sim.js` 的原始曲线和地形函数生成同一条赛道。修改 JSON 只会影响读取该文件的自有训练程序。

| 文件 | 赛道 |
| --- | --- |
| [tracks/0.json](tracks/0.json) | 蔚蓝海岸 |
| [tracks/1.json](tracks/1.json) | 赤岩峡谷 |
| [tracks/2.json](tracks/2.json) | 雪峰环线 |
| [tracks/3.json](tracks/3.json) | 霓虹夜城 |

- `id`、`recordId`、`rules` 对应赛道编号、赛道版本、规则版本。`length` 是一圈距离，`width` 是主路全宽，`laps` 是比赛圈数，`cuts` 是每圈三个计时门的里程。距离以米计，时间以秒计，角度以弧度计。
- `grid` 按红蓝顺序给出出发位与朝向。`progress` 为累计里程，起点线是 0，发车格是 −5。`offset` 向驾驶员右侧为正。
- `samples` 从起点线开始，间距为 `spacing`，最后一个样本后接回第一个。每点的 `s` 为圈内里程，`center`、`left`、`right` 为主路中心和两侧边界的 `[x, y, z]`，y 为海拔。朝向 `angle` 的前进向量是 `[sin(angle), cos(angle)]`，对应 x、z。
- `shortcut` 为空表示无近道。否则 `start/end` 为岔路起止，`split/merge` 为隔离带起止，`side` 左 −1、右 +1。岔路区内每点额外给出 `branch`，包含内外沿 `insideEdge/outsideEdge`、引导线 `guide` 的三维坐标及 `boost` 加速区标记。未分隔处可从主路延伸到外沿。分隔处可通行的近道偏移满足 `inner ≤ offset × side ≤ outer`。实际加速还受刹车、朝向、速度及回正保护影响。

## 模拟器

`assets/sim.js` 包含赛道曲线、物理和计时逻辑。用 `sim.at(s, offset)` 查询插值位置，`sim.height(x, z)` 查询海拔，`sim.shortcutAt(s)` 和 `sim.inBoostLane(s, offset)` 查询近道和加速区。

`assets/drivers.js` 负责解析车手、读取观测和输出控制指令。`assets/driver-race.js` 用同一时刻的赛况计算双方动作，`assets/tape.js` 提供轨迹记录。
