const LOG_API = "https://kemonbali.bid/api/sync-log";
const KEY = "kemonbali-secret-anime-sync-2026";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const H = { "User-Agent": UA, "Accept": "text/html,*/*", "Accept-Language": "id-ID,id;q=0.9" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = [];
const ID = 242351;
const tests = [
  ["feed ?p", "https://animasu.love/feed/?p=" + ID],
  ["comments feed", "https://animasu.love/comments/feed/?p=" + ID],
  ["?p&embed", "https://animasu.love/?p=" + ID + "&embed=1"],
  ["?p trailing slash", "https://animasu.love/?p=" + ID + "/"],
  ["encoded ?", "https://animasu.love/%3Fp=" + ID],
  ["?p with amp", "https://animasu.love/?p=" + ID + "&amp;x=1"],
  ["?p double slash", "https://animasu.love//?p=" + ID],
  ["index.php?p", "https://animasu.love/index.php?p=" + ID],
  ["?p&preview", "https://animasu.love/?p=" + ID + "&preview=1"],
  ["pencarian embed", "https://animasu.love/pencarian/?p=" + ID],
  ["?page_id", "https://animasu.love/?page_id=" + ID],
  ["wp-json content", "https://animasu.love/wp-json/wp/v2/posts/" + ID + "?_fields=content"],
  ["wp-json context edit", "https://animasu.love/wp-json/wp/v2/posts/" + ID + "?context=edit"],
  ["?p&_json", "https://animasu.love/?p=" + ID + "&_json=1"],
  ["wp-json posts cat content", "https://animasu.love/wp-json/wp/v2/posts?categories=8790&per_page=1&_fields=content,meta"],
];
async function main() {
  for (const [name, url] of tests) {
    try {
      const r = await fetch(url, { headers: H, redirect: "follow" });
      const t = await r.text();
      out.push({ name, s: r.status, b: t.length, iframe: /blogger\.com\/video|yourupload|mega\.nz|abyssplayer|pembed/.test(t), mirror: /class="mirror"/.test(t) });
    } catch (e) { out.push({ name, err: String(e.message || e).slice(0, 50) }); }
    await sleep(1200);
  }
  console.log(JSON.stringify(out));
  await fetch(LOG_API, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + KEY }, body: JSON.stringify({ ok: false, catalog: 0, animes: 0, episodes: 0, error: "PROBE8 " + JSON.stringify(out), sample: "probe" }) });
}
main();
