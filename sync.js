// Auto Sync Animasu -> KemonAnime (100% cloud, GitHub Actions) v3
const BASE = "https://animasu.love";
const TARGET_API = "https://kemonbali.bid/api/push-anime";
const LOG_API = "https://kemonbali.bid/api/sync-log";
const SYNC_KEY = "kemonbali-secret-anime-sync-2026";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const log = (...a) => console.log(new Date().toISOString(), ...a);

async function get(url) {
  const r = await fetch(url, {
    headers: {
      "User-Agent": UA,
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
      "Referer": BASE + "/",
    },
  });
  return { status: r.status, html: r.ok ? await r.text() : "" };
}

function decodeEntities(s) {
  return (s || "")
    .replace(/&amp;/g, "&").replace(/&#0?39;/g, "'").replace(/&#8217;/g, "'")
    .replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&#8211;/g, "-").replace(/&#8212;/g, "-").replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (m, d) => String.fromCharCode(parseInt(d, 10)));
}

const strip = (s) => decodeEntities((s || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

// ---------- 1. Katalog dari halaman daftar anime (banyak halaman) ----------
async function collectCatalog(maxPages) {
  const seen = new Map();
  for (let p = 1; p <= maxPages; p++) {
    const url = p === 1 ? BASE + "/pencarian/?urutan=update" : BASE + "/pencarian/page/" + p + "/?urutan=update";
    const { status, html } = await get(url);
    log("katalog halaman", p, "status", status, "panjang", html.length);
    if (!html) break;
    let found = 0;
    const re = /<div class="bs">\s*<div class="bsx">\s*<a href="https:\/\/animasu\.love\/anime\/([^\/"]+)\/"[^>]*title="([^"]*)"[\s\S]*?<div class="typez([^"]*)">([^<]*)<\/div>[\s\S]*?<span class="epx">([^<]*)<\/span>[\s\S]*?<img src="([^"]+)"[\s\S]*?<div class="tt">\s*([^<]+?)\s*<\/div>/g;
    let m;
    while ((m = re.exec(html)) !== null) {
      const slug = m[1];
      if (seen.has(slug)) continue;
      seen.set(slug, {
        slug,
        title: strip(m[7]) || strip(m[2]) || slug,
        type: strip(m[4]) || "TV",
        latest_episode: strip(m[5]),
        poster: m[6],
      });
      found++;
    }
    log("halaman", p, "anime baru:", found, "total:", seen.size);
    if (found === 0) break;
  }
  return [...seen.values()];
}

// ---------- 2. Detail anime + SEMUA episode ----------
function parseDetail(html, slug) {
  const out = { synopsis: "", rating: "", genres: "", status: "", type: "", poster: "", title: "", episodes: [] };

  const h1 = html.match(/<h1 itemprop="headline">([\s\S]*?)<\/h1>/);
  if (h1) out.title = strip(h1[1]).replace(/\s*Sub Indo\s*$/i, "").trim();

  const img = html.match(/<div class="thumb"[\s\S]*?<img[^>]+src="([^"]+)"/) || html.match(/<img width="\d+" height="\d+" src="([^"]+)" class="attachment-post-thumbnail/);
  if (img) out.poster = img[1];

  const syn = html.match(/<span class="desc" itemprop="mainContentOfPage">([\s\S]*?)<\/span>/);
  if (syn) out.synopsis = strip(syn[1]).slice(0, 1200);

  const rate = html.match(/Rating\s*([0-9.]+)/);
  if (rate) out.rating = rate[1];

  const genres = [...html.matchAll(/<a href="https:\/\/animasu\.love\/genre\/[^\/"]+\/"[^>]*>([^<]+)<\/a>/g)].map((g) => strip(g[1]));
  out.genres = [...new Set(genres)].join(", ");

  const st = html.match(/<b>Status:<\/b>\s*(?:<[^>]+>)*\s*([^<]+)/);
  if (st) out.status = strip(st[1]).replace(/[^A-Za-z ]/g, "").trim();

  const jn = html.match(/<b>Jenis:<\/b>\s*([^<]+)/);
  if (jn) out.type = strip(jn[1]);

  // daftar episode: <ul id="daftarepisode"> ... semua <a href=".../nonton-<slug>/">Episode N</a>
  const block = html.match(/<ul id="daftarepisode"[\s\S]*?<\/ul>/);
  if (block) {
    const re = /<a href="https:\/\/animasu\.love\/nonton-([^\/"]+)\/"[^>]*>([^<]+)<\/a>/g;
    let m;
    const seen = new Set();
    while ((m = re.exec(block[0])) !== null) {
      const epSlug = m[1];
      if (seen.has(epSlug)) continue;
      seen.add(epSlug);
      const epTitle = strip(m[2]) || epSlug;
      const numMatch = epTitle.match(/(\d+(?:\.\d+)?)/);
      out.episodes.push({
        episode_slug: epSlug,
        episode_title: epTitle,
        episode_number: numMatch ? numMatch[1] : epTitle,
        sortKey: numMatch ? parseFloat(numMatch[1]) : 0,
      });
    }
  }
  out.episodes.sort((a, b) => a.sortKey - b.sortKey);
  return out;
}

// ---------- 3. Halaman nonton: player + semua mirror ----------
function parseWatch(html) {
  const servers = [];
  let main = "";
  const pm = html.match(/<div class="player-embed" id="pembed">\s*<iframe[^>]+src="([^"]+)"/);
  if (pm) main = decodeEntities(pm[1]);

  const sel = html.match(/<select class="mirror"[\s\S]*?<\/select>/);
  if (sel) {
    const re = /<option value="([^"]+)"[^>]*>([\s\S]*?)<\/option>/g;
    let m;
    while ((m = re.exec(sel[0])) !== null) {
      if (!m[1]) continue;
      const label = strip(m[2]);
      let decoded = "";
      try { decoded = Buffer.from(m[1], "base64").toString("utf-8"); } catch (e) { continue; }
      const src = decoded.match(/src="([^"]+)"/);
      if (!src) continue;
      const url = decodeEntities(src[1]);
      if (!url || servers.some((s) => s.url === url)) continue;
      servers.push({ name: label || "Server " + (servers.length + 1), url });
    }
  }
  if (main && !servers.some((s) => s.url === main)) servers.unshift({ name: "Server Utama", url: main });
  return { stream_url: main || (servers[0] ? servers[0].url : ""), servers };
}

async function main() {
  const started = Date.now();
  const maxPages = parseInt(process.env.MAX_PAGES || "3", 10);
  const maxAnime = parseInt(process.env.MAX_ANIME || "30", 10);
  const maxEpsPerAnime = parseInt(process.env.MAX_EPS || "60", 10);

  const report = { ok: false, catalog: 0, animes: 0, episodes: 0, detailFails: 0, watchFails: 0, sample: "", error: "" };

  try {
    const home = await get(BASE + "/");
    log("homepage status", home.status, "panjang", home.html.length);
    report.sample = home.html.slice(0, 120);
    if (!home.html) throw new Error("Animasu tidak bisa diakses dari runner (status " + home.status + ")");

    const catalog = await collectCatalog(maxPages);
    report.catalog = catalog.length;
    log("total anime katalog:", catalog.length);
    if (catalog.length === 0) throw new Error("Katalog kosong - selector berubah");

    const animes = [];
    const episodes = [];
    const targets = catalog.slice(0, maxAnime);

    for (let i = 0; i < targets.length; i++) {
      const a = targets[i];
      const d = await get(BASE + "/anime/" + a.slug + "/");
      if (!d.html) { report.detailFails++; log("detail gagal", a.slug, d.status); continue; }
      const det = parseDetail(d.html, a.slug);
      const eps = det.episodes.slice(0, maxEpsPerAnime);
      const latest = eps.length ? "Episode " + eps[eps.length - 1].episode_number : a.latest_episode;

      animes.push({
        slug: a.slug,
        title: det.title || a.title,
        poster: det.poster || a.poster,
        type: det.type || a.type,
        status: det.status || "Ongoing",
        latest_episode: latest,
        synopsis: det.synopsis,
        rating: det.rating,
        genres: det.genres,
      });

      for (const ep of eps) {
        const w = await get(BASE + "/nonton-" + ep.episode_slug + "/");
        if (!w.html) { report.watchFails++; episodes.push({ anime_slug: a.slug, episode_number: ep.episode_number, episode_title: ep.episode_title, episode_slug: ep.episode_slug, stream_url: "", servers_json: "[]" }); continue; }
        const pw = parseWatch(w.html);
        episodes.push({ anime_slug: a.slug, episode_number: ep.episode_number, episode_title: ep.episode_title, episode_slug: ep.episode_slug, stream_url: pw.stream_url, servers_json: JSON.stringify(pw.servers) });
      }
      log("[" + (i + 1) + "/" + targets.length + "]", a.slug, "episode:", eps.length, "server:", episodes.filter(e => e.anime_slug === a.slug).reduce((n, e) => n + (JSON.parse(e.servers_json).length), 0));
    }

    report.animes = animes.length;
    report.episodes = episodes.length;

    // kirim per batch agar tidak kena limit
    for (let i = 0; i < episodes.length; i += 40) {
      const batch = episodes.slice(i, i + 40);
      const res = await fetch(TARGET_API, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + SYNC_KEY },
        body: JSON.stringify({ animes: i === 0 ? animes : [], episodes: batch }),
      });
      log("push batch", i, "->", res.status, await res.text());
      if (!res.ok) throw new Error("push gagal " + res.status);
    }
    if (episodes.length === 0 && animes.length) {
      await fetch(TARGET_API, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + SYNC_KEY }, body: JSON.stringify({ animes, episodes: [] }) });
    }

    report.ok = true;
    report.durasi_detik = Math.round((Date.now() - started) / 1000);
    log("SELESAI", JSON.stringify(report));
  } catch (err) {
    report.error = String(err && err.message ? err.message : err);
    report.sample = report.sample || "";
    log("GAGAL:", report.error);
    process.exitCode = 1;
  } finally {
    try {
      await fetch(LOG_API, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + SYNC_KEY },
        body: JSON.stringify(report),
      });
    } catch (e) { log("log push gagal", String(e)); }
  }
}

main();
