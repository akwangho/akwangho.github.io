# Character Assets Specification

## Purpose
規範指定猴子角色素材從原始形象表到遊戲逐幀貼圖的可重建流程，包含透明去背、白邊與殘影清理、姿態映射、腳底錨點、離線載入及向量備援，確保不同背景與各種玩法中維持一致、乾淨的角色外觀。

## Requirements

### Requirement: 指定來源與可重建切割
The character pipeline SHALL use the provided 1536×1024 Adorable Plush Monkey Character Sheet and provide a reproducible slicing script.

#### Scenario: 重建角色幀
- **GIVEN** assets/source-sheet.png 與 tools/slice_monkey_sheet.py
- **WHEN** 以含 Pillow、NumPy 的 Python 執行切割工具
- **THEN** 產生 30 個 RGBA PNG、assets/monkey-f/frames.json、js/monkey_frames.js 執行期幀表與深色／淺色／棋盤預覽

### Requirement: 透明邊緣品質
Exported frames MUST NOT contain visible matte-white outlines, enclosed background gaps, dust remnants, shadows, or unrelated annotation marks during gameplay.

#### Scenario: 在不同背景檢查邊緣
- **GIVEN** 切割後角色與道具幀
- **WHEN** 疊在深色、淺色與棋盤背景
- **THEN** 邊緣無未鏤空白邊，腳間與腋下背景透明，猴體、奶油色臉肚與格紋白格不被誤刪；預覽圖供人工檢查而非以檔案存在代替品質驗收

#### Scenario: 自動像素邊界檢查
- **GIVEN** Chromium 已載入全部原始 PNG 幀
- **WHEN** E2E 讀取每個像素並檢查與透明像素相鄰的半透明輪廓
- **THEN** 近白低彩度外輪廓像素為零；測試瀏覽器專用 file:// 讀像素旗標不得被套用到正式遊戲或部署設定

### Requirement: 姿態與玩法對應
The renderer SHALL map idle, walk, run, jump, fall, skid, hurt, dead, win, climb, carry, carryWalk, shoot, sit, sleep, and hang to source frames or visually consistent synthesized motion.

#### Scenario: 使用全部姿態
- **GIVEN** 遊戲需要任一 16 種已定義姿態與左右方向
- **WHEN** 呼叫 drawMonkey
- **THEN** 使用正確腳底中心 ax/ay 錨點、翻面、縮放與微動態；缺少專用幀時以相近形象合成，爬藤可依 vineX 對位，受傷與死亡使用快取泛紅版本

#### Scenario: 姿態選擇與遊戲狀態
- **GIVEN** 玩家移動、跳落、受傷、死亡、爬藤、抱星、發射、發呆或過關
- **WHEN** 選擇當幀姿態
- **THEN** 速度與狀態對應 walk/run/skid/jump/fall/hurt/dead/climb/carry/shoot/win，地面靜止逾 4 秒與 9 秒分別進入 sit 與 sleep

#### Scenario: 轉向、煞車與貼圖眨眼
- **GIVEN** 使用官方貼圖或向量備援的玩家正在移動或待機
- **WHEN** 方向反轉、高速煞車或眨眼週期到達
- **THEN** 貼圖地面轉向以 0.18 秒側面、四分之三背面、正背面序列演出且物理方向立即生效，不經過零寬紙片狀態；向量備援同樣不作零寬壓扁，煞車變形幅度隨速度增加，idle 與 walk 貼圖以不修改來源 PNG 的眼眶覆繪眨眼

#### Scenario: 距離驅動的地面步態
- **GIVEN** 玩家使用保留單一官方 side/run 貼圖的走路或跑步姿態
- **WHEN** 玩家在地面實際位移、鬆開方向後滑行、離地或持續推牆
- **THEN** 正規化步態相位依實際位移與速度階層前進，四個程序關鍵姿態平滑插值且循環邊界連續；滑行延續相位、空中凍結、推牆不原地踏步，不得混拼身形不同的 side/run 貼圖或改變碰撞與操作數值

#### Scenario: 起跳、滯空、落地與受傷過場
- **GIVEN** 玩家跳躍、經過頂點、下落、落地、真正受傷或從坑洞重生
- **WHEN** 選擇 locomotion 姿態與程序動態
- **THEN** 起跳在輸入當幀生效並以 airT/vy 演出上升與頂點差異，下落速度影響姿態，軟／重落地分別有 0.10／0.16 秒重心過場；0.36 秒 hurtT 獨立於 1.6 秒 inv，重生只閃爍不誤播 hurt，彈簧與再次離地立即取消落地過場，所有貼圖維持腳底 ax/ay 錨點

### Requirement: 離線載入與備援
The game SHALL load sprite metadata as a plain generated script without fetch and SHALL retain a vector monkey fallback for loading, missing-frame, or image-failure cases.

#### Scenario: 直接開啟 index.html 或圖片失敗
- **GIVEN** 使用 file:// 且無網路，或任一圖片尚未可用
- **WHEN** 開啟遊戲或繪製缺少圖像的姿態
- **THEN** 遊戲仍可操作，全部載入完成前使用同形象向量備援；載入結束後個別缺幀也退回向量繪製，不阻塞主迴圈
