// Auto Sync Animasu -> KemonAnime (100% cloud via GitHub Actions)
// Strategi: REST API WordPress (tidak diblokir) untuk daftar episode, lalu ?p=<id> untuk player + daftar episode.
const BASE = "https://animasu.love";
const TARGET_API = "https://kemonbali.bid/api/push-anime";
const LOG_API = "https://kemonbali.bid/api/sync-log";
const SYNC_KEY = "kemonbali-secret-anime-sync-2026";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const HEADERS = { "User-Agent": UA, "Accept-Language": "id-ID,id;q=0.9,en;q=0.8", "Accept": "text/html,application/json,*/*" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

function dec(s) {
  return String(s || "")
    .replace(/&#0?39;/g, "'").replace(/&#8217;/g, "'").replace(/&#8211;/g, "-").replace(/&#8212;/g, "-")
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (m, d) => String.fromCharCode(+d));
}
const strip = (s) => dec(String(s || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

async function getHtml(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: HEADERS });
      if (r.ok) return await r.text();
      if (r.status === 403) { await sleep(2500); continue; }
      return "";
    } catch (e) { await sleep(2000); }
  }
  return "";
}
async function getJson(url) {
  try {
    const r = await fetch(url, { headers: HEADERS });
    if (!r.ok) return null;
    return await r.json();
  } catch (e) { return null; }
}

// ---------- player + daftar episode dari halaman ?p=id ----------
function parseWatch(html) {
  const servers = [];
  let main = "";
  const pm = html.match(/<div class="player-embed" id="pembed">\s*<iframe[^>]+src="([^"]+)"/);
  if (pm) main = dec(pm[1]);
  const sel = html.match(/<select class="mirror"[\s\S]*?<\/select>/);
  if (sel) {
    const re = /<option value="([^"]+)"[^>]*>([\s\S]*?)<\/option>/g;
    let m;
    while ((m = re.exec(sel[0])) !== null) {
      if (!m[1]) continue;
      let d = "";
      try { d = Buffer.from(m[1], "base64").toString("utf-8"); } catch (e) { continue; }
      const src = d.match(/src="([^"]+)"/);
      if (!src) continue;
      const u = dec(src[1]);
      if (!u || servers.some((s) => s.url === u)) continue;
      servers.push({ name: strip(m[2]) || "Server " + (servers.length + 1), url: u });
    }
  }
  if (main && !servers.some((s) => s.url === main)) servers.unshift({ name: "Server Utama", url: main });
  return { stream_url: main || (servers[0] ? servers[0].url : ""), servers };
}

function parseEpList(html) {
  const out = [];
  const block = html.match(/<ul id="daftarepisode"[\s\S]*?<\/ul>/);
  if (!block) return out;
  const re = /<a href="https:\/\/animasu\.love\/nonton-([^\/"]+)\/"[^>]*>([^<]+)<\/a>/g;
  let m;
  const seen = new Set();
  while ((m = re.exec(block[0])) !== null) {
    if (seen.has(m[1])) continue;
    seen.add(m[1]);
    out.push({ slug: m[1], title: strip(m[2]) });
  }
  return out;
}

function parseAnimeInfo(html, slug) {
  const info = { title: "", poster: "", synopsis: "", rating: "", genres: "", status: "", type: "" };
  const h1 = html.match(/<h1 itemprop="headline">([\s\S]*?)<\/h1>/);
  if (h1) info.title = strip(h1[1]).replace(/\s*Sub Indo\s*$/i, "").trim();
  const img = html.match(/<div class="thumb"[\s\S]*?<img[^>]+src="([^"]+)"/) || html.match(/class="attachment-post-thumbnail[^"]*"[^>]*/) && html.match(/<img[^>]+src="([^"]+)"[^>]*class="attachment-post-thumbnail/);
  if (img) info.poster = dec(img[1]);
  const syn = html.match(/<span class="desc" itemprop="mainContentOfPage">([\s\S]*?)<\/span>/);
  if (syn) info.synopsis = strip(syn[1]).slice(0, 1500);
  const rate = html.match(/Rating\s*([0-9.]+)/);
  if (rate) info.rating = rate[1];
  const g = [...html.matchAll(/<a href="https:\/\/animasu\.love\/genre\/[^\/"]+\/"[^>]*>([^<]+)<\/a>/g)].map((x) => strip(x[1]));
  info.genres = [...new Set(g)].join(", ");
  const st = html.match(/<b>Status:<\/b>\s*(?:<[^>]+>)*\s*([^<]+)/);
  if (st) info.status = strip(st[1]).replace(/[^A-Za-z ]/g, "").trim();
  const jn = html.match(/<b>Jenis:<\/b>\s*([^<]+)/);
  if (jn) info.type = strip(jn[1]);
  return info;
}

// slug episode -> slug anime (buang "nonton-" dan "episode-N")
function animeSlugOf(epSlug) {
  return epSlug.replace(/^nonton-/, "").replace(/-episode-[0-9.]+$/, "").replace(/-movie$/, "");
}

async function main() {
  const started = Date.now();
  const MAX_EPISODES = parseInt(process.env.MAX_EPISODES || "300", 10);
  const MAX_ANIME = parseInt(process.env.MAX_ANIME || "40", 10);
  const report = { ok: false, catalog: 0, animes: 0, episodes: 0, detailFails: 0, watchFails: 0, sample: "", error: "" };

  try {
    // 1. Ambil episode terbaru via REST API (tidak diblokir)
    const perPage = 100;
    const pagesToScan = Math.ceil(MAX_EPISODES / perPage);
    const posts = [];
    for (let p = 1; p <= pagesToScan; p++) {
      const arr = await getJson(BASE + "/wp-json/wp/v2/posts?per_page=" + perPage + "&page=" + p + "&orderby=modified&order=desc&_fields=id,slug,link,title,modified");
      if (!Array.isArray(arr) || arr.length === 0) break;
      posts.push(...arr);
      log("REST halaman", p, "->", arr.length, "post");
      if (arr.length < perPage) break;
    }
    report.catalog = posts.length;
    if (!posts.length) throw new Error("REST API tidak mengembalikan post");

    // 2. Kelompokkan per anime, ambil N anime dengan update terbaru
    const byAnime = new Map();
    for (const po of posts) {
      const epSlug = po.slug;
      if (!/^nonton-/.test(epSlug)) continue;
      const aSlug = animeSlugOf(epSlug);
      if (!byAnime.has(aSlug)) byAnime.set(aSlug, []);
      byAnime.get(aSlug).push({ id: po.id, epSlug, title: strip(po.title && po.title.rendered) });
    }
    const animeSlugs = [...byAnime.keys()].slice(0, MAX_ANIME);
    log("anime terdeteksi:", byAnime.size, "diproses:", animeSlugs.length);

    const animes = [];
    const episodes = [];

    for (let i = 0; i < animeSlugs.length; i++) {
      const aSlug = animeSlugs[i];
      const eps = byAnime.get(aSlug);
      let info = null;

      // 3. Ambil halaman episode terbaru anime ini via ?p=id -> player + daftar semua episode
      const newest = eps[0];
      const watchHtml = await getHtml(BASE + "/?p=" + newest.id);
      if (!watchHtml) { report.watchFails++; log("gagal halaman", aSlug); continue; }
      const pw = parseWatch(watchHtml);
      const epList = parseEpList(watchHtml);

      // 4. Info anime dari halaman ?p=<id halaman anime> bila ada; kalau tidak, pakai data episode
      const infoId = (watchHtml.match(/href="https:\/\/animasu\.love\/anime\/[^"]+"[^>]*>\s*(?:<i[^>]*><\/i>\s*)?Informasi Anime/) || [])[1];
      const animeLinkId = (watchHtml.match(/<link rel="shortlink" href="https:\/\/animasu\.love\/\?p=(\d+)"/) || [])[1];
      const related = watchHtml.match(/<a href="https:\/\/animasu\.love\/anime\/[^"]+"[^>]*>([^<]*)<\/a>/);
      info = parseAnimeInfo(watchHtml, aSlug);
      if (!info.title) {
        const h1 = watchHtml.match(/<h1 itemprop="name">([\s\S]*?)<\/h1>/);
        if (h1) info.title = strip(h1[1]).replace(/^Nonton\s+/i, "").replace(/\s*Episode\s*[0-9.]+.*$/i, "").replace(/\s*Sub Indo.*$/i, "").trim();
      }
      if (!info.title) info.title = aSlug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

      // daftar episode final: dari halaman (paling lengkap), fallback ke REST
      let finalEps = epList.length ? epList : eps.map((e) => ({ slug: e.epSlug, title: e.title }));
      // buang duplikat
      const uniq = [];
      const seenEp = new Set();
      for (const e of finalEps) { if (!seenEp.has(e.slug)) { seenEp.add(e.slug); uniq.push(e); } }
      finalEps = uniq;

      const latestTitle = finalEps.length ? finalEps[0].title : (eps[0] ? eps[0].title : "");

      animes.push({
        slug: aSlug,
        title: info.title,
        poster: info.poster,
        type: info.type || "TV",
        status: info.status || "Ongoing",
        latest_episode: latestTitle || "Episode 1",
        synopsis: info.synopsis,
        rating: info.rating,
        genres: info.genres,
      });

      // 5. Simpan semua episode; ambil player untuk tiap episode via ?p= (pakai id dari REST bila ada)
      const idBySlug = new Map(eps.map((e) => [e.epSlug, e.id]));
      for (const e of finalEps) {
        const num = (e.title.match(/([0-9]+(?:\.[0-9]+)?)/) || [])[1] || "";
        let stream = "", servers = [];
        if (idBySlug.has(e.slug)) {
          const html = await getHtml(BASE + "/?p=" + idBySlug.get(e.slug));
          if (html) { const pw2 = parseWatch(html); stream = pw2.stream_url; servers = pw2.servers; }
          else report.watchFails++;
        } else if (e.slug === newest.epSlug) {
          stream = pw.stream_url; servers = pw.servers;
        }
        episodes.push({
          anime_slug: aSlug,
          episode_number: num || e.title,
          episode_title: e.title,
          episode_slug: e.slug,
          stream_url: stream,
          servers_json: JSON.stringify(servers),
        });
      }
      const withPlayer = episodes.filter((x) => x.anime_slug === aSlug && x.stream_url).length;
      log("[" + (i + 1) + "/" + animeSlugs.length + "]", aSlug, "ep:", finalEps.length, "player:", withPlayer);
    }

    report.animes = animes.length;
    report.episodes = episodes.length;

    // 6. Push ke Worker (batch)
    for (let i = 0; i < animes.length; i += 10) {
      const batch = animes.slice(i, i + 10);
      const r = await fetch(TARGET_API, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + SYNC_KEY }, body: JSON.stringify({ animes: batch, episodes: [] }) });
      log("push anime", i, r.status);
    }
    for (let i = 0; i < episodes.length; i += 50) {
      const batch = episodes.slice(i, i + 50);
      const r = await fetch(TARGET_API, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + SYNC_KEY }, body: JSON.stringify({ animes: [], episodes: batch }) });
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
