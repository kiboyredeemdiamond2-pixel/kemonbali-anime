// Auto Sync Animasu -> KemonAnime (100% cloud, GitHub Actions)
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
      await sleep(1200);
    } catch (e) { await sleep(1200); }
  }
  return "";
}

const CARD_RE = /<div class="bs">\s*<div class="bsx">\s*<a href="https:\/\/animasu\.love\/anime\/([^\/"]+)\/"[^>]*title="([^"]*)"[\s\S]*?<div class="typez([^"]*)">([^<]*)<\/div>[\s\S]*?<span class="epx">([^<]*)<\/span>[\s\S]*?<span class="sb([^"]*)">([\s\S]*?)<\/span>[\s\S]*?<img src="([^"]+)"[\s\S]*?<div class="tt">\s*([^<]+?)\s*<\/div>/g;

function parseCards(html, statusDefault) {
  const out = [];
  let m;
  CARD_RE.lastIndex = 0;
  while ((m = CARD_RE.exec(html)) !== null) {
    const sb = strip(m[7]);
    let status = statusDefault;
    if (/Selesai/i.test(sb)) status = "Completed";
    else if (/Sedang|RAW|🔥/i.test(sb)) status = "Ongoing";
    out.push({
      slug: m[1],
      title: strip(m[9]) || strip(m[2]),
      type: strip(m[4]) || "TV",
      latest_episode: strip(m[5]),
      poster: m[8],
      status,
    });
  }
  return out;
}

// halaman arsip dengan pagination ?halaman=N
async function scanArchive(pathBase, statusDefault, maxPages) {
  const map = new Map();
  for (let p = 1; p <= maxPages; p++) {
    const url = BASE + pathBase + (p === 1 ? "" : "?halaman=" + p);
    const html = await getText(url, 2);
    if (!html) break;
    const cards = parseCards(html, statusDefault);
    let added = 0;
    for (const c of cards) {
      if (!c.slug || map.has(c.slug)) continue;
      map.set(c.slug, c);
      added++;
    }
    log(pathBase, "hal", p, "kartu:", cards.length, "baru:", added, "total:", map.size);
    if (cards.length === 0 || added === 0) break;
    await sleep(300);
  }
  return map;
}

// daftar episode lengkap dari sitemap
async function scanEpisodes() {
  const index = await getText(BASE + "/wp-sitemap.xml", 2);
  if (!index) return new Map();
  const maps = [...index.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).filter((u) => /post-sitemap\d*\.xml$/.test(u));
  const byAnime = new Map();
  for (const sm of maps) {
    const xml = await getText(sm, 2);
    if (!xml) continue;
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    for (const loc of locs) {
      const mm = loc.match(/animasu\.love\/nonton-([^\/]+)\/$/);
      if (!mm) continue;
      const epSlug = "nonton-" + mm[1];
      const aSlug = mm[1].replace(/-episode-[0-9.]+$/, "").replace(/-movie-\d+$/, "-movie");
      if (!byAnime.has(aSlug)) byAnime.set(aSlug, []);
      const list = byAnime.get(aSlug);
      if (list.indexOf(epSlug) === -1) list.push(epSlug);
    }
    log("sitemap", sm.split("/").pop(), "anime:", byAnime.size);
    await sleep(150);
  }
  for (const list of byAnime.values()) {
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
  return epSlug.replace(/^nonton-/, "").replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function titleFromSlug(slug) {
  return slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).trim();
}

async function main() {
  const started = Date.now();
  const ONGOING_PAGES = parseInt(process.env.ONGOING_PAGES || "30", 10);
  const DONE_PAGES = parseInt(process.env.DONE_PAGES || "60", 10);
  const MAX_ANIME = parseInt(process.env.MAX_ANIME || "400", 10);
  const report = { ok: false, catalog: 0, animes: 0, episodes: 0, detailFails: 0, watchFails: 0, sample: "", error: "" };

  try {
    const ongoing = await scanArchive("/anime-sedang-tayang-terbaru/", "Ongoing", ONGOING_PAGES);
    const done = await scanArchive("/selesai-tayang/", "Completed", DONE_PAGES);
    const epMap = await scanEpisodes();
    log("katalog: ongoing", ongoing.size, "| selesai", done.size, "| sitemap anime", epMap.size);

    const catalog = new Map();
    for (const [k, v] of ongoing) catalog.set(k, v);
    for (const [k, v] of done) if (!catalog.has(k)) catalog.set(k, v);
    report.catalog = catalog.size;
    if (catalog.size === 0) throw new Error("Katalog animasu tidak terbaca");

    // anime yang punya episode di sitemap tapi tidak ada di arsip -> masukkan juga
    for (const [slug] of epMap) {
      if (catalog.size >= MAX_ANIME) break;
      if (!catalog.has(slug)) catalog.set(slug, { slug, title: titleFromSlug(slug), type: "TV", latest_episode: "", poster: "", status: "Ongoing" });
    }

    const animes = [];
    const episodes = [];
    const slugs = [...catalog.keys()].slice(0, MAX_ANIME);

    for (const slug of slugs) {
      const c = catalog.get(slug);
      const eps = epMap.get(slug) || [];
      const latest = c.latest_episode || (eps.length ? epTitle(eps[eps.length - 1]) : "");
      animes.push({
        slug,
        title: c.title || titleFromSlug(slug),
        poster: c.poster || "",
        type: c.type || "TV",
        status: c.status || "Ongoing",
        latest_episode: latest,
        synopsis: "",
        rating: "",
        genres: "",
      });
      for (const epSlug of eps) {
        episodes.push({
          anime_slug: slug,
          episode_number: (epSlug.match(/-episode-([0-9.]+)$/) || [])[1] || epTitle(epSlug),
          episode_title: epTitle(epSlug),
          episode_slug: epSlug,
          stream_url: BASE + "/" + epSlug + "/",
          servers_json: JSON.stringify([{ name: "Animasu", url: BASE + "/" + epSlug + "/" }]),
        });
      }
    }

    report.animes = animes.length;
    report.episodes = episodes.length;

    for (let i = 0; i < animes.length; i += 25) {
      const r = await fetch(TARGET_API, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + SYNC_KEY }, body: JSON.stringify({ animes: animes.slice(i, i + 25), episodes: [] }) });
      log("push anime", i, r.status);
      if (!r.ok) throw new Error("push anime gagal " + r.status);
    }
    for (let i = 0; i < episodes.length; i += 80) {
      const r = await fetch(TARGET_API, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + SYNC_KEY }, body: JSON.stringify({ animes: [], episodes: episodes.slice(i, i + 80) }) });
      if (!r.ok) throw new Error("push episode gagal " + r.status);
    }
    log("push episode selesai:", episodes.length);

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
