---
name: bilibili-creator-ops
description: Automate Bilibili creator-center (member.bilibili.com / 创作中心) operations by injecting JavaScript into the user's already-logged-in Chrome tab via AppleScript - enumerate submissions, batch-toggle video visibility (公开可见/仅自己可见), verify results, with risk-control backoff. Use when the user asks to bulk-manage their Bilibili uploads (visibility, listing state), probe archive counts, or run any repeated member.bilibili.com API action safely.
---

# Bilibili creator-center ops

Batch-operate the user's Bilibili submissions (投稿) through their **own logged-in
Chrome tab** — no passwords, no scraping cookies out of the browser. Proven on a
real run (2026-12): 135 submissions enumerated, 130 flipped from 仅自己可见 to
公开可见, 0 errors, 0 risk-control pauses.

## Core pattern (reusable for any member.bilibili.com action)

1. **Prerequisite**: the user has a logged-in `member.bilibili.com` (or
   `upload-manager.bilibili.com`) tab open in Chrome, and Chrome allows
   JavaScript from Apple Events (View → Developer → Allow JavaScript from Apple
   Events).
2. **Write a self-contained async IIFE** that:
   - verifies hostname is `*.bilibili.com` / `*.bilibili.cn`;
   - checks login via `GET https://api.bilibili.com/x/web-interface/nav`
     (`credentials: 'include'`, expect `code === 0 && data.isLogin`);
   - reads csrf from the `bili_jct` cookie;
   - does the work with `fetch(..., { credentials: 'include' })`;
   - reports progress by setting `document.title = '[PREFIX] ...'` (the only
     channel readable from outside without CDP);
   - ends with `DONE` / `ERROR` in the title.
3. **Inject it** with an AppleScript that finds the right tab and runs
   `execute t javascript jsCode` (see `scripts/run-setpublic.applescript`).
4. **Watch progress** by polling the tab title (`scripts/watch-setpublic.sh`) or
   by polling a `window.__var` result with `scripts/run-poll.applescript
   <jsfile> <varName> <maxSeconds>`.
5. **Verify independently** with a separate read-only script
   (`scripts/cu-pv-final.js`) — never trust the batch job's own self-report alone.

## Risk control (mandatory)

- Space mutations **2.5–4.5 s apart** (randomized); reads 0.5–0.9 s apart.
- On codes **-412 / -352 / -509** (risk control / frequency limit): stop, wait
  45–60 s, retry (max 3–4 attempts per item), then continue.
- Never run mutations in parallel; one at a time, in sequence.

## Workflow: set all submissions public (公開可見)

```bash
# 0. user opens/ logs into member.bilibili.com in Chrome
# 1. probe current state (read-only):
osascript scripts/run-poll.applescript "$PWD/scripts/cu-pv-probe.js" __cu_pvProbe 90
# 2. launch the batch job:
osascript scripts/run-setpublic.applescript
# 3. watch until "[PV] DONE ...":
bash scripts/watch-setpublic.sh
# 4. independent verification:
osascript scripts/run-poll.applescript "$PWD/scripts/cu-pv-final.js" __cu_pvFinal 120
```

Expected final title: `[PV] DONE <n> set public, 0 skipped, 0 rc pauses,
remaining self-only=0`.

`cu-pv-probe.js` / `cu-pv-final.js` write results to
`window.__cu_pvProbe` / `window.__cu_pvFinal` (JSON string); `run-poll.applescript`
returns the value once it is no longer `"pending"`.

## Key API facts

- List: `GET member.bilibili.com/x/web/archives?...&pn=<page>&ps=10` — **the API
  caps page size at 10** even when you ask for `ps=100`; paginate by
  `data.page.count`. Items live in `data.arc_audits[].Archive`.
- Each archive has `is_only_self` (1 = 仅自己可见, 0 = public) and `state`
  (self-only videos often show `state=-50`, a restricted/audit state — they
  still toggle cleanly).
- Toggle: `POST member.bilibili.com/x/vu/web/edit/visibility?csrf=<bili_jct>`
  with form body `aid=<aid>&is_only_self=0&csrf=<bili_jct>`.
- Both endpoints accept `x-bili-device-req-json` / `x-bili-locale-json` params
  (constants already embedded in the scripts, copied from a real HAR).
- Discover new endpoints the same way: have the user record a HAR
  (Chrome DevTools → Network → Save all as HAR) while doing the action once in
  the UI, then grep the HAR for the request.

## Scripts

| File | Role |
|---|---|
| `scripts/cu-setpublic.js` | batch job: enumerate → toggle one-by-one → self-verify; progress via `[PV]` tab title |
| `scripts/cu-pv-probe.js` | read-only probe: counts + lists self-only videos (`window.__cu_pvProbe`) |
| `scripts/cu-pv-final.js` | independent final verification (`window.__cu_pvFinal`) |
| `scripts/run-setpublic.applescript` | injector: finds upload-manager/member tab, runs the JS (resolves JS relative to itself) |
| `scripts/run-poll.applescript` | generic: injects a JS file, polls `window.<var>` until non-`pending` |
| `scripts/watch-setpublic.sh` | polls the `[PV]` tab title every 30 s until DONE/ERROR |

More API detail, error codes, and HAR-discovery notes: [reference.md](reference.md)