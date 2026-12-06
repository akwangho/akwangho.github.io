# 🍌 星星猴子大冒險

給國小五年級小朋友的 2D 橫向捲軸 Roguelite 平台遊戲。直接用現代瀏覽器開啟 `index.html` 即可遊玩；遊戲本體不需要伺服器、套件或網路連線。

## 玩法

- 闖過 **陽光叢林 → 微光洞窟 → 彩虹雲端**，最後打倒 **香蕉大王**。
- 每過一關從三張卡片選一個強化：二段跳、彈簧鞋、疾風之靴、香蕉磁鐵、愛心背包、星星護盾、踩擊波、幸運香蕉、火球、衝刺、羽毛帽。
- 跳到一般敵人頭上可踩擊，空中連續踩擊有加成；刺球不能踩，要避開或用火球。
- 利用彈跳蘑菇、移動平台、藤蔓與問號磚探索路線。
- 每個一般關卡都有一顆 **幸運大星星**：抱起來送到星星王座可換香蕉與補血；受傷或掉洞會掉落，能再撿回來。
- 收集香蕉與星星，通過檢查點會補血；掉洞扣一顆愛心並回到最近檢查點。
- 魔王血量過半會狂暴化，招式更快、椰子更多。

## 操作

| 按鍵 | 功能 |
| --- | --- |
| ← → 或 A D | 移動 |
| 空白鍵 / ↑ / W / Enter | 跳躍；按住可跳較高，取得強化後可二段跳 |
| ↓ 或 S | 平滑往下看；藤蔓上向下爬 |
| 空中靠近藤蔓時按住跳躍或 ↓ | 抓住藤蔓；跳躍往上爬，再按一次跳躍可跳離 |
| X / J | 火球（需要強化） |
| C / K / 左 Shift | 衝刺（需要強化） |
| P / Esc | 暫停 / 繼續 |
| 1 / 2 / 3，或 ← → 後按跳躍 | 選擇強化卡 |
| M 或右上角喇叭 | 靜音 |

手機或平板會自動顯示方向、跳躍、火球、衝刺及暫停觸控按鈕。

> 音樂與音效會在第一次點擊或按鍵後開始播放，符合瀏覽器自動播放規範。

## 高台視野與鏡頭

- 高台上會保留下方地面的可視區域，前方無底缺口顯示警告與建議跳躍弧線。
- 按住 ↓ 可進一步查看下方；放開後平滑回到原本構圖。
- 一般跳躍不重新取景，垂直鏡頭以最近站立表面為錨，避免上下晃動。
- 水平前瞻依實際速度平滑調整，不因原地轉向或按方向鍵瞬移。
- 受傷、魔王落地等震動使用連續衰減波形，不使用逐幀隨機跳動。

## 美術與音訊

- 遊戲本體是 HTML5 Canvas + 原生 JavaScript，無前端框架或 CDN 依賴。
- 玩家使用使用者提供的 **Adorable Plush Monkey Character Sheet**；原圖保存於 `assets/source-sheet.png`。
- `tools/slice_monkey_sheet.py` 將原圖切成 30 個透明 PNG，做背景洪泛移除、邊緣侵蝕、白底去色、羽化與雜點清理，並輸出深底、淺底、棋盤底預覽。
- `js/monkey_frames.js` 是自動產生的幀表，請勿手改；`js/monkey.js` 負責 16 種遊戲姿態、左右翻轉、錨點、受傷 tint 與載入期間的向量備援。
- 背景、平台、道具、敵人與粒子在 `js/art.js` 繪製；音樂與音效由 `js/audio.js` 的 Web Audio API 即時合成。

重新切圖（僅美術維護需要 Python、Pillow、NumPy）：

```sh
python3 tools/slice_monkey_sheet.py
```

## 程式結構

```text
game2/
├── index.html                 頁面、Canvas、觸控按鈕與腳本順序
├── assets/monkey-f/           30 個透明角色／道具幀與 frames.json
├── js/core.js                 常數、數學、存檔、鍵盤與觸控輸入
├── js/navigation.js           高台鏡頭、缺口警示、安全表面定位
├── js/entities.js             玩家物理、敵人、魔王、投射物
├── js/level.js                可重現種子的關卡與新任務生成
├── js/game.js                 遊戲狀態機、主迴圈、HUD 與畫面
├── js/monkey.js               姿態映射、貼圖與向量備援
├── js/art.js / audio.js       場景美術與合成音訊
├── openspec/                  長期維護規格與變更流程
└── test/                      unit、smoke、Chromium E2E
```

## 測試

先安裝開發依賴（只影響測試工具，不影響直接開啟遊戲）：

```sh
npm ci
npx playwright install chromium
npm run test:all
```

也可分開執行：

| 指令 | 內容 |
| --- | --- |
| `npm run test:unit` | VM 隔離的 unit tests：物理、輸入、鏡頭、生成、狀態、任務、貼圖、音訊 |
| `npm run test:coverage` | c8 覆蓋率門檻：85% lines/statements、80% functions、70% branches |
| `npm run test:smoke` | 58 項煙霧檢查、可達性與連通性審計、自動機器人四關通關、全強化與混亂輸入壓力測試 |
| `npm run test:e2e` | 真實 Chromium 直接開啟 `file://`：素材、鍵盤、觸控暫停、高台視野、往下看與勝利流程 |
| `npm run spec:validate` | OpenSpec strict validation |

E2E 截圖輸出到 `test/artifacts/`；coverage HTML 輸出到 `coverage/`。這些測試產物不納入版本控制。

## 維護

- 關卡必須使用傳入 seed 的 RNG，不能在生成函式中直接使用 `Math.random()`，以維持可重現測試。
- 終點、檢查點、重生點與任務物要錨定可站立表面；修改生成器後必須跑多 seed 連通性與完整通關測試。
- 改動角色幀或切片程式後，檢查深色與淺色背景預覽，不可只看透明背景縮圖。
- 新能力要同時考慮鍵盤、觸控、暫停、死亡、換關與輸入 edge 清除。
- 需求與行為準則以 `openspec/specs/` 為準；新功能請先建立 OpenSpec change，再實作與驗證。
