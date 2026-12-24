/* Final verification: paginate ALL archives (ps=10, as the API caps) and
   count how many still have is_only_self=1. Result -> window.__cu_pvFinal */
window.__cu_pvFinal = "pending";
(async () => {
  try {
    const DEV = "%7B%22platform%22%3A%22web%22%2C%22device%22%3A%22pc%22%2C%22mobi_app%22%3A%22web_cn%22%2C%22spmid%22%3A%22333.885%22%7D";
    const LOC = "%7B%22c_locale%22%3A%7B%22language%22%3A%22zh%22%2C%22script%22%3A%22Hans%22%7D%2C%22always_translate%22%3Afalse%7D";
    const out = { total: null, listed: 0, selfOnly: [], errors: [] };
    async function fetchPage(pn) {
      const url = "https://member.bilibili.com/x/web/archives?x-bili-device-req-json=" + DEV +
        "&x-bili-locale-json=" + LOC +
        "&status=is_pubing%2Cpubed%2Cnot_pubed&pn=" + pn + "&ps=10&coop=1&interactive=1&client_type=1";
      const r = await fetch(url, { credentials: "include" });
      return r.json();
    }
    let j = await fetchPage(1);
    if (j.code !== 0) { out.errors.push("p1 " + j.code + " " + (j.message || "")); window.__cu_pvFinal = JSON.stringify(out); return; }
    out.total = (j.data && j.data.page && j.data.page.count) || 0;
    const pages = Math.max(1, Math.ceil(out.total / 10));
    const collect = (jj) => {
      for (const it of (jj.data && jj.data.arc_audits) || []) {
        const a = it.Archive;
        if (!a) continue;
        out.listed++;
        if (a.is_only_self === 1) out.selfOnly.push({ aid: a.aid, title: (a.title || "").slice(0, 40), state: a.state });
      }
    };
    collect(j);
    for (let pn = 2; pn <= pages; pn++) {
      await new Promise((r) => setTimeout(r, 600));
      j = await fetchPage(pn);
      if (j.code !== 0) { out.errors.push("p" + pn + " " + j.code + " " + (j.message || "")); break; }
      collect(j);
    }
    window.__cu_pvFinal = JSON.stringify(out);
  } catch (e) { window.__cu_pvFinal = "ERR " + e.message; }
})();
"final-started";