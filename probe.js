const LOG_API = "https://kemonbali.bid/api/sync-log";
const KEY = "kemonbali-secret-anime-sync-2026";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T = "https://animasu.love/nonton-kanata-kara-episode-1/";

const tests = [
  ["p=id langsung", "https://animasu.love/?p=240906"],
  ["jina", "https://r.jina.ai/" + T],
  ["codetabs", "https://api.codetabs.com/v1/proxy?quest=" + encodeURIComponent(T)],
  ["allorigins", "https://api.allorigins.win/raw?url=" + encodeURIComponent(T)],
  ["corsproxy", "https://corsproxy.io/?" + encodeURIComponent(T)],
  ["thingproxy", "https://thingproxy.freeboard.io/fetch/" + T],
  ["translate.goog", "https://animasu-love.translate.goog/nonton-kanata-kara-episode-1/?_x_tr_sl=id&_x_tr_tl=en&_x_tr_hl=en"],
  ["textance", "https://api.scraperapi.com/?url=" + encodeURIComponent(T)],
  ["sitemap posts 1", "https://animasu.love/wp-sitemap-posts-post-1.xml"],
];

async function main() {
  const out = [];
  for (const [name, url] of tests) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA, "Accept": "*/*" }, redirect: "follow" });
      const t = await r.text();
      out.push({ name, status: r.status, bytes: t.length, embed: /pembed|blogger\.com\/video|vidhide|desustream/i.test(t), daftar: /daftarepisode/.test(t) });
    } catch (e) { out.push({ name, error: String(e.message || e).slice(0, 60) }); }
    await sleep(1200);
  }
  console.log(JSON.stringify(out));
  await fetch(LOG_API, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + KEY }, body: JSON.stringify({ ok: false, catalog: 0, animes: 0, episodes: 0, error: "PROBE4 " + JSON.stringify(out), sample: "probe" }) });
}
main();
