const LOG_API = "https://kemonbali.bid/api/sync-log";
const KEY = "kemonbali-secret-anime-sync-2026";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const H = { "User-Agent": UA, "Accept": "text/html,*/*", "Accept-Language": "id-ID,id;q=0.9" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = [];
const slugs = ["nonton-kanata-kara-episode-9","nonton-one-piece-episode-1000","nonton-high-school-dxd-born-ishibumi-ichiei-kanzen-kanshuu-mousou-bakuyou-kaijo-original-video-episode-6"];
async function main() {
  for (const s of slugs) {
    for (const host of ["animasu.work","v2.animasu.work"]) {
      const url = "https://" + host + "/" + s + "/";
      try {
        const r = await fetch(url, { headers: H });
        const t = await r.text();
        const pm = t.match(/<div class="player-embed"[^>]*>\s*<iframe[^>]+src="([^"]+)"/);
        const sel = t.match(/<select class="mirror"[\s\S]*?<\/select>/);
        let n = 0;
        if (sel) n = (sel[0].match(/<option value="/g) || []).length;
        out.push({ host, s, status: r.status, b: t.length, main: pm ? pm[1].slice(0, 60) : null, mirrors: n });
      } catch (e) { out.push({ host, s, err: String(e.message).slice(0, 40) }); }
      await sleep(1000);
    }
  }
  console.log(JSON.stringify(out));
  await fetch(LOG_API, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + KEY }, body: JSON.stringify({ ok: false, catalog: 0, animes: 0, episodes: 0, error: "PROBE9 " + JSON.stringify(out), sample: "probe" }) });
}
main();
