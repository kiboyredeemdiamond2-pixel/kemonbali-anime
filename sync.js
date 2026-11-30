// Auto Sync Animasu -> KemonAnime (100% cloud, GitHub Actions)
// Sumber: halaman pencarian animasu (katalog) + sitemap (daftar episode lengkap).
// Player diputar lewat iframe halaman animasu (halaman itu tidak punya X-Frame-Options).
const BASE = "https://animasu.love";
const TARGET_API = "https://kemonbali.bid/api/push-anime";
const LOG_API = "https://kemonbali.bid/api/sync-log";
const SYNC_KEY = "kemonbali-secret-anime-sync-2026";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const HEADERS = { "User-Agent": UA, "Accept": "text/html,application/xml,*/*", "Accept-Language": "id-ID,id;q=0.9,en;q=0.8" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

function dec(s) {
  return String(s || "")
    .replace(/&#0?39;/g, "'").replace(/&#8217;/g, "'").replace(/&#8211;/g, "-").replace(/&#8212;/g, "-")
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d));
}
const strip = (s) => dec(String(s || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

async function getText(url, tries) {
  tries = tries || 3;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: HEADERS });
      if (r.ok) return await r.text();
      if (r.status === 404) return "";
      await sleep(1500);
    } catch (e) { await sleep(1500); }
  }
  return "";
}

function animeSlugOf(epSlug) {
  return epSlug.replace(/^nonton-/, "").replace(/-episode-[0-9.]+$/, "").replace(/-movie-[0-9]+$/, "-movie");
}

// ---------- 1. Katalog anime: sitemap (lengkap) + kartu pencarian (poster/tipe) ----------
async function scanCatalogSitemap() {
  const index = await getText(BASE + "/wp-sitemap.xml", 2);
  if (!index) return new Map();
  const maps = [...index.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).filter((u) => /anime-sitemap\d*\.xml$/.test(u));
  const map = new Map();
  for (const sm of maps) {
    const xml = await getText(sm, 2);
    if (!xml) continue;
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    for (const loc of locs) {
      const mm = loc.match(/animasu\.love\/anime\/([^\/]+)\/$/);
      if (!mm) continue;
      const slug = mm[1];
      if (!map.has(slug)) map.set(slug, { slug, title: "", poster: "", type: "TV", latest_episode: "" });
    }
    log("sitemap anime", sm.split("/").pop(), "total:", map.size);
    await sleep(150);
  }
  return map;
}

async function scanCatalogCards(maxPages) {
  const map = new Map();
  for (let p = 1; p <= maxPages; p++) {
    const url = p === 1 ? BASE + "/pencarian/?urutan=update" : BASE + "/pencarian/page/" + p + "/?urutan=update";
    const html = await getText(url, 2);
    if (!html) break;
    const re = /<div class="bs">\s*<div class="bsx">\s*<a href="https:\/\/animasu\.love\/anime\/([^\/"]+)\/"[^>]*title="([^"]*)"[\s\S]*?<div class="typez([^"]*)">([^<]*)<\/div>[\s\S]*?<span class="epx">([^<]*)<\/span>[\s\S]*?<img src="([^"]+)"[\s\S]*?<div class="tt">\s*([^<]+?)\s*<\/div>/g;
    let m, found = 0;
    while ((m = re.exec(html)) !== null) {
      const slug = m[1];
      if (map.has(slug)) continue;
      map.set(slug, {
        slug,
        title: strip(m[7]) || strip(m[2]) || slug,
        type: strip(m[4]) || "TV",
        latest_episode: strip(m[5]),
        poster: m[6],
      });
      found++;
    }
    log("kartu hal", p, "baru:", found, "total:", map.size);
    if (found === 0) break;
    await sleep(300);
  }
  return map;
}

function titleFromSlug(slug) {
  return slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).trim();
}

// ---------- 2. Daftar episode lengkap dari sitemap ----------
async function scanEpisodes() {
  const index = await getText(BASE + "/wp-sitemap.xml", 2);
  if (!index) return new Map();
  const maps = [...index.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const postMaps = maps.filter((u) => /post-sitemap\d*\.xml$/.test(u));
  const byAnime = new Map();
  for (const sm of postMaps) {
    const xml = await getText(sm, 2);
    if (!xml) continue;
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    for (const loc of locs) {
      const mm = loc.match(/animasu\.love\/nonton-([^\/]+)\/$/);
      if (!mm) continue;
      const epSlug = mm[1];
      const aSlug = animeSlugOf("nonton-" + epSlug);
      if (!byAnime.has(aSlug)) byAnime.set(aSlug, []);
      byAnime.get(aSlug).push("nonton-" + epSlug);
    }
    log("sitemap", sm.split("/").pop(), "episode total:", [...byAnime.values()].reduce((n, a) => n + a.length, 0));
    await sleep(200);
  }
  // urutkan episode per anime secara natural
  for (const [k, list] of byAnime) {
    list.sort((a, b) => {
      const na = parseFloat((a.match(/-episode-([0-9.]+)$/) || [])[1] || "0");
      const nb = parseFloat((b.match(/-episode-([0-9.]+)$/) || [])[1] || "0");
      return na - nb;
    });
  }
  return byAnime;
}

function epTitle(epSlug) {
  const num = (epSlug.match(/-episode-([0-9.]+)$/) || [])[1];
  if (num) return "Episode " + num;
  const tail = epSlug.replace(/^nonton-/, "").replace(/-/g, " ");
  return tail.replace(/\b\w/g, (c) => c.toUpperCase());
}

async function main() {
  const started = Date.now();
  const MAX_CATALOG_PAGES = parseInt(process.env.MAX_CATALOG_PAGES || "20", 10);
  const MAX_ANIME = parseInt(process.env.MAX_ANIME || "200", 10);
  const report = { ok: false, catalog: 0, animes: 0, episodes: 0, detailFails: 0, watchFails: 0, sample: "", error: "" };

  try {
    const fromCards = await scanCatalogCards(3);
    const fromSitemap = await scanCatalogSitemap();
    const catalog = new Map();
    for (const [k, v] of fromSitemap) catalog.set(k, v);
    for (const [k, v] of fromCards) {
      const cur = catalog.get(k);
      catalog.set(k, cur ? Object.assign({}, cur, { title: v.title || cur.title, poster: v.poster || cur.poster, type: v.type || cur.type, latest_episode: v.latest_episode || cur.latest_episode }) : v);
    }
    report.catalog = catalog.size;
    if (catalog.size === 0) throw new Error("Katalog animasu tidak terbaca");

    const epMap = await scanEpisodes();
    log("anime dari sitemap:", epMap.size);

    const animes = [];
    const episodes = [];
    const slugs = [...catalog.keys()].slice(0, MAX_ANIME);

    for (const slug of slugs) {
      const c = catalog.get(slug);
      let eps = epMap.get(slug) || [];
      // fallback: tebak dari episode terbaru di kartu
      if (eps.length === 0 && c.latest_episode) {
        const n = (c.latest_episode.match(/([0-9.]+)/) || [])[1];
        if (n) eps = [slug + "-episode-" + n];
      }
      animes.push({
        slug,
        title: c.title || titleFromSlug(slug),
        poster: c.poster,
        type: c.type,
        status: "Ongoing",
        latest_episode: c.latest_episode || (eps.length ? epTitle(eps[eps.length - 1]) : ""),
        synopsis: "",
        rating: "",
        genres: "",
      });
      for (const epSlug of eps) {
        const num = (epSlug.match(/-episode-([0-9.]+)$/) || [])[1] || "";
        episodes.push({
          anime_slug: slug,
          episode_number: num || epTitle(epSlug),
          episode_title: epTitle(epSlug),
          episode_slug: epSlug,
          // player: halaman animasu asli dalam iframe (tanpa X-Frame-Options)
          stream_url: BASE + "/" + epSlug + "/",
          servers_json: JSON.stringify([
            { name: "Animasu", url: BASE + "/" + epSlug + "/" },
            { name: "Animasu (cadangan)", url: "https://v2.animasu.work/" + epSlug + "/" },
          ]),
        });
      }
    }

    report.animes = animes.length;
    report.episodes = episodes.length;

    for (let i = 0; i < animes.length; i += 20) {
      const r = await fetch(TARGET_API, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + SYNC_KEY }, body: JSON.stringify({ animes: animes.slice(i, i + 20), episodes: [] }) });
      log("push anime", i, r.status);
    }
    for (let i = 0; i < episodes.length; i += 80) {
      const r = await fetch(TARGET_API, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + SYNC_KEY }, body: JSON.stringify({ animes: [], episodes: episodes.slice(i, i + 80) }) });
      log("push episode", i, "->", r.status);
      if (!r.ok) throw new Error("push gagal " + r.status + " " + (await r.text()));
    }

    report.ok = true;
    report.durasi_detik = Math.round((Date.now() - started) / 1000);
    log("SELESAI", JSON.stringify(report));
  } catch (err) {
    report.error = String((err && err.message) || err);
    log("GAGAL:", report.error);
    process.exitCode = 1;
  } finally {
    try {
      await fetch(LOG_API, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + SYNC_KEY }, body: JSON.stringify(report) });
    } catch (e) { log("log gagal", String(e)); }
  }
}

main();

// trigger

// run2
