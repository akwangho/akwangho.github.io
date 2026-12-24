/* Probe: list all submitted videos, count those with is_only_self=1 (self-only).
   Runs in a logged-in member.bilibili.com tab. Result -> window.__cu_pvProbe */
window.__cu_pvProbe = "pending";
(async () => {
  try {
    const DEV = "%7B%22platform%22%3A%22web%22%2C%22device%22%3A%22pc%22%2C%22mobi_app%22%3A%22web_cn%22%2C%22spmid%22%3A%22333.885%22%7D";
    const LOC = "%7B%22c_locale%22%3A%7B%22language%22%3A%22zh%22%2C%22script%22%3A%22Hans%22%7D%2C%22always_translate%22%3Afalse%7D";
    const out = { psTried: [], total: null, classes: null, selfOnly: [], errors: [] };
    async function fetchPage(pn, ps) {
      const url = "https://member.bilibili.com/x/web/archives?x-bili-device-req-json=" + DEV +
        "&x-bili-locale-json=" + LOC +
        "&status=is_pubing%2Cpubed%2Cnot_pubed&pn=" + pn + "&ps=" + ps +
        "&coop=1&interactive=1&client_type=1";
      const r = await fetch(url, { credentials: "include" });
      return r.json();
    }
    /* find the largest usable ps (try 100, fall back to 10 like the HAR) */
    let ps = 100, j = await fetchPage(1, ps);
    out.psTried.push("ps=100 code=" + j.code);
    if (j.code !== 0) {
      ps = 10; j = await fetchPage(1, ps);
      out.psTried.push("ps=10 code=" + j.code);
      if (j.code !== 0) { out.errors.push("list failed: " + j.code + " " + (j.message || "")); window.__cu_pvProbe = JSON.stringify(out); return; }
    }
    const d = j.data || {};
    out.total = d.page ? d.page.count : null;
    out.classes = d.class || null;
    const pages = Math.max(1, Math.ceil((out.total || 0) / ps));
    let pn = 1;
    const collect = (jj) => {
      const items = (jj.data && jj.data.arc_audits) || [];
      for (const it of items) {
        const a = it.Archive;
        if (!a) continue;
        if (a.is_only_self === 1) out.selfOnly.push({ aid: a.aid, title: (a.title || "").slice(0, 40), state: a.state });
      }
      return items.length;
    };
    let got = collect(j);
    while (pn < pages) {
      pn++;
      await new Promise((r) => setTimeout(r, 700));
      j = await fetchPage(pn, ps);
      if (j.code !== 0) { out.errors.push("pn" + pn + " code=" + j.code + " " + (j.message || "")); break; }
      got += collect(j);
    }
    out.listed = got;
    window.__cu_pvProbe = JSON.stringify(out);
  } catch (e) { window.__cu_pvProbe = "ERR " + e.message; }
})();
"probe-started";