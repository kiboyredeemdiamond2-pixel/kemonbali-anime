const LOG_API = "https://kemonbali.bid/api/sync-log";
const KEY = "kemonbali-secret-anime-sync-2026";
const U = "https://animasu.love/nonton-kanata-kara-episode-9/";
const UAS = [
  ["googlebot", "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"],
  ["bingbot", "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)"],
  ["facebook", "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)"],
  ["curl", "curl/8.4.0"],
  ["empty", ""],
];
async function main() {
  const out = [];
  for (const [n, ua] of UAS) {
    try {
      const h = { "Accept": "text/html,*/*" };
      if (ua) h["User-Agent"] = ua;
      const r = await fetch(U, { headers: h });
      const t = await r.text();
      out.push({ n, s: r.status, b: t.length, player: /blogger\.com\/video|vidhide|class="mirror"/.test(t) });
    } catch (e) { out.push({ n, err: String(e.message).slice(0, 40) }); }
    await new Promise((r) => setTimeout(r, 600));
  }
  console.log(JSON.stringify(out));
  await fetch(LOG_API, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + KEY }, body: JSON.stringify({ ok: false, catalog: 0, animes: 0, episodes: 0, error: "UAPROBE " + JSON.stringify(out), sample: "probe" }) });
}
main();
