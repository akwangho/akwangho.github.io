# Gameplay Specification

## Purpose
定義單頁平台遊戲的主迴圈、角色物理、關卡狀態流程與場景互動。敵人、強化、永久紀錄、鏡頭與生成的細節分別由對應 capability 規格管理；修改玩法時必須維持這些邊界與既有輸入契約。

## Requirements

### Requirement: 主迴圈與時間步進
The game SHALL use requestAnimationFrame, clamp each frame delta to at most 1/20 second, update the active state, draw once, and clear one-frame input edges after each tick.

#### Scenario: 低幀率與輸入邊緣
- **GIVEN** 瀏覽器分頁休眠後恢復或單幀耗時過長
- **WHEN** 主迴圈收到新的時間戳
- **THEN** 單次更新最多前進 0.05 秒，按下／放開邊緣不會殘留到下一 tick

### Requirement: 可預測的平台物理
The player SHALL use horizontal-then-vertical AABB collision, acceleration, ground friction, gravity with a fall-speed cap, variable jump height, 0.10-second coyote time, and 0.13-second jump buffering.

#### Scenario: 起跳、短按與落地
- **GIVEN** 玩家站在實體或單向平台上，或剛離開平台邊緣
- **WHEN** 玩家在有效時間窗內按跳、提早按跳或提早放跳
- **THEN** 角色可靠起跳、放跳會截斷上升速度，且落地與撞牆後位置不穿透碰撞面

#### Scenario: 單向平台
- **GIVEN** 玩家與 one-way 平台互動
- **WHEN** 玩家由下向上穿過或由上方落下
- **THEN** 上升不被平台擋住，只有符合前次腳底位置的下降碰撞會落地

### Requirement: 一輪遊戲狀態流程
The game SHALL support title, play, pause, clear, upgrade, dying, over, and win states with guarded transitions through iris animations.

#### Scenario: 開始、過關與選強化
- **GIVEN** 玩家由標題開始一輪五顆愛心的遊戲
- **WHEN** 一般關抵達終點並完成過關演出
- **THEN** 流程依序進入 clear、upgrade，選卡後進入下一關 play；前三關完成後進入魔王關

#### Scenario: 暫停、死亡與勝利
- **GIVEN** 一輪遊戲正在進行
- **WHEN** 玩家暫停、愛心歸零或擊敗魔王
- **THEN** 暫停停止世界更新且可恢復；歸零依序進入 dying 與 over；魔王死亡只在 play 狀態觸發一次 clear 後轉 win

#### Scenario: 魔王關死亡重開本關
- **GIVEN** 玩家在魔王關愛心歸零抵達 over，且 overT 已超過輸入寬限
- **WHEN** 玩家按下 R 鍵或點選「重開魔王關」按鈕
- **THEN** 以本關開始時的愛心／香蕉／星星快照重新生成魔王關且保留已選升級；一般關卡的 over 畫面不提供此流程

### Requirement: 場景動作互動
The game SHALL include airborne vine grabbing and climbing, one-use question blocks, bounce mushrooms, and horizontal moving platforms that carry a standing player.

#### Scenario: 藤蔓與問號磚
- **GIVEN** 玩家靠近藤蔓或由下方撞擊未使用的問號磚
- **WHEN** 玩家在空中按住跳或下抓藤、按住跳向上爬、按下向下爬、按跳離藤，或頭部上升碰磚
- **THEN** 對應攀爬與跳離物理生效；問號磚只發放一次香蕉、愛心或星星內容

#### Scenario: 彈跳與載送
- **GIVEN** 玩家快速落到彈跳蘑菇或站上移動平台
- **WHEN** 完成平台碰撞
- **THEN** 蘑菇以高於一般跳躍的速度反彈玩家；移動平台的當幀水平位移傳給玩家

### Requirement: 檢查點、掉洞與終點
Normal stages SHALL activate a checkpoint when passed, respawn a surviving player on the recorded standable surface after a pit fall, and clear at the goal.

#### Scenario: 掉洞後重生
- **GIVEN** 玩家已通過檢查點且仍有超過一顆愛心
- **WHEN** 玩家落到世界下方門檻
- **THEN** 扣除一顆愛心、速度歸零、給予重生無敵時間，腳底與檢查點表面重合後繼續 play

#### Scenario: 啟動檢查點與抵達終點
- **GIVEN** 尚未啟動的檢查點與一般關終點旗
- **WHEN** 玩家向右通過檢查點或進入終點判定範圍
- **THEN** 檢查點只啟動一次、更新重生點並在未滿血時補一心；終點進入 clear 而非重複過關

### Requirement: 大星星搬運任務
A big star SHALL be carryable to a pedestal, drop as a collectable item after unshielded damage or a pit fall, and reset when changing stages.

#### Scenario: 掉落、再撿與歸位
- **GIVEN** 玩家抱著大星星且關卡有未完成王座
- **WHEN** 玩家受傷後再次撿起星星並靠近王座
- **THEN** 王座只領取一次八根香蕉與最多一顆愛心獎勵，抱星狀態結束且不能重複兌獎
