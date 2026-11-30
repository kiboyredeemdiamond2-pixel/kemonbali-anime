const LOG_API = "https://kemonbali.bid/api/sync-log";
const KEY = "kemonbali-secret-anime-sync-2026";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const tests = [
  ["wp-json index", "https://animasu.love/wp-json/"],
  ["sitemap index", "https://animasu.love/wp-sitemap.xml"],
  ["sitemap posts", "https://animasu.love/wp-sitemap-posts-post-1.xml"],
  ["sitemap index2", "https://animasu.love/sitemap_index.xml"],
  ["kategori", "https://animasu.love/wp-json/wp/v2/categories?per_page=5&_fields=id,name,slug,count"],
  ["v2.animasu.work", "https://v2.animasu.work/"],
  ["v2 detail", "https://v2.animasu.work/anime/kanata-kara/"],
  ["animasu.me", "https://animasu.me/"],
  ["animasu.cc", "https://animasu.cc/"],
  ["animasu.net", "https://animasu.net/"],
  ["detail ?x=1", "https://animasu.love/anime/kanata-kara/?x=1"],
  ["detail http", "http://animasu.love/anime/kanata-kara/"],
  ["nonton ?x=1", "https://animasu.love/nonton-kanata-kara-episode-1/?x=1"],
];

async function main() {
  const out = [];
  for (const [name, url] of tests) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA, "Accept": "*/*", "Accept-Language": "id-ID,id;q=0.9" }, redirect: "follow" });
      const t = await r.text();
      out.push({ name, status: r.status, bytes: t.length, embed: /pembed/.test(t), daftar: /daftarepisode/.test(t), url: t.slice(0, 80).replace(/\s+/g, " ") });
    } catch (e) { out.push({ name, error: String(e.message || e).slice(0, 80) }); }
    await sleep(1500);
  }
  console.log(JSON.stringify(out, null, 1));
  await fetch(LOG_API, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + KEY }, body: JSON.stringify({ ok: false, catalog: 0, animes: 0, episodes: 0, error: "PROBE3 " + JSON.stringify(out), sample: "probe" }) });
}
main();
