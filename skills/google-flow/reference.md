# Google Flow reference (zh-TW UI, mapped 2026-12)

Detailed findings from a real automation run against flow.google.com with a zh-TW
Google account. Upstream `google-flow-skill` v2.3.0 ships Spanish/English
selectors; everything below marked **patched** lives in `patches/`.

## Locale behavior

- Flow's UI language = **Google account language**. `--lang=en-US` passed to
  Chromium does **not** change it (verified 2026-12).
- Stable, untranslated anchors: custom element `flow-base-prompt-box`,
  `flow-tile-container`, mode radio icon names `image` / `videocam`,
  ratio icon ids like `crop_16_9`, model names (`Nano Banana 3`).
- Everything expressed as visible text or aria-label is locale-dependent.

## zh-TW selector map

| Function | zh-TW (observed) | Selector used (patched) |
|---|---|---|
| Prompt box | — | `flow-base-prompt-box` (custom element, stable) |
| Prompt editor | — | `flow-base-prompt-box div[contenteditable="true"]` |
| Submit button | 開始生成 | `button[aria-label*="開始生成"]` (+ es "niciar generaci", en "Start generation") |
| Settings button | 設定觸發條件 | `flow-base-prompt-box button[aria-label*="設定"]` — scoped to the prompt box because the header has its own 設定 button |
| Model button | 選取模型系列 | `button[aria-label*="選取模型系列"]` (+ es "familia de modelos") |
| Ratio dropdown | 顯示比例：16:9 | `button[aria-label*="顯示比例"]` — aria-label carries the current value; `has-text` cannot match it, must use aria-label |
| Count radios | x 1 … x 4 (**with space**) | `SEL_COUNT = {i: (f"x {i}", f"x{i}")}` — legacy was "x1" |
| Projects tab | 專案 | `button[role="tab"]:has-text("專案")` (+ en "Projects", es "Proyectos") |
| New project | 新增專案 | `button:has-text("新增專案")` (+ es/en variants) — **not on the homepage anymore**; must open the Projects tab first |
| Onboarding skip | 跳過 / Skip | `button:has-text("Skip"), button:has-text("跳過")` |
| Account chip | 帳戶詳細資料 | `div[role="button"][aria-label*="帳戶詳細資料"]` |
| Credits text | 50 點 Google Flow 點數 | `RE_CREDITS = r"(\d+)\s*(?:點\|cr[eé]ditos?\|credits?\|積分)"` |
| Tile overflow menu | 更多選項 | `flow-tile-container button[aria-label*="更多選項"]` |
| Tile direct download | 下載 | `button[aria-label*="下載"]` (+ es "Descargar", en "Download") |
| Retry button | 重試 | `button[aria-label*="重試"]` (+ es "eintentar", en "Retry") |
| Login-done probe | (any) | `button:has-text("Proyecto nuevo"/"New project")` or presence of `flow-base-prompt-box`, polled 200×3s (~10 min) |

## Model menu (observed 2026-12)

Menu items under 選取模型系列:

- `🍌 Nano Banana 3`
- `🍌 Nano Banana 2.1`
- `🍌 Nano Banana 2 Lite`

The runtime matches `--model` by substring, so `--model "Nano Banana 3"` works
despite the 🍌 prefix. Note: Nano Banana **Pro** has a separate daily usage cap
that Flow reports within ~5 s; `wait.py` detects the allowance message and raises
immediately instead of waiting out the timeout.

## Cost model

- **Image mode costs 0 points** — the settings panel shows a "0 點" cost label.
- Only video generation consumes Flow points.
- Points reset daily (observed "每日 11:43 重置" in the account menu).

## Code-path map (upstream v2.3.0)

Generation flow inside the runtime (`flow.py` + `flow_provider/`):

1. `_open_project()` → `project.create_project()` (needs Projects-tab path, patched)
   + `credits.read_credits()` (best-effort; failure does not abort).
2. `_gen_image()` → `prompt`/`configure`: select image mode (icon `image`) →
   set ratio/count/model → `prompt.submit_prompt()` (types with 5 ms delay; 30 ms
   made an 800-char prompt take 24 s just to type).
3. `wait.wait_for_new_assets()` — DOM diff of `flow-tile-container` tiles;
   locale-independent. ✅
4. Download — `api.py` is **pure HTTP** (no browser, locale-independent). ✅
   Browser-menu download (`download.py`) is only a fallback.
5. Output files are named `<name>.png` by the CLI but Flow serves **JPEG**;
   check with `file` and rename.

## Maintenance workflow when Google changes the UI

1. `~/.venvs/google-flow/bin/python3 scripts/flow-diag.py --dump` — headless load
   check + dump of aria-labels/roles of all interactive elements on the homepage.
2. `scripts/flow-explore3.py` — enters an existing project (avoids creating empty
   test projects), opens the settings panel, dumps prompt-bar buttons.
3. `scripts/flow-explore4.py` — opens the ratio and model dropdowns inside the
   settings panel and dumps their option items; also dumps account-menu credit text.
4. Remap the `SEL_*` constants / regexes in `flow_provider/*.py` (add the new
   locale's pattern alongside the old ones — never replace), then
   `python3 -m py_compile` each touched file.
5. Update `patches/` in this skill so the next reinstall reproduces the fix.

All explore/diag scripts launch the saved profile headless
(`launch_persistent_context`, `channel="chrome"`, same args as the runtime) and
are read-only — they never submit a generation.