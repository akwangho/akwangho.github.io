# Level Generation Specification

## Purpose
規範 seeded 段落式關卡的可重現範圍、四關內容、可站立表面錨定與導航審計。生成契約涵蓋配置和初始位置；敵人後續 AI、粒子、音效噪音與強化抽卡不被誤認為 seeded 關卡資料。

## Requirements

### Requirement: 可重現生成邊界
Level platforms, enemy types and initial positions, and item types and initial positions SHALL be deterministic for the same stage index and seed.

#### Scenario: 重複使用種子
- **GIVEN** 相同 stage 與 seed
- **WHEN** 呼叫 generateLevel 兩次
- **THEN** 平台、敵人種類與初始位置、道具種類與初始位置一致，生成選擇不使用全域 Math.random

#### Scenario: 非關卡資料的隨機性
- **GIVEN** 兩份相同生成配置進入執行期
- **WHEN** 建立動畫相位、更新 AI、產生粒子或抽強化卡
- **THEN** 這些執行期隨機值不被要求逐值相同，也不得回寫改變 seeded 生成契約

### Requirement: 四關流程與生物群系
The run SHALL contain 3600-pixel jungle, 4000-pixel cave, 4200-pixel sky, and 1500-pixel boss stages in that order, with biome-specific enemy pools and a fixed boss arena.

#### Scenario: 產生完整一輪
- **GIVEN** 任一有效 seed
- **WHEN** 依序產生 stage 0 至 3
- **THEN** 前三關使用各自段落與敵人池，最終關具有完整地面、四座單向平台、香蕉大王與無終點旗的競技場配置

### Requirement: 一般關內容保底
Every normal stage SHALL include at least one vine, one question block, two ordinary stars, one big star, and one pedestal, plus generated enemies and banana targets appropriate to stage length and density.

#### Scenario: 隨機段落未提供保底內容
- **GIVEN** 段落選擇沒有產生足夠互動或收集物
- **WHEN** 生成器完成主要段落
- **THEN** 在真實地面上補藤蔓與問號磚，在可站立表面附近補星星，並配置一組大星星與王座

### Requirement: 安全表面錨定
Goals, checkpoints, fallback collectibles, pedestals, and runtime respawn positions SHALL be anchored to real standable surfaces rather than unsupported gap coordinates.

#### Scenario: 放置關鍵物件與重生
- **GIVEN** 關卡含缺口、窄平台與不同高度平台
- **WHEN** 放置終點、檢查點、大星星或玩家重生點
- **THEN** 水平位置被夾在足夠寬的可站立範圍，表面高度與平台一致，重生時角色腳底與該表面重合

### Requirement: 基礎能力導航審計
Generated normal stages SHALL preserve a spawn-to-goal route in the platform graph using base jump reach, generated bounce pads, and moving-platform allowances without requiring upgrades.

#### Scenario: 多種子連通性審計
- **GIVEN** 多組固定測試種子與三個一般關
- **WHEN** 以 175px 水平間距、143px 上升、303px 蘑菇上升、230px 移動平台間距與 420px 下降寬容建立圖
- **THEN** 起點所在平台可連到承載終點的平台；此圖是生成審計模型，完整操作另由煙霧機器人驗證

#### Scenario: 可達性不是強化前置
- **GIVEN** 新一輪尚未取得任何強化的玩家
- **WHEN** 檢查一般關必要路線
- **THEN** 通關不依賴二段跳、彈簧鞋、衝刺或其他卡片能力，獎勵支線仍須符合道具抽樣可達性審計
