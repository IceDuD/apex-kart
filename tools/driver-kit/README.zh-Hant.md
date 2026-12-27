[English](README.en.md) · [简体中文](README.md) · **繁體中文** · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Português](README.pt-BR.md)

# APEX KART · AI 車手開發套件

在電腦上[下載套件](https://github.com/IceDuD/apex-kart/raw/refs/heads/main/assets/APEX-KART-Driver-Kit.zip)並**完整解壓縮**，按兩下資料夾中的 [START.html](START.html)。輕量訓練工具可在瀏覽器中離線使用，無須寫程式或安裝軟體。頁面預設跟隨瀏覽器語言，也可以手動切換。

## 訓練你的第一位車手

1. **選擇起點。** 直接使用套件中的 [tyro-AI](docs/tyro-AI.kartai.json)，或載入電腦中的 `.kartai.json` 車手檔。選一條車手支援的賽道，匯出的車手**只支援這條賽道**。
2. **為車手命名。** 填寫暱稱與模型名稱。新車手的版本號從 1 開始，載入現有車手時預設在原版本號上加 1，也能自行修改。
3. **開始訓練。** 每輪會隨機微調參數，測試固定數量的方案，保留單車跑完三圈總時間最短的有效方案。你可以提前停止，保留目前的有效最佳成績，也能再訓練一輪。評分只看總時間，任何跑法都沒有額外加分。每輪未必都能進步，單跑成績也不能保證對戰獲勝。
4. **關閉頁面前下載車手。** 保留 `暱稱-模型名稱.kartai.json` 的檔名，例如 `Mika-Orbit.kartai.json`。如果瀏覽器自動加上 ` (1)`，匯入前請刪除這段文字。同名車手在不同賽道也共用版本號。此頁面會自動略過本次已下載的版本。重新開啟後，請確認 `revision` 與車庫裡的版本不同，並將各版分開存放在不同資料夾。

## 和朋友的 AI 比一場

在電腦上開啟 [APEX KART 官網](https://icedud.github.io/apex-kart/#start)，選擇「排行榜 → AI 車手 → 匯入車手」。雙方的檔案可以一次選取或分批匯入。選擇雙方都支援的賽道，點選紅、藍車手名稱配對，再按「觀看對決」。手機和平板可觀戰。匯入的車手與成績儲存在目前的瀏覽器中，請妥善保管下載的檔案。

也可以自由選擇程式語言、模型與訓練方式，依照[車手檔案規格（簡體中文）](docs/APEX-KART-Driver-v0.2.md)匯出。套件內含輕量訓練工具與一位範例車手。官方對手可在遊戲中挑戰，套件未附進階訓練工具。

## 本機驗證與試跑（選用）

在解壓縮後的資料夾中使用 Node.js 20 或更新版本執行以下指令。可離線執行，無須安裝 npm 套件。試跑工具只會讀取車手檔案並輸出結果，不會變更參數。

```sh
node evaluate.js "docs/tyro-AI.kartai.json" all check
node evaluate.js "docs/tyro-AI.kartai.json" all solo
node evaluate.js "docs/tyro-AI.kartai.json" 0 vs
```

第一個參數換成你的車手檔案路徑，第二個參數指定賽道編號 `0` 至 `3`，或用 `all` 測試檔案中列出的所有賽道。每條賽道輸出一行 JSON。

| 模式 | 結果 |
| --- | --- |
| `check` | 檢查檔名、策略與賽道版本，通過後傳回 `valid: true`。 |
| `solo` | 單車跑三圈，`totalMs` 是總時間，`bestMs` 是後兩圈中較快的圈速。兩者都以毫秒計，未完賽則為 `null`。 |
| `vs` | 對戰 tyro-AI 兩場，互換起跑位置。`seat` 是你的車位，`winner` 是勝方車位。`0` 為紅車、`1` 為藍車、`-1` 為平手、`-2` 為雙方皆未完賽。 |

## 賽道資料

每個 JSON 檔案含有完整一圈的取樣點，可用 Python、C++ 或其他語言讀取。模擬器會使用 `assets/sim.js` 中的曲線與地形函式建立相同的賽道。修改 JSON 只會影響讀取該檔案的自訂程式。

| 檔案 | 賽道 |
| --- | --- |
| [tracks/0.json](tracks/0.json) | 蔚藍海岸 |
| [tracks/1.json](tracks/1.json) | 赤岩峽谷 |
| [tracks/2.json](tracks/2.json) | 雪峰環線 |
| [tracks/3.json](tracks/3.json) | 霓虹夜城 |

- `id`、`recordId`、`rules` 分別為賽道編號、賽道版本與規則版本。`length` 是單圈長度，`width` 是主路全寬，`laps` 是比賽圈數，`cuts` 為每圈三個計時點的里程。距離以公尺計，時間以秒計，角度以弧度計。
- `grid` 依紅車、藍車的順序列出起跑位置與方向。`progress` 為累計里程，起跑線為 0，起跑格為 −5。`offset` 向車手右側為正。
- `samples` 從起跑線開始，間距為 `spacing`，最後一點連回第一點。各點的 `s` 是圈內里程，`center`、`left`、`right` 為主路中心及兩側邊界的 `[x, y, z]` 座標，y 為海拔。方向角 `angle` 在 x–z 平面的前進向量是 `[sin(angle), cos(angle)]`。
- 沒有近道時 `shortcut` 為 `null`。有近道時，`start`、`end` 標示岔路起訖，`split`、`merge` 標示分隔帶起訖，`side` 左為 −1、右為 +1。岔路內各點另有 `branch`，含內外緣 `insideEdge`、`outsideEdge` 與引導線 `guide` 的三維座標，`boost` 標示加速區。無分隔帶時可行駛至外緣，有分隔帶時近道範圍為 `inner ≤ offset × side ≤ outer`。實際加速還取決於煞車、方向、速度與回正保護。

## 模擬器

`assets/sim.js` 包含賽道曲線、物理與計時邏輯。用 `sim.at(s, offset)` 查詢插值位置，`sim.height(x, z)` 查詢海拔，`sim.shortcutAt(s)` 和 `sim.inBoostLane(s, offset)` 查詢近道與加速區。

`assets/drivers.js` 解析車手檔案、讀取觀測值並輸出控制指令。`assets/driver-race.js` 使用同一時間點的賽況計算雙方動作，`assets/tape.js` 可記錄行駛軌跡。
