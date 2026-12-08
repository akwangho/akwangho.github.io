# Save and Progression Specification

## Purpose
區分只在單輪存在的進度與跨頁面保存的最佳紀錄，定義種子、能力與愛心如何沿關卡前進，以及 localStorage 不可用或資料損壞時的降級行為。此遊戲不保存中途關卡進度或永久能力解鎖。

## Requirements

### Requirement: 單輪進度範圍
A new run SHALL reset stage, upgrades, five-heart health, bananas, stars, kills, shield, and carried-star state, then choose one random seed reused to generate all four stages.

#### Scenario: 關卡間保留與重置
- **GIVEN** 玩家完成一般關並選擇強化
- **WHEN** 下一關開始
- **THEN** stage 前進，保留本輪香蕉、星星、擊殺、愛心上限與能力，重新建立玩家與場景集合，抱星狀態清除，護盾能力則補充當關護盾

#### Scenario: 重新開始一輪
- **GIVEN** 玩家在結束、勝利或暫停畫面選擇重新開始
- **WHEN** startRun 執行
- **THEN** 新一輪回到叢林、五顆愛心且沒有舊能力或舊分數，並選擇新的隨機 seed

### Requirement: 永久資料範圍
Only best bananas, best stars, cumulative wins, and mute preference SHALL persist across page loads; stage, seed, upgrades, health, collectibles, and an unfinished run MUST NOT be treated as resumable saves.

#### Scenario: 重新整理頁面
- **GIVEN** 玩家曾在第三關取得能力與分數但尚未結束該輪
- **WHEN** 頁面重新載入
- **THEN** 遊戲回到標題且不提供中途續關，只顯示已保存的最佳紀錄與勝利次數並沿用靜音偏好

### Requirement: 最佳紀錄更新
The game SHALL update best bananas and stars when a run reaches over or win, increment wins only on win, and save mute changes when toggled.

#### Scenario: 失敗與勝利
- **GIVEN** 一輪收集分數低於或高於既有最佳值
- **WHEN** 玩家進入 over 或 win
- **THEN** 最佳值只取歷史與本輪較大者，失敗不增加 wins，勝利增加一次並立即保存

#### Scenario: 一般過關尚未結算
- **GIVEN** 玩家只完成一般關或仍在魔王關
- **WHEN** 尚未進入 over 或 win
- **THEN** 該輪即時分數不被宣稱為已結算最佳紀錄，靜音變更則仍立即保存

### Requirement: 儲存鍵與容錯
Persistence SHALL use localStorage key monkey_star_best_v1 with a versioned mirrored backup, merge parsed saved data over defaults, and catch read, parse, and write failures so storage problems do not block gameplay.

#### Scenario: 部分資料與壞資料
- **GIVEN** 儲存中只有部分欄位、無資料或無效 JSON
- **WHEN** Save.load 執行
- **THEN** 可用物件覆蓋預設同名欄位、缺少欄位沿用預設，主鍵解析失敗時嘗試備份，兩者皆不可用才沿用目前記憶體狀態

#### Scenario: 版本校驗與舊檔遷移
- **GIVEN** 目前版本存檔含 checksum，或舊版存檔沒有版本與 checksum
- **WHEN** 載入與保存紀錄
- **THEN** 目前版本主鍵校驗失敗可由有效備份恢復並修復主鍵，舊版欄位依白名單遷移，保存時寫入主鍵與備份並將 unlocked 夾在有效關卡範圍

#### Scenario: 儲存空間或權限失敗
- **GIVEN** localStorage getItem 或 setItem 拋出例外
- **WHEN** 載入、結算或切換靜音
- **THEN** 例外被捕捉，遊戲以記憶體資料繼續；此契約不宣稱會驗證未知欄位或修復型別錯誤
