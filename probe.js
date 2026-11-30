const LOG_API = "https://kemonbali.bid/api/sync-log";
const KEY = "kemonbali-secret-anime-sync-2026";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const tests = [
  ["?p=240906", "https://animasu.love/?p=240906"],
  ["?p=240904", "https://animasu.love/?p=240904"],
  ["?p=242353", "https://animasu.love/?p=242353"],
  ["?p + header penuh", "https://animasu.love/?p=240906&preview=true"],
  ["index.php?p=", "https://animasu.love/index.php?p=240906"],
  ["?page_id", "https://animasu.love/?page_id=240906"],
  ["?p= via pencarian host", "https://animasu.love/?s=&p=240906"],
  ["REST single", "https://animasu.love/wp-json/wp/v2/posts/240906"],
  ["REST categories", "https://animasu.love/wp-json/wp/v2/categories?per_page=5"],
];

async function main() {
  const out = [];
  for (const [name, url] of tests) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA, "Accept": "text/html,application/json,*/*", "Accept-Language": "id-ID,id;q=0.9" }, redirect: "follow" });
      const t = await r.text();
      out.push({ name, status: r.status, bytes: t.length, embed: /pembed/.test(t), daftar: /daftarepisode/.test(t), title: (t.match(/<title>([^<]*)<\/title>/) || [])[1] || t.slice(0, 60) });
    } catch (e) { out.push({ name, error: String(e.message || e) }); }
    await sleep(2500);
  }
  console.log(JSON.stringify(out, null, 1));
  await fetch(LOG_API, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + KEY }, body: JSON.stringify({ ok: false, catalog: 0, animes: 0, episodes: 0, error: "PROBE2 " + JSON.stringify(out), sample: "probe" }) });
}
main();
