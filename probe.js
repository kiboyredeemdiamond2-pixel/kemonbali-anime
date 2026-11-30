const LOG_API = "https://kemonbali.bid/api/sync-log";
const KEY = "kemonbali-secret-anime-sync-2026";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const H = { "User-Agent": UA, "Accept": "application/json,text/html,*/*" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = [];

async function t(name, url) {
  try {
    const r = await fetch(url, { headers: H });
    const txt = await r.text();
    let info = "";
    try { const j = JSON.parse(txt); info = Array.isArray(j) ? "arr:" + j.length : "obj"; } catch (e) { info = "text:" + txt.length; }
    out.push({ name, status: r.status, info, total: r.headers.get("x-wp-total"), pages: r.headers.get("x-wp-totalpages") });
  } catch (e) { out.push({ name, error: String(e.message || e).slice(0, 60) }); }
  await sleep(800);
}

async function main() {
  await t("categories 100", "https://animasu.love/wp-json/wp/v2/categories?per_page=100&page=1&_fields=id,name,slug,count");
  await t("categories all", "https://animasu.love/wp-json/wp/v2/categories?per_page=100&page=30&_fields=id,slug,count");
  await t("posts by cat", "https://animasu.love/wp-json/wp/v2/posts?categories=8790&per_page=100&_fields=id,slug,link,title");
  await t("posts all p1", "https://animasu.love/wp-json/wp/v2/posts?per_page=100&page=1&_fields=id,slug,link,categories");
  await t("posts all p700", "https://animasu.love/wp-json/wp/v2/posts?per_page=100&page=700&_fields=id,slug,link,categories");
  await t("episode page", "https://animasu.love/episode/kanata-kara/");
  await t("archive ongoing p10", "https://animasu.love/anime-sedang-tayang-terbaru/?halaman=10");
  await t("archive done p400", "https://animasu.love/selesai-tayang/?halaman=400");
  console.log(JSON.stringify(out));
  await fetch(LOG_API, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + KEY }, body: JSON.stringify({ ok: false, catalog: 0, animes: 0, episodes: 0, error: "PROBE7 " + JSON.stringify(out), sample: "probe" }) });
}
main();
