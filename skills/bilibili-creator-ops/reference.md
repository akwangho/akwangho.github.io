# Bilibili creator-center API reference

Details behind `scripts/`, mapped 2026-12 from a user-provided HAR
(`member.bilibili.com.har`) plus live probes.

## Endpoints

### Login check

```
GET https://api.bilibili.com/x/web-interface/nav   (credentials: include)
→ { code: 0, data: { isLogin: true, mid: ..., name: ... } }
```

csrf token = value of the `bili_jct` cookie (readable via `document.cookie`
inside a `*.bilibili.com` page; httpOnly is not set on it).

### Submission list

```
GET https://member.bilibili.com/x/web/archives
    ?x-bili-device-req-json=%7B%22platform%22%3A%22web%22%2C%22device%22%3A%22pc%22%2C%22mobi_app%22%3A%22web_cn%22%2C%22spmid%22%3A%22333.885%22%7D
    &x-bili-locale-json=%7B%22c_locale%22%3A%7B%22language%22%3A%22zh%22%2C%22script%22%3A%22Hans%22%7D%2C%22always_translate%22%3Afalse%7D
    &status=is_pubing%2Cpubed%2Cnot_pubed
    &pn=<page>&ps=10&coop=1&interactive=1&client_type=1
```

- **Page size is capped at 10.** `ps=100` is accepted (code 0) but only 10
  items are returned per page — paginate `pn=1..ceil(count/10)`.
- Total: `data.page.count`; per-class counts in the same `page` object
  (e.g. `pubed: 135, not_pubed: 0, is_pubing: 0`).
- Items: `data.arc_audits[]`, each with `.Archive = { aid, title,
  is_only_self, state, ... }`.
- `is_only_self`: 1 = 仅自己可见, 0 = 公开可见.
- `state`: self-only videos in the observed account showed `state=-50`
  (restricted/audit state). Correlation held for all 15 sampled; toggling them
  to public worked without issue.

### Visibility toggle

```
POST https://member.bilibili.com/x/vu/web/edit/visibility
     ?csrf=<bili_jct>&x-bili-device-req-json=...&x-bili-locale-json=...
Content-Type: application/x-www-form-urlencoded; charset=UTF-8

aid=<aid>&is_only_self=0&csrf=<bili_jct>
→ { code: 0, ... }
```

`is_only_self=0` → public; `=1` → self-only. Same endpoint, flip the flag.

## Error codes / risk control

| Code | Meaning | Handling used |
|---|---|---|
| 0 | success | — |
| -412 | risk control (request rejected) | wait 45–60 s, retry (≤3–4×), then skip/abort |
| -352 | frequency/风控 (POST variant) | same backoff |
| -509 | rate limited | same backoff |

Observed-safe cadence for 130 mutations: 2.5–4.5 s randomized between writes,
0.5–0.9 s between list pages → 0 pauses, 0 errors.

## Discovery method (for new operations)

1. Ask the user to perform the action once in the Bilibili UI with DevTools
   Network recording (or export a HAR: right-click → Save all as HAR).
2. `grep` the HAR for the endpoint (`member.bilibili.com/x/...`), note method,
   query params, form body, and required headers.
3. Rebuild it as an injected async IIFE with `credentials:'include'` — the
   browser supplies all cookies; no token extraction needed.
4. Probe read-only first (list/count), then batch-mutate with backoff, then
   verify with an independent pass.

This is how the earlier fan-removal (`cu-removefans.js`) and unfollow
(`cu-unfollow.js`) jobs in `~/bilibili-cu/` were built; the set-public job
reused the same injection + `[PV]` title-progress pattern.

## Injection mechanics

- AppleScript: iterate Chrome windows/tabs, match `URL of t contains
  "upload-manager"` (Creation Center) or `"member.bilibili.com"`, then
  `execute t javascript jsCode`.
- Requires: Chrome → View → Developer → **Allow JavaScript from Apple Events**.
- Long-running jobs must not block on the AppleScript call — the injected IIFE
  returns immediately; progress is read back via `document.title` prefix
  (`[PV] ...`) or a `window.__<name>` variable polled by
  `run-poll.applescript <jsfile> <varName> <maxSeconds>`.
- The batch script guards with a hostname check and a login check before any
  mutation; on any fatal condition it sets the title to `[PV] ERROR ...` so the
  watcher stops.