# Quality and Testing Specification

## Purpose
定義隔離單元測試、覆蓋率門檻、完整通關煙霧測試、真實 Chromium 驗證、素材檢查與 OpenSpec 結構驗證，讓維護者用一致指令重現驗收，並避免把空覆蓋率、略過瀏覽器或純檔案存在誤報為完整品質保證。

## Requirements

### Requirement: 隔離單元測試
Unit tests SHALL use node:test and isolated VM browser stubs to cover math, input, camera, physics, entities, level generation, state transitions, rendering adapters, audio fallbacks, and persistence.

#### Scenario: 執行單元測試
- **GIVEN** 已安裝開發依賴
- **WHEN** 執行 npm run test:unit
- **THEN** 各測試在獨立遊戲 context 執行，無共享 Input 重複宣告或跨測試狀態污染，失敗時以非零狀態結束

### Requirement: 覆蓋率門檻
The coverage command SHALL enforce at least 85% statements, 85% lines, 80% functions, and 70% branches across core, navigation, entities, level, game, and monkey source files.

#### Scenario: 產生覆蓋率
- **GIVEN** package.json 指定的六個遊戲核心檔與單元測試
- **WHEN** 執行 npm run test:coverage
- **THEN** c8 輸出文字與 HTML 報告，低於門檻時失敗；art、audio 與產生的 monkey_frames 不在此覆蓋率分母中，報告不得以 0% 空對應冒充通過

### Requirement: 煙霧與完整通關
The smoke suite SHALL exercise major mechanics, generated-level sampling, item reachability, graph reachability, all upgrades, chaotic input, and an automated spawn-to-win run with a nonzero exit on failed assertions.

#### Scenario: 執行整合煙霧測試
- **GIVEN** 遊戲邏輯與 stub DOM 測試機器人
- **WHEN** 執行 npm run test:smoke
- **THEN** 機器人依序通過叢林、洞窟、雲端並擊敗魔王，且香蕉數符合完成斷言；為隔離路線驗證會把愛心設為 99，不得將此結果描述為無輔助或零死亡證明

#### Scenario: 壓力與可達性抽樣
- **GIVEN** 固定抽樣種子、全部強化與混亂輸入
- **WHEN** 執行煙霧套件
- **THEN** 抽樣道具與終點通過既定近似模型，全強化及混亂輸入期間無未捕捉例外或非法狀態；抽樣結果不外推為所有種子的形式化證明

### Requirement: 真實瀏覽器驗證
Browser tests SHALL use Playwright Chromium against the actual file:// index.html, load real PNG assets, exercise keyboard, simulated gamepad and touch input, inspect camera behavior and frame pacing, and capture unobscured gameplay screenshots.

#### Scenario: 執行瀏覽器測試
- **GIVEN** 已安裝 Playwright Chromium
- **WHEN** 執行 npm run test:e2e
- **THEN** 30 幀圖片載入成功且無 console error 或 pageerror，外輪廓半透明近白像素為零，開始、移動、跳躍、真實跑跳的 walk/run/jump/fall/落地狀態序列、真實 Web Audio 六分軌／雙聲道 IR／StereoPanner／動態增益、真實火球命中與短暫擊敗演出、選卡換關、檢查點重生、模擬手把選卡、暫停、觸控、高台視野、向下查看、轉向穩定與 120 幀幀節奏均通過斷言；locomotion 以純狀態記錄驗證，音訊以真實節點與數值驗證，皆不依賴圖像辨識

#### Scenario: 魔王與證據邊界
- **GIVEN** 真實頁面中的魔王關
- **WHEN** 測試以 damageBoss 反覆造成有效傷害
- **THEN** 勝利狀態與 title、高台、win 截圖被驗證，動作截圖不得被關卡橫幅遮蔽且 win 必須等待圓形轉場完全展開；此端對端案例是狀態驗收，不假稱以玩家操作有機擊敗魔王，模擬手把也不假稱實體手把驗證

### Requirement: OpenSpec 離線命令與嚴格驗證
OpenSpec SHALL be installed as a lockfile-recorded local development dependency, and its local CLI SHALL support version reporting and strict spec validation without network access after installation.

#### Scenario: 安裝後離線執行
- **GIVEN** Node 版本符合所安裝 OpenSpec 的 engines 且 npm 依賴已安裝
- **WHEN** 執行 npm_config_offline=true npx --no-install openspec --version
- **THEN** 使用本地 CLI 輸出版本，不向 registry 取得替代版本

#### Scenario: 驗證主規格
- **GIVEN** openspec/config.yaml 與 openspec/specs 主規格
- **WHEN** 執行 npm run spec:validate
- **THEN** openspec validate --specs --strict --no-interactive 對每個 capability 驗證需求與情境結構，任何失敗以非零狀態結束

### Requirement: 分層與完整驗收
The project SHALL provide a fast default test command and a complete acceptance command, with browser or slower checks failing rather than being silently skipped.

#### Scenario: 預設與完整測試
- **GIVEN** 維護者要完成不同層級驗收
- **WHEN** 執行 npm test 或 npm run test:all
- **THEN** npm test 依序執行 unit 與 smoke；test:all 依序執行 coverage、smoke、e2e 與嚴格規格驗證，coverage 內再次執行單元測試，任一層失敗即停止並回報非零狀態
