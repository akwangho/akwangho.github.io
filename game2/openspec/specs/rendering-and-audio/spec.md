# Rendering and Audio Specification

## Purpose
定義無建置、可離線開啟的 Canvas 呈現與 Web Audio 合成音訊，包含畫布縮放、世界與介面繪製、主題音樂、音效及靜音生命週期。猴子貼圖的來源、切割和姿態映射由 character-assets 規格管理。

## Requirements

### Requirement: 離線單頁與邏輯畫布
The game SHALL load plain scripts from index.html without a build step or runtime module fetch and SHALL render into a 960×540 logical Canvas with a responsive 16:9 CSS size.

#### Scenario: 直接開啟與高 DPI
- **GIVEN** 以 file:// 開啟頁面且裝置像素比可能高於一
- **WHEN** 遊戲初始化或監聽到畫布尺寸變化
- **THEN** 本地腳本與貼圖可用，畫布維持 16:9，backing store 始終以 960×540 邏輯尺寸乘最高 2 倍裝置像素比建立並重設繪圖 transform，CSS 尺寸與輸入邏輯座標不互相污染

### Requirement: 世界繪製與主題
The renderer SHALL draw jungle, cave, sky, and boss themes with procedural offscreen parallax backgrounds, world-space entities, foreground silhouettes, and biome-specific ambient effects.

#### Scenario: 世界繪製順序
- **GIVEN** 一個含背景、平台、道具、敵人、玩家與特效的關卡
- **WHEN** 繪製世界
- **THEN** 先畫天空和平鋪視差層，再以鏡頭與震動位移畫裝飾、平台、角色和粒子，最後畫前景；視野外平台、道具與敵人被裁減

#### Scenario: 洞窟與回饋效果
- **GIVEN** 洞窟關卡或遊戲產生受傷、落地、低血量、過關效果
- **WHEN** 繪製對應畫面
- **THEN** 洞窟以玩家為中心加上暗角光圈，震動隨時間衰減歸零，閃光、粒子、浮字、彩帶與低血量邊緣依狀態呈現

### Requirement: 遊戲介面與狀態畫面
The renderer SHALL provide gameplay HUD information and distinct title, pause, clear, upgrade, over, and win overlays without replacing the underlying world contract.

#### Scenario: HUD 與卡片
- **GIVEN** 一輪遊戲正在進行或進入選卡
- **WHEN** 繪製介面
- **THEN** 顯示愛心、香蕉、星星、關卡名與進度或魔王血條，並依狀態顯示抱星、連擊、高台查看提示、強化卡與已持有能力

#### Scenario: 非遊玩狀態
- **GIVEN** 標題、暫停、死亡或勝利狀態
- **WHEN** 玩家查看畫面
- **THEN** 標題顯示最佳紀錄，暫停提供繼續、重開與回標題，結束與勝利提供本輪統計和重玩入口，靜音圖示在各狀態可見

### Requirement: 音訊手勢生命週期
The audio system MUST NOT create or resume an AudioContext before a user gesture and SHALL remain safe when Web Audio is unavailable.

#### Scenario: 第一次互動與不支援音訊
- **GIVEN** 頁面剛載入或瀏覽器沒有 AudioContext
- **WHEN** 鍵盤、畫布指標或觸控互動呼叫 ensure
- **THEN** 支援時只建立一組 master、music 和 sfx 增益節點並恢復 suspended context；不支援時安靜返回且遊戲繼續

### Requirement: 合成音樂與音效
The audio system SHALL synthesize six biome themes with a 16-step look-ahead sequencer and provide event sound effects without external audio files.

#### Scenario: 主題切換與排程
- **GIVEN** 叢林、洞窟、雲端、海灘、夜空或魔王主題
- **WHEN** 進入關卡、重複要求同一主題、暫停或停止音樂
- **THEN** 主題使用各自節拍、旋律與低音，排程器以 0.18 秒 look-ahead 排音符；同名主題不重啟，停止後不再排新音符，恢復時依關卡重新選曲

#### Scenario: 主題和聲與分軌排程
- **GIVEN** 六種主題各自具有四組三和弦與 melody、harmony、bass、drums 分軌
- **WHEN** 16 步排程器排到旋律、低音或每四步的和聲
- **THEN** 三個和聲聲部以 12ms 錯開與有限左右寬度排入 harmony bus，旋律與低音保留原節拍；零長度或零音量不得建立新聲音節點，同名主題不得重建共享 graph

#### Scenario: 共享立體聲混響與降級
- **GIVEN** 使用者手勢已建立 AudioContext，或瀏覽器缺少 Convolver／StereoPanner
- **WHEN** 初始化音訊 graph 並播放音樂或音效
- **THEN** 支援時只建立一個雙聲道 0.85 秒程序 IR 與一個 Convolver，music/sfx 在各自 mute 增益後經有限 send 共用濕聲，不得形成 feedback 或繞過靜音；不支援時保留 dry path，重複 ensure 不得重建資源，短音效結束後斷開節點

#### Scenario: 戰鬥、低血量與魔王動態混音
- **GIVEN** 玩家附近 520px 內有活敵、只剩一顆心、進入魔王戰或魔王血量不高於 3
- **WHEN** 遊戲每幀更新 AudioSys scene
- **THEN** combat、danger 與 rage 目標分別改變並以時間常數平滑淡入淡出，戰鬥 ostinato 與低血量脈衝沿用原主題節拍，低血量旋律略退讓，魔王狂暴提高 combat 層；停止音樂時動態層歸零，不重新啟動主題或改變物理

#### Scenario: 世界事件聲像
- **GIVEN** 螃蟹、貓頭鷹、變色龍、蜜蜂、魔王、敵人擊敗或木桶爆炸具有世界座標
- **WHEN** 事件透過 A.at 呼叫原有音效
- **THEN** 以鏡頭中心為 listener，將來源映射到最大 ±0.72 的 StereoPanner，事件與巢狀呼叫結束後還原先前聲像，沒有 panner 時安全置中且不修改原音效參數或玩法

#### Scenario: 遊戲事件音效
- **GIVEN** 跳躍、收集、受傷、踩擊、衝刺、選卡、檢查點、王座歸位、魔王或勝利事件
- **WHEN** 事件呼叫 A.sfx
- **THEN** 綁定到 AudioSys 的對應合成音效安全執行，解構呼叫也不會因 this 遺失而失敗

### Requirement: 靜音控制
Mute SHALL silence the master gain, suppress new tone and noise synthesis, update the visible icon, and persist the preference immediately.

#### Scenario: 切換靜音
- **GIVEN** 音訊已初始化或尚未初始化
- **WHEN** 玩家按 M 或點擊喇叭區域
- **THEN** muted 狀態反轉、已有 master 增益在 0 與 0.85 間切換、排程不產生新音，重新載入後沿用已儲存的靜音偏好
