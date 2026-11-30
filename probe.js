const LOG_API = "https://kemonbali.bid/api/sync-log";
const KEY = "kemonbali-secret-anime-sync-2026";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const H = { "User-Agent": UA, "Accept": "text/html,*/*" };
function parse(t) {
  const pm = t.match(/<div class="player-embed"[^>]*>\s*<iframe[^>]+src="([^"]+)/);
  const sel = t.match(/<select class="mirror"[\s\S]*?<\/select>/);
  const servers = [];
  if (sel) {
    const re = /<option value="([^"]+)"[^>]*>([\s\S]*?)<\/option>/g;
    let m;
    while ((m = re.exec(sel[0])) !== null) {
      if (!m[1]) continue;
      let d = "";
      try { d = Buffer.from(m[1], "base64").toString("utf8"); } catch (e) { continue; }
      const s = d.match(/src="([^"]+)"/);
      if (s && !servers.some(x => x.url === s[1])) servers.push({ name: m[2].replace(/<[^>]+>/g, "").trim(), url: s[1] });
    }
  }
  return { main: pm ? pm[1] : (servers[0] ? servers[0].url : ""), servers };
}
const slugs = ["nonton-kanata-kara-episode-9", "nonton-one-piece-episode-1000", "nonton-sousou-no-frieren-episode-1"];
async function main() {
  const out = [];
  for (const s of slugs) {
    const u = "https://animasu-love.translate.goog/" + s + "/?_x_tr_sl=id&_x_tr_tl=en&_x_tr_hl=en";
    try {
      const r = await fetch(u, { headers: H });
      const t = await r.text();
      const p = parse(t);
      out.push({ s, status: r.status, b: t.length, main: p.main.slice(0, 55), n: p.servers.length });
    } catch (e) { out.push({ s, err: String(e.message).slice(0, 50) }); }
    await new Promise((r) => setTimeout(r, 800));
  }
  console.log(JSON.stringify(out));
  await fetch(LOG_API, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + KEY }, body: JSON.stringify({ ok: false, catalog: 0, animes: 0, episodes: 0, error: "TRPROBE " + JSON.stringify(out), sample: "probe" }) });
}
main();
