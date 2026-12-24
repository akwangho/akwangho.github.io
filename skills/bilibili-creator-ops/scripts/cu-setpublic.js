/* DSH task — Bilibili set-all-submissions-public (公開可見).
   Runs in a logged-in member.bilibili.com tab.
   Phase 1: enumerate all archives via /x/web/archives (ps=10, as captured
            in member.bilibili.com.har), collect aid where is_only_self=1.
   Phase 2: POST /x/vu/web/edit/visibility (aid, is_only_self=0, csrf)
            one at a time, 2.5-4.5s apart, back off on risk control.
   Phase 3: re-enumerate and verify no self-only remain.
   Progress via document.title with [PV] prefix. */
(async () => {
  const S = (s) => { try { document.title = '[PV] ' + s; } catch (e) {} };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const rand = (a, b) => a + Math.random() * (b - a);
  const getCookie = (n) => {
    const m = document.cookie.match(new RegExp('(?:^|;\\s*)' + n + '=([^;]*)'));
    return m ? decodeURIComponent(m[1]) : '';
  };

  if (!/(^|\.)bilibili\.(com|cn)$/.test(location.hostname)) {
    S('ERROR: run this on a *.bilibili.com tab (hostname=' + location.hostname + ')');
    return;
  }

  /* ---- session ---- */
  let nav;
  try {
    const r = await fetch('https://api.bilibili.com/x/web-interface/nav', { credentials: 'include' });
    nav = await r.json();
  } catch (e) { S('ERROR nav fetch: ' + e.message); return; }
  if (!nav || nav.code !== 0) { S('ERROR nav ' + (nav && nav.code) + ' ' + (nav && nav.message)); return; }
  if (!nav.data || !nav.data.isLogin) { S('ERROR not logged in'); return; }
  const csrf = getCookie('bili_jct');
  if (!csrf) { S('ERROR: no bili_jct cookie'); return; }

  const DEV = '%7B%22platform%22%3A%22web%22%2C%22device%22%3A%22pc%22%2C%22mobi_app%22%3A%22web_cn%22%2C%22spmid%22%3A%22333.885%22%7D';
  const LOC = '%7B%22c_locale%22%3A%7B%22language%22%3A%22zh%22%2C%22script%22%3A%22Hans%22%7D%2C%22always_translate%22%3Afalse%7D';

  async function fetchPage(pn) {
    const url = 'https://member.bilibili.com/x/web/archives?x-bili-device-req-json=' + DEV +
      '&x-bili-locale-json=' + LOC +
      '&status=is_pubing%2Cpubed%2Cnot_pubed&pn=' + pn + '&ps=10&coop=1&interactive=1&client_type=1';
    const r = await fetch(url, { credentials: 'include' });
    return r.json();
  }

  async function listAll() {
    let j = await fetchPage(1);
    if (!j || j.code !== 0) return { error: j || { code: -1, message: 'empty' } };
    const total = (j.data && j.data.page && j.data.page.count) || 0;
    const pages = Math.max(1, Math.ceil(total / 10));
    const items = [];
    const collect = (jj) => {
      for (const it of (jj.data && jj.data.arc_audits) || []) {
        const a = it.Archive;
        if (a) items.push({ aid: a.aid, title: a.title || '', only: a.is_only_self === 1, state: a.state });
      }
    };
    collect(j);
    for (let pn = 2; pn <= pages; pn++) {
      await sleep(rand(500, 900));
      j = await fetchPage(pn);
      if (!j || j.code !== 0) return { error: j || { code: -1, message: 'empty' }, total };
      collect(j);
    }
    return { total, items };
  }

  async function setPublic(aid) {
    const url = 'https://member.bilibili.com/x/vu/web/edit/visibility?csrf=' + encodeURIComponent(csrf) +
      '&x-bili-device-req-json=' + DEV + '&x-bili-locale-json=' + LOC;
    const body = new URLSearchParams({ aid: String(aid), is_only_self: '0', csrf: csrf }).toString();
    const r = await fetch(url, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
      body: body,
    });
    return r.json();
  }

  /* ---- phase 1: enumerate ---- */
  S('phase1 listing...');
  let all = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    all = await listAll();
    if (!all.error) break;
    if (all.error.code === -412 || all.error.code === -509) {
      S('list risk-control ' + all.error.code + ', wait 45s');
      await sleep(45000); continue;
    }
    S('ERROR list ' + all.error.code + ' ' + (all.error.message || ''));
    return;
  }
  if (!all || all.error) { S('ERROR list failed after retries'); return; }
  const targets = all.items.filter((x) => x.only);
  S('phase1: ' + all.items.length + '/' + all.total + ' listed, ' + targets.length + ' self-only');
  if (targets.length === 0) { S('DONE nothing to do: 0 self-only, ' + all.items.length + ' listed'); return; }

  /* ---- phase 2: toggle one by one ---- */
  let done = 0, skipped = 0, rcPauses = 0;
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    let res = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try { res = await setPublic(t.aid); }
      catch (e) { res = { code: -1, message: e.message }; }
      if (res && res.code === 0) break;
      if (res && (res.code === -412 || res.code === -352 || res.code === -509)) {
        rcPauses++;
        S('risk-control ' + res.code + ', wait 60s (' + done + '/' + targets.length + ')');
        await sleep(60000); continue;
      }
      break;
    }
    if (res && res.code === 0) {
      done++;
      S(done + '/' + targets.length + ' public: ' + (t.title || String(t.aid)).slice(0, 30));
    } else {
      skipped++;
      S('skip ' + t.aid + ' code=' + (res && res.code) + ' ' + ((res && res.message) || ''));
    }
    await sleep(rand(2500, 4500));
  }

  /* ---- phase 3: verify ---- */
  S('phase3 verifying...');
  await sleep(3000);
  let v = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    v = await listAll();
    if (!v.error) break;
    if (v.error.code === -412 || v.error.code === -509) { await sleep(45000); continue; }
    S('DONE ' + done + ' set, ' + skipped + ' skipped, ' + rcPauses + ' rc pauses (verify list failed ' + v.error.code + ')');
    return;
  }
  const remain = v && v.items ? v.items.filter((x) => x.only).length : -1;
  S('DONE ' + done + ' set public, ' + skipped + ' skipped, ' + rcPauses + ' rc pauses, remaining self-only=' + remain);
})();
"setpublic-started";