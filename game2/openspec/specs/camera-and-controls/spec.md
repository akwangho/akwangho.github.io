# Camera and Controls Specification

## Purpose
定義 960×540 邏輯畫面的鏡頭構圖、缺口提示與跨裝置輸入，讓玩家在不同高度的平台上能預判前方缺口和安全落點，同時避免轉向、一般跳躍或查看下方造成刺激性鏡頭跳動。

## Requirements

### Requirement: 高台下方可視性
The camera SHALL treat a standing surface more than 70 logical pixels above normal ground as elevated and SHALL frame normal ground no lower than logical y=458, leaving at least 82 pixels below it in the 540-pixel-high view.

#### Scenario: 站在高台
- **GIVEN** 玩家站立表面比一般地面高 70px 以上，且下方存在一般地面
- **WHEN** 鏡頭完成平滑構圖
- **THEN** 玩家、平台前緣、下方地面帶與缺口提示同時可見，並顯示按住下的查看提示

### Requirement: 向下查看
The controls SHALL provide a held Down action that smoothly reveals more of the area below without itself changing horizontal facing or triggering a jump.

#### Scenario: 按住與放開下方向
- **GIVEN** 玩家位於高台或一般地面
- **WHEN** 玩家按住 Down、S 或觸控下按鈕後放開
- **THEN** 高台垂直目標額外下移 86px、一般地面下移 64px，實際鏡頭平滑趨近目標並在放開後返回

#### Scenario: 藤蔓上的下方向
- **GIVEN** 玩家已抓住藤蔓
- **WHEN** 玩家按住下方向
- **THEN** 同一輸入用於向下爬而不是改變面向或觸發跳躍

### Requirement: 水平鏡頭穩定性
The horizontal camera target SHALL use exponentially smoothed actual horizontal velocity, cap velocity look-ahead at 68 logical pixels, and MUST NOT use instantaneous facing direction.

#### Scenario: 原地左右轉向
- **GIVEN** 玩家水平速度為零
- **WHEN** 玩家交替按 Left 與 Right
- **THEN** face 改變不會改變鏡頭目標，水平目標被限制在關卡邊界內

### Requirement: 垂直跳躍錨定
The vertical camera SHALL anchor to the last standing surface during ordinary jumps and SHALL follow the player downward only after the feet fall more than 180 pixels below that anchor or after a new landing.

#### Scenario: 一般跳躍與長距離下落
- **GIVEN** 玩家從地面起跳
- **WHEN** 玩家尚未落地且相對錨點位移未超過長下落門檻
- **THEN** 垂直目標維持穩定；超過門檻或落到新表面後才重新取景，且目標限制在鏡頭垂直邊界內

### Requirement: 缺口偵測與提示
The ledge detector SHALL examine grounded support within the configured look-ahead, ignore effectively continuous adjacent platforms, and distinguish a lower safe landing from an unsupported dangerous gap.

#### Scenario: 安全下降與無底缺口
- **GIVEN** 玩家接近平台前緣
- **WHEN** 前方有較低安全表面、相鄰近等高平台或真正缺口
- **THEN** 安全下降顯示藍色向下提示、相鄰平台不誤報，危險缺口顯示黃色邊緣與跳躍警示並在可判定落點時畫出導引弧線

### Requirement: 鍵盤、指標、觸控與手把輸入
The game SHALL map keyboard, scaled canvas pointer input, coarse-pointer touch buttons, and gamepads to held actions and one-frame edges, and SHALL clear held and edge state on blur.

#### Scenario: 操作映射
- **GIVEN** 玩家使用鍵盤或觸控
- **WHEN** 操作移動、跳躍、火球、衝刺、暫停或靜音
- **THEN** Left/A 與 Right/D 移動，Space/Up/W/Enter 跳躍，X/J 火球，K/左 Shift 衝刺，C 只截圖，P/Escape 暫停，M 靜音；觸控提供左右、下、跳、火球、衝刺與暫停／繼續

#### Scenario: 手把遊玩與選單
- **GIVEN** 瀏覽器提供一個已連接的標準手把
- **WHEN** 操作方向鍵／左搖桿、A、B、X、Y 或 Start
- **THEN** 方向控制移動並以按下邊緣操作卡片，A 跳躍／確認、B 衝刺、X 火球、Start 暫停，Y 在暫停或魔王關結算重開本關；持續按住方向或 Y 不得連發邊緣

#### Scenario: 邊緣、卡片與失焦
- **GIVEN** 玩家按住按鍵、點擊畫布或切換視窗焦點
- **WHEN** keydown 重複、keyup、pointer cancel、每幀結束或 blur 發生
- **THEN** 重複 keydown 不新增邊緣，指標座標縮放到邏輯畫布，1/2/3 與左右邊緣可操作卡片，方向鍵與跳躍鍵不捲動頁面，失焦後不持續移動
