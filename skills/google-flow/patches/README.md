# Patched runtime snapshot (google-flow-skill v2.3.0 + zh-TW support)

These 7 files are the upstream `google-flow-skill` **v2.3.0** modules with
zh-TW (Traditional Chinese) selector patches added 2026-12. They are a
known-good snapshot: after a fresh install, overwrite them into the venv and
the CLI works against a zh-TW Google account.

## Apply

```bash
SP=~/.venvs/google-flow/lib/python3.14/site-packages   # adjust if your venv uses another Python version
SK=/absolute/path/to/skills/google-flow
cp "$SK/patches/flow.py" "$SP/flow.py"
cp "$SK/patches/flow_provider/"*.py "$SP/flow_provider/"
for f in "$SP/flow.py" "$SP"/flow_provider/*.py; do
  ~/.venvs/google-flow/bin/python3 -m py_compile "$f" || echo "FAIL $f"
done
```

Re-apply after **any** reinstall/upgrade of the package (pip will overwrite
these files). If upstream ships a newer version, diff first — the patches are
additive selector patterns, not rewrites.

## What each patch changes (all additive: new locale patterns alongside the
## existing Spanish/English ones, never replacing them)

| File | Change |
|---|---|
| `flow.py` | login detection: waits 200×3 s (~10 min) and accepts `Proyecto nuevo` (es), `New project` (en), or the appearance of `flow-base-prompt-box` (any locale) as "logged in" |
| `flow_provider/configure.py` | settings button `aria-label*="設定"` (scoped inside `flow-base-prompt-box`); model button `aria-label*="選取模型系列"`; ratio dropdown via `aria-label*="顯示比例"` (new UI puts the current value in the aria-label); count radios `x 1`…`x 4` **with space** (`SEL_COUNT`) |
| `flow_provider/prompt.py` | submit button `aria-label*="開始生成"` (+ es/en patterns) |
| `flow_provider/project.py` | new-project button `新增專案`; new UI path: open the **專案/Projects tab** (`button[role="tab"]`) first; onboarding skip `Skip`/`跳過` |
| `flow_provider/download.py` | tile overflow menu `更多選項`; direct tile download button `aria-label*="下載"` (+ es `Descargar`, en `Download`) |
| `flow_provider/credits.py` | account chip `div[role="button"][aria-label*="帳戶詳細資料"]`; credit regex accepts `點`/`積分` (e.g. "50 點 Google Flow 點數") |
| `flow_provider/wait.py` | retry button `aria-label*="重試"` (+ es `eintentar`, en `Retry`) |

## Notes

- No machine-specific paths or secrets in these files — safe to publish.
- Full selector rationale and observed UI strings: see `../reference.md`.
- To adapt for another locale (e.g. zh-CN, ja), run `../scripts/flow-diag.py
  --dump`, read the actual aria-labels, and add patterns the same additive way.