# Entities and Upgrades Specification

## Purpose
定義一輪遊戲內的強化卡、敵人與魔王行為、投射物和收集經濟，讓新增內容或調整數值時維持可理解的戰鬥、獎勵與傷害規則。卡片和敵人配置屬於本輪狀態，不構成跨頁面永久解鎖。

## Requirements

### Requirement: 強化抽卡與套用
The upgrade system SHALL offer three cards after each normal stage, exclude already owned persistent abilities, apply one choice, and transition to the next stage.

#### Scenario: 選擇卡片
- **GIVEN** 過關演出後出現三張卡
- **WHEN** 玩家點擊卡片、以左右鍵或手把方向加跳躍／A 確認，或按 1/2/3
- **THEN** 只套用所選效果並回到 clear 轉場，下一關建立玩家時使用更新後能力；手把持續按住方向不得每幀重複移動選擇

#### Scenario: 重複、前置能力與補血保底
- **GIVEN** 部分或全部持久能力已持有
- **WHEN** 建立候選卡池
- **THEN** 持久能力 id 不重複加入 run.upg；未取得 dash 時排除 wind，已取得 tjump 時排除效果已涵蓋的 djump；heart 可提高上限並補滿且可再次出現，候選不足三張時以 heal 補齊，heal 只補滿不進入 run.upg

### Requirement: 移動、經濟與防禦強化
Upgrades SHALL implement djump, spring, boots, magnet, heart, shield, lucky, and feather with their player-construction or gameplay effects.

#### Scenario: 建構與移動效果
- **GIVEN** 玩家持有對應能力
- **WHEN** 建立玩家、跳躍、跑步或按住跳下落
- **THEN** djump 允許總共兩跳，spring 提高跳躍初速，boots 提高水平速限，feather 加強空中控制並降低下落重力

#### Scenario: 收集與防禦效果
- **GIVEN** 玩家持有 magnet、lucky、heart 或 shield
- **WHEN** 收集香蕉、套用愛心背包、進入新關或受到可格擋傷害
- **THEN** magnet 在 190px 內吸引香蕉，lucky 使香蕉價值加倍，heart 增加一點上限並補滿，shield 每關開始獲得一次格擋且不扣心

### Requirement: 主動與踩擊強化
The fire, dash, and shock upgrades SHALL provide respectively cooldown-limited projectiles, immediate invulnerable horizontal bursts, and area damage after a stomp.

#### Scenario: 火球與衝刺
- **GIVEN** 玩家已取得 fire 或 dash 且冷卻完成
- **WHEN** 對應按下邊緣發生
- **THEN** 火球以 0.38 秒冷卻向面向方向發射；衝刺在當次更新立即以 640px/s 移動 0.18 秒、冷卻 0.9 秒並免除一般敵人傷害

#### Scenario: 踩擊波
- **GIVEN** 玩家持有 shock 並踩死敵人
- **WHEN** 附近有其他存活敵人
- **THEN** 以被踩敵人為中心對 155px 內目標執行擊殺效果並顯示衝擊波

### Requirement: 敵人行為與踩擊
Enemies SHALL implement distinct snail and spiky patrols, frog hops, bee pursuit, bat swoops, ghost pursuit, and cloud rain, with spiky explicitly not stompable.

#### Scenario: 接觸與踩擊
- **GIVEN** 玩家接觸一般敵人
- **WHEN** 玩家以足夠下降速度接觸敵人上半身或從側面碰撞
- **THEN** 可踩敵人死亡並反彈玩家，刺球仍造成傷害；每次一般擊殺給兩根香蕉，空中連續踩擊自第二次起另給遞增連擊獎勵

#### Scenario: 敵人更新
- **GIVEN** 各類敵人與玩家距離改變
- **WHEN** 敵人更新
- **THEN** 地面敵人巡邏或跳向玩家，飛行敵人依各自追蹤、懸掛俯衝、返回或發射雨滴規則移動，位置與生命值保持有效

#### Scenario: 預告方向承諾
- **GIVEN** 變色龍或蜜蜂已進入攻擊前搖
- **WHEN** 玩家在預告期間繞到敵人另一側
- **THEN** 變色龍保持進入瞄準時的方向，蜜蜂保持預告開始時鎖定的俯衝向量，正式攻擊不再逐幀改瞄

#### Scenario: 一般敵人擊敗演出與即時結算
- **GIVEN** 一般敵人受到一次有效擊敗效果
- **WHEN** 碰撞與獎勵結算完成
- **THEN** alive 立即為 false 且獎勵不可重複取得，同時保留 0.24 秒方向性彈出、壓扁與淡出演出；演出只在 play 更新且不恢復碰撞

### Requirement: 香蕉大王戰
The final boss SHALL start with six health, use aimed jumps with two ground waves and thrown nuts, enter a faster three-health rage phase that adds a wall-charge attack ending in a stun punish window, and honor one-second hit invulnerability.

#### Scenario: 兩階段招式
- **GIVEN** 魔王在競技場中等待、準備跳躍或準備投擲
- **WHEN** 血量高於三點或降至三點以下
- **THEN** 一般階段投兩顆椰子，狂暴階段投三顆且縮短等待與準備時間；落地向左右產生震波且魔王不離開競技場

#### Scenario: 狂暴衝鋒與暈眩破綻
- **GIVEN** 魔王處於狂暴階段並完成衝鋒前搖
- **WHEN** 玩家在衝鋒期間改變位置，或魔王衝到競技場邊界
- **THEN** 衝鋒方向在衝出瞬間鎖定不再追蹤，撞牆後進入暈眩且側面接觸不傷害玩家，暈眩結束回到等待；血量高於三點時不出現衝鋒

#### Scenario: 受擊與死亡
- **GIVEN** 玩家踩魔王頭或火球命中
- **WHEN** 魔王不處於受擊無敵時間
- **THEN** 每次有效傷害扣一點血、重設招式狀態並播放 0.14 秒受擊擠壓，擠壓不改變碰撞或延長無敵；歸零時只標記死亡一次並通知遊戲進入勝利流程

### Requirement: 道具、投射物與傷害
Items and projectiles SHALL apply collection, collision, lifetime, and damage rules without repeated collection or repeated damage during player invulnerability.

#### Scenario: 一般收集
- **GIVEN** 玩家接觸香蕉、愛心或普通星星
- **WHEN** 道具尚未被收集
- **THEN** 香蕉增加分數，愛心在未滿血時補一點、滿血時改給五根香蕉，星星增加本輪星星數，且道具只生效一次

#### Scenario: 受傷與投射物生命週期
- **GIVEN** 玩家被敵人、椰子、雨滴或震波命中
- **WHEN** 玩家不在受傷無敵或衝刺狀態且沒有護盾
- **THEN** 扣一心、給予 1.6 秒受傷無敵與擊退；歸零進入 dying，投射物依種類在撞平台、有效命中或壽命結束時移除
