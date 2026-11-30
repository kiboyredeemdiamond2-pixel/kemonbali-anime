const LOG_API = "https://kemonbali.bid/api/sync-log";
const KEY = "kemonbali-secret-anime-sync-2026";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = [];

async function test(name, url, headers) {
  try {
    const r = await fetch(url, { headers: Object.assign({ "User-Agent": UA, "Accept": "*/*" }, headers || {}), redirect: "follow" });
    const t = await r.text();
    out.push({ name, status: r.status, bytes: t.length, embed: /pembed|vidhide|blogger\.com\/video/i.test(t), daftar: /daftarepisode/.test(t), sc: (r.headers.get("set-cookie") || "").slice(0, 60) });
  } catch (e) { out.push({ name, error: String(e.message || e).slice(0, 60) }); }
  await sleep(1200);
}

async function main() {
  // 1. ambil cookie dari homepage
  let cookie = "";
  try {
    const r = await fetch("https://animasu.love/", { headers: { "User-Agent": UA } });
    const sc = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
    cookie = sc.map((c) => c.split(";")[0]).join("; ");
    out.push({ name: "homepage cookie", status: r.status, cookie: cookie.slice(0, 120) });
  } catch (e) { out.push({ name: "homepage cookie", error: String(e.message) }); }

  await test("detail pakai cookie", "https://animasu.love/anime/kanata-kara/", cookie ? { Cookie: cookie, Referer: "https://animasu.love/" } : { Referer: "https://animasu.love/" });
  await test("nonton pakai cookie", "https://animasu.love/nonton-kanata-kara-episode-1/", cookie ? { Cookie: cookie, Referer: "https://animasu.love/" } : {});
  await test("amp nonton", "https://animasu.love/nonton-kanata-kara-episode-1/amp/");
  await test("amp detail", "https://animasu.love/anime/kanata-kara/amp/");
  await test("?p= pakai cookie", "https://animasu.love/?p=240906", cookie ? { Cookie: cookie } : {});
  await test("admin-ajax", "https://animasu.love/wp-admin/admin-ajax.php?action=get_player&id=240906");
  await test("oembed", "https://animasu.love/wp-json/oembed/1.0/embed?url=" + encodeURIComponent("https://animasu.love/nonton-kanata-kara-episode-1/"));
  await test("post meta", "https://animasu.love/wp-json/wp/v2/posts/240906?_fields=id,meta,content,excerpt,yoast_head_json");
  await test("sitemap posts 2", "https://animasu.love/wp-sitemap-posts-post-2.xml");

  console.log(JSON.stringify(out));
  await fetch(LOG_API, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + KEY }, body: JSON.stringify({ ok: false, catalog: 0, animes: 0, episodes: 0, error: "PROBE5 " + JSON.stringify(out), sample: "probe" }) });
}
main();
