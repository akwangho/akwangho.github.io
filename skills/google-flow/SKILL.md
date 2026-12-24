---
name: google-flow
description: Operate Google Flow (flow.google.com) through the google-flow-skill CLI plus Playwright - one-time headed Google login, then fully headless background image/video generation (Nano Banana models), API-based asset download, and credit checks. Use when the user asks to generate images or videos in Google Flow, check Flow credits/projects, or debug Flow automation (locale, selector, or login issues).
---

# Google Flow automation

Drives Google Flow with the third-party [`google-flow-skill`](https://github.com/DiegoLopez0208/google-flow-skill) runtime (v2.3.0, Python + Playwright). Key facts learned from a real run (2026-12, zh-TW account):

- The runtime uses a **dedicated Chrome profile** at `~/.google-flow-skill/session/flowbot-profile` — it never touches the user's main Chrome.
- **One manual login is required** (Google does not allow silently reusing a session). After login the storage state is persisted, and **everything afterwards runs headless** (`FLOW_HEADLESS=true`) without occupying the screen.
- Flow's UI language follows the **Google account language**, not `--lang` or the system locale. For a zh-TW account the upstream selectors (Spanish/English) fail — the patched files in `patches/` fix this.
- **Image generation costs 0 credits** (only video consumes them). The account chip shows e.g. "50 點 Google Flow 點數".
- Downloads happen over a **pure-HTTP API** (locale-independent); the browser menu download is only a fallback.
- Generated images come back as **JPEG even though the CLI names them `.png`** — rename or detect with `file`.

## 1. Install (once)

Homebrew Python is PEP 668-managed, so use a venv:

```bash
python3 -m venv ~/.venvs/google-flow
~/.venvs/google-flow/bin/pip install --upgrade pip -q
~/.venvs/google-flow/bin/pip install "git+https://github.com/DiegoLopez0208/google-flow-skill.git@v2.3.0"
export PATH=~/.venvs/google-flow/bin:$PATH
google-flow --version   # expect: google-flow-skill 2.3.0 (pulls playwright ~1.66)
```

Requires Google Chrome installed (`channel="chrome"`); no separate `playwright install` needed.

## 2. Apply the zh-TW patches (once, after every reinstall)

The upstream selectors assume Spanish/English UI. `patches/` contains a known-good
snapshot of the 7 patched files (upstream v2.3.0 + zh-TW support, 2026-12). Overwrite
them into the venv's site-packages:

```bash
SP=~/.venvs/google-flow/lib/python3.14/site-packages   # adjust Python version if needed
SK="$(cd "$(dirname "$0")" && pwd)"                    # or the absolute path of this skill folder
cp "$SK/patches/flow.py" "$SP/flow.py"
cp "$SK/patches/flow_provider/"*.py "$SP/flow_provider/"
for f in "$SP/flow.py" "$SP"/flow_provider/*.py; do python3 -m py_compile "$f" || echo "FAIL $f"; done
```

See `patches/README.md` for what each patch changes, and `reference.md` for the
full zh-TW selector map.

## 3. One-time login (headed, user signs in)

```bash
export PATH=~/.venvs/google-flow/bin:$PATH
google-flow login
```

- Opens a **visible** Chrome window (skill's own profile — safe alongside the user's Chrome).
- The user completes Google sign-in (incl. 2FA) **manually**; the script polls up to
  ~10 minutes for the new-project button, then saves the session and closes.
- Upstream only matched Spanish "Proyecto nuevo"; the patched `flow.py` also accepts
  English/zh-TW labels. Note: `session_exists()` only checks the profile dir is
  non-empty, so the session is saved even if detection times out.
- Verify with `google-flow status`.

## 4. Generate (headless, background)

```bash
export PATH=~/.venvs/google-flow/bin:$PATH
FLOW_HEADLESS=true google-flow image \
  --prompt "A cute corgi wearing a tiny space suit, floating in space with a colorful nebula behind, digital art, vibrant colors" \
  --model "Nano Banana 3" --ratio 16:9 --count 1 \
  --name my_image --out /path/to/output-dir
```

- `--model` is substring-matched; known menu entries (zh-TW UI): `🍌 Nano Banana 3`,
  `🍌 Nano Banana 2.1`, `🍌 Nano Banana 2 Lite`.
- `--ratio` accepts `16:9`, `9:16`, etc.; if the project is already on the target ratio
  the step is skipped. `--count` 1–4 (radio labels are `"x 1"`…`"x 4"`, **with a space**).
- Flow: create/open project → read credits (best-effort) → select image mode →
  configure → type + submit prompt → wait for new tiles (DOM diff) → download via API.
- Check balance first with `FLOW_HEADLESS=true google-flow credits` (non-fatal on failure).
- After a run, verify the real format: `file out/my_image.png` — it is JPEG; rename to `.jpg`.

## 5. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| Credits read fails, but generation works | Account-menu selector mismatch → run `scripts/flow-diag.py --dump` and update `RE_CREDITS`/chip selector in `credits.py` |
| "New project" button not found | New UI moved it: click the **Projects/專案 tab** first, then **新增專案 / Add New Project** (already patched in `project.py`) |
| Login detection fails but user did sign in | Session is still saved (profile dir non-empty); just re-run `google-flow status` |
| Selector fails after a Google UI update | `scripts/flow-diag.py --dump` dumps aria-labels of all interactive elements; `scripts/flow-explore3.py` / `flow-explore4.py` explore the project page and the ratio/model dropdowns. Remap the `SEL_*` constants accordingly |
| Generation blocked with HTTP 422 | Prompt tripped content-safety screening — rephrase the prompt; retrying the same text keeps failing |
| Onboarding overlay blocks clicks | Skip/跳過 button is handled in `project.py` (`SEL_WALKTHROUGH_SKIP`); press Escape if a settings panel lingers |

Run the diagnostic scripts with the venv interpreter:

```bash
~/.venvs/google-flow/bin/python3 scripts/flow-diag.py --dump
```

## More

- Full zh-TW selector table, UI structure notes, and code-path map: [reference.md](reference.md)
- Patched runtime snapshot + per-file change notes: [patches/README.md](patches/README.md)