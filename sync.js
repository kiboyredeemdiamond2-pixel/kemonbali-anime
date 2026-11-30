// Auto Sync Animasu -> KemonAnime (100% cloud, GitHub Actions)
// cek stabilitas: 2026-11-30T10:05Z
// Strategi hemat kuota:
//  1. Arsip (sedang tayang + selesai tayang) -> poster, tipe, status
//  2. Kategori REST -> peta id kategori = slug anime
//  3. Scan global /wp-json/wp/v2/posts (per_page=100) -> SEMUA episode sekaligus
//  4. Hanya kirim anime/episode yang berubah (dibandingkan dengan DB)
const BASE = "https://animasu.love";
const TARGET_API = "https://kemonbali.bid/api/push-anime";
const STATE_API = "https://kemonbali.bid/api/db-state";
const LOG_API = "https://kemonbali.bid/api/sync-log";
const SYNC_KEY = "kemonbali-secret-anime-sync-2026";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const HEADERS = { "User-Agent": UA, "Accept": "text/html,application/json,*/*", "Accept-Language": "id-ID,id;q=0.9,en;q=0.8" };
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
      await sleep(700);
    } catch (e) { await sleep(700); }
  }
  return "";
}

async function getJsonRes(url, tries) {
  tries = tries || 3;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: HEADERS });
      if (r.ok) {
        const j = await r.json();
        return { data: j, totalPages: parseInt(r.headers.get("x-wp-totalpages") || "0", 10), total: parseInt(r.headers.get("x-wp-total") || "0", 10) };
      }
      if (r.status === 400 || r.status === 404) return { data: null, totalPages: 0, total: 0 };
      await sleep(800);
    } catch (e) { await sleep(800); }
  }
  return { data: null, totalPages: 0, total: 0 };
}

// ---------- kartu arsip ----------
const CARD_RE = /<div class="bs">\s*<div class="bsx">\s*<a href="https:\/\/animasu\.love\/anime\/([^\/"]+)\/"[^>]*title="([^"]*)"[\s\S]*?<div class="typez([^"]*)">([^<]*)<\/div>[\s\S]*?<span class="epx">([^<]*)<\/span>[\s\S]*?<span class="sb([^"]*)">([\s\S]*?)<\/span>[\s\S]*?<img src="([^"]+)"[\s\S]*?<div class="tt">\s*([^<]+?)\s*<\/div>/g;

function parseCards(html, statusDefault) {
  const out = [];
  let m;
  CARD_RE.lastIndex = 0;
  while ((m = CARD_RE.exec(html)) !== null) {
    const sb = strip(m[7]);
    let status = statusDefault;
    if (/Selesai/i.test(sb)) status = "Completed";
    else if (/Sedang|RAW|Segera/i.test(sb)) status = "Ongoing";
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

async function scanArchive(pathBase, statusDefault, maxPages) {
  const map = new Map();
  let empty = 0;
  for (let p = 1; p <= maxPages; p++) {
    const url = BASE + pathBase + (p === 1 ? "" : "?halaman=" + p);
    const html = await getText(url, 2);
    if (!html) break;
    const cards = parseCards(html, statusDefault);
    if (cards.length === 0) { empty++; if (empty >= 2) break; } else empty = 0;
    let added = 0;
    for (const c of cards) {
      if (!c.slug || map.has(c.slug)) continue;
      map.set(c.slug, c);
      added++;
    }
    if (p % 50 === 0) log(pathBase, "hal", p, "total:", map.size);
    if (added === 0 && cards.length > 0 && p > 3) break;
    await sleep(60);
  }
  return map;
}

// ---------- kategori REST ----------
async function scanCategories() {
  const byId = new Map();
  for (let p = 1; p <= 60; p++) {
    const res = await getJsonRes(BASE + "/wp-json/wp/v2/categories?per_page=100&page=" + p + "&_fields=id,slug,name,count");
    const arr = res.data;
    if (!Array.isArray(arr) || arr.length === 0) break;
    for (const c of arr) { if (Number(c.count) > 0) byId.set(c.id, { id: c.id, slug: c.slug, name: strip(c.name), count: c.count }); }
    if (p % 10 === 0) log("kategori hal", p, "->", byId.size);
    if (arr.length < 100) break;
    await sleep(80);
  }
  return byId;
}

function epNum(slug) {
  const m = String(slug || "").match(/-episode-([0-9]+(?:\.[0-9]+)?)$/);
  return m ? m[1] : "";
}
function epLabel(slug, rawTitle) {
  const n = epNum(slug);
  if (n) return "Episode " + n;
  const t = String(rawTitle || "").replace(/^Nonton\s+/i, "").replace(/\s*Sub\s*Indo\s*$/i, "").trim();
  return t || String(slug || "").replace(/^nonton-/, "").replace(/-/g, " ");
}
function titleFromSlug(slug) {
  return String(slug || "").replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).trim();
}

// Ambil poster dari halaman episode (dipakai kalau kartu arsip tidak menyediakan poster)
const POSTER_RE = /https?:\/\/i\d\.wp\.com\/animasu\.love\/wp-content\/uploads\/[^"'\s]+?\.(?:jpg|jpeg|png|webp)/i;
const POSTER_RE2 = /https?:\/\/animasu\.love\/wp-content\/uploads\/[^"'\s]+?\.(?:jpg|jpeg|png|webp)/i;
async function fetchPoster(epSlug) {
  if (!epSlug) return "";
  try {
    const r = await fetch(BASE + "/" + epSlug + "/", { headers: HEADERS });
    if (!r.ok) return "";
    const html = await r.text();
    const m = html.match(POSTER_RE) || html.match(POSTER_RE2);
    return m ? m[0] : "";
  } catch (e) { return ""; }
}

// Cadangan: AniList dipakai kalau halaman animasu tidak bisa dibuka (mis. IP runner diblokir)
const anilistCache = new Map();
async function anilistPoster(title) {
  const key = String(title || "").toLowerCase().trim();
  if (!key) return "";
  if (anilistCache.has(key)) return anilistCache.get(key);
  let out = "";
  try {
    const r = await fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        query: "query($s:String){Page(perPage:3){media(search:$s,type:ANIME,sort:SEARCH_MATCH){title{romaji english} coverImage{extraLarge}}}}",
        variables: { s: key },
      }),
    });
    if (r.ok) {
      const j = await r.json();
      const media = (j.data && j.data.Page && j.data.Page.media) || [];
      const m = media[0];
      if (m && m.coverImage) out = m.coverImage.extraLarge || "";
    }
  } catch (e) {}
  anilistCache.set(key, out);
  return out;
}

async function pool(items, size, fn) {
  let i = 0;
  const workers = [];
  for (let w = 0; w < size; w++) {
    workers.push((async () => {
      while (i < items.length) {
        const idx = i++;
        try { await fn(items[idx], idx); } catch (e) { log("worker err", String(e).slice(0, 70)); }
      }
    })());
  }
  await Promise.all(workers);
}

// ---------- state DB ----------
async function dbState(slugs) {
  const map = new Map();
  for (let i = 0; i < slugs.length; i += 80) {
    const chunk = slugs.slice(i, i + 80);
    try {
      const r = await fetch(STATE_API, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + SYNC_KEY },
        body: JSON.stringify({ slugs: chunk }),
      });
      if (!r.ok) { log("db-state gagal", r.status, (await r.text()).slice(0, 100)); continue; }
      const j = await r.json();
      for (const row of j.rows || []) map.set(row.slug, row);
    } catch (e) { log("db-state err", String(e).slice(0, 70)); }
  }
  return map;
}

async function haveEps(slugs) {
  const have = new Set();
  for (let i = 0; i < slugs.length; i += 90) {
    const chunk = slugs.slice(i, i + 90);
    try {
      const r = await fetch("https://kemonbali.bid/api/have-eps", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + SYNC_KEY },
        body: JSON.stringify({ slugs: chunk }),
      });
      if (!r.ok) continue;
      const j = await r.json();
      for (const s of j.have || []) have.add(s);
    } catch (e) {}
  }
  return have;
}

let QUOTA_HIT = false;

async function push(payload) {
  if (QUOTA_HIT) return { skipped: true };
  const r = await fetch(TARGET_API, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + SYNC_KEY },
    body: JSON.stringify(payload),
  });
  if (r.ok) return r.json();
  const txt = (await r.text()).slice(0, 300);
  if (/row write limit|exceeded D1/i.test(txt)) {
    QUOTA_HIT = true;
    log("KUOTA D1 HABIS - sisa dikirim pada run berikutnya");
    return { quota: true };
  }
  throw new Error("push gagal " + r.status + " " + txt);
}

async function main() {
  const started = Date.now();
  const ONGOING_PAGES = parseInt(process.env.ONGOING_PAGES || "30", 10);
  const DONE_PAGES = parseInt(process.env.DONE_PAGES || "520", 10);
  const MAX_ANIME = parseInt(process.env.MAX_ANIME || "6000", 10);
  const MAX_POST_PAGES = parseInt(process.env.MAX_POST_PAGES || "800", 10);
  const MAX_EPISODES = parseInt(process.env.MAX_EPISODES || "40000", 10);
  const FORCE = process.env.FORCE === "1";
  const DRY = process.env.DRY === "1";
  const report = { ok: false, catalog: 0, animes: 0, episodes: 0, skipped: 0, detailFails: 0, watchFails: 0, sample: "", error: "" };

  try {
    // 1) arsip -> poster / tipe / status
    const ongoing = await scanArchive("/anime-sedang-tayang-terbaru/", "Ongoing", ONGOING_PAGES);
    log("arsip sedang tayang:", ongoing.size);
    const done = await scanArchive("/selesai-tayang/", "Completed", DONE_PAGES);
    log("arsip selesai tayang:", done.size);

    const catalog = new Map();
    for (const [k, v] of ongoing) catalog.set(k, v);
    for (const [k, v] of done) if (!catalog.has(k)) catalog.set(k, v);
    log("katalog arsip:", catalog.size);

    // 2) kategori -> id
    const cats = await scanCategories();
    log("kategori REST:", cats.size);
    if (cats.size === 0) throw new Error("Kategori animasu tidak terbaca");

    const catBySlug = new Map();
    for (const c of cats.values()) if (c.slug && !catBySlug.has(c.slug)) catBySlug.set(c.slug, c);

    // 3) scan global posts -> semua episode
    const epsByAnime = new Map();
    let totalPosts = 0, pagesRead = 0, lastPage = 0;
    const first = await getJsonRes(BASE + "/wp-json/wp/v2/posts?per_page=100&page=1&orderby=date&order=desc&_fields=id,slug,title,categories");
    if (first.totalPages) lastPage = Math.min(first.totalPages, MAX_POST_PAGES);
    log("total post:", first.total, "halaman:", first.totalPages, "-> dibaca:", lastPage);

    const absorb = (arr) => {
      if (!Array.isArray(arr)) return;
      for (const po of arr) {
        if (!po || !po.slug || !/^nonton-/.test(po.slug)) continue;
        let catSlug = "";
        for (const cid of po.categories || []) {
          const c = cats.get(cid);
          if (c && c.slug) { catSlug = c.slug; break; }
        }
        if (!catSlug) continue;
        if (!epsByAnime.has(catSlug)) epsByAnime.set(catSlug, []);
        epsByAnime.get(catSlug).push({ slug: po.slug, title: strip(po.title && po.title.rendered) });
        totalPosts++;
      }
    };
    absorb(first.data);

    const pages = [];
    for (let p = 2; p <= lastPage; p++) pages.push(p);
    await pool(pages, 8, async (p) => {
      const res = await getJsonRes(BASE + "/wp-json/wp/v2/posts?per_page=100&page=" + p + "&orderby=date&order=desc&_fields=id,slug,title,categories");
      if (!Array.isArray(res.data) || res.data.length === 0) return;
      absorb(res.data);
      pagesRead++;
      if (pagesRead % 100 === 0) log("post hal", p, "episode:", totalPosts);
    });
    log("episode terbaca:", totalPosts, "anime:", epsByAnime.size);

    // 4) gabung katalog
    const slugs = [];
    const seen = new Set();
    for (const s of catalog.keys()) { if (!seen.has(s)) { seen.add(s); slugs.push(s); } }
    for (const s of epsByAnime.keys()) { if (!seen.has(s)) { seen.add(s); slugs.push(s); } }
    const limited = slugs.slice(0, MAX_ANIME);
    report.catalog = limited.length;
    log("total anime kandidat:", limited.length);

    // 5) bandingkan dengan DB
    const state = FORCE ? new Map() : await dbState(limited);
    log("sudah ada di DB:", state.size);

    const animes = [];
    const episodes = [];
    // peta judul-ternormalisasi dari arsip -> supaya slug kategori yang berbeda
    // (mis. "hotel-inhumans-season-2") memakai slug + poster arsip ("hotel-inhumans-s2")
    const normTitle = (s) => String(s || "").toLowerCase()
      .replace(/&#8217;|&#039;|&#8220;|&#8221;|&#038;/g, "")
      .replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();
    const archiveByTitle = new Map();
    for (const c of catalog.values()) {
      const k = normTitle(c.title);
      if (k && !archiveByTitle.has(k)) archiveByTitle.set(k, c);
    }

    const aliasSlug = new Map(); // slug kategori -> slug arsip kanonik
    for (let idx = 0; idx < limited.length; idx++) {
      const slug = limited[idx];
      const c = catalog.get(slug) || {};
      const cat = catBySlug.get(slug);
      const eps = epsByAnime.get(slug) || [];
      const known = state.get(slug);

      // kalau slug ini bukan dari arsip, coba temukan padanan arsip lewat judul
      let base = c;
      if (!c.poster) {
        const guess = normTitle(c.title || (cat && cat.name) || titleFromSlug(slug));
        const alt = guess ? archiveByTitle.get(guess) : null;
        if (alt && alt.poster && alt.slug !== slug) {
          base = alt;
          aliasSlug.set(slug, alt.slug);
        }
      }

      const canonSlug = base.slug || slug;
      const next = {
        slug: canonSlug,
        sort_rank: idx,
        title: base.title || c.title || (cat && cat.name) || titleFromSlug(slug),
        poster: base.poster || "",
        type: base.type || c.type || "TV",
        status: base.status || c.status || "Ongoing",
        latest_episode: c.latest_episode || base.latest_episode || (eps.length ? epLabel(eps[eps.length - 1].slug, eps[eps.length - 1].title) : ""),
        synopsis: "",
        rating: "",
        genres: "",
      };

      const knownCanon = state.get(canonSlug) || known;
      const changed = !knownCanon
        || String(knownCanon.poster || "") !== String(next.poster || "")
        || String(knownCanon.status || "") !== String(next.status || "")
        || String(knownCanon.type || "") !== String(next.type || "")
        || String(knownCanon.latest_episode || "") !== String(next.latest_episode || "")
        || Number(knownCanon.sort_rank === undefined ? -1 : knownCanon.sort_rank) !== Number(idx);

      if (changed) animes.push(next);

      if (knownCanon && Number(knownCanon.n_eps || 0) === eps.length && eps.length > 0) { report.skipped++; continue; }

      for (const e of eps) {
        episodes.push({
          anime_slug: canonSlug,
          episode_number: epNum(e.slug) || epLabel(e.slug, e.title),
          episode_title: epLabel(e.slug, e.title),
          episode_slug: e.slug,
          stream_url: BASE + "/" + e.slug + "/",
          servers_json: JSON.stringify([
            { name: "Animasu", url: BASE + "/" + e.slug + "/" },
            { name: "Mirror", url: "https://v2.animasu.work/" + e.slug + "/" },
          ]),
        });
      }
    }

    // fallback poster: ambil dari halaman episode untuk anime yang masih kosong
    const needPoster = animes.filter((a) => !a.poster);
    if (needPoster.length) {
      const epBySlug = new Map();
      for (const e of episodes) if (!epBySlug.has(e.anime_slug)) epBySlug.set(e.anime_slug, e.episode_slug);
      let filled = 0;
      await pool(needPoster, 6, async (a) => {
        let ep = epBySlug.get(a.slug);
        if (!ep) {
          const st = state.get(a.slug);
          if (st && st.sample_ep) ep = st.sample_ep;
        }
        let p = ep ? await fetchPoster(ep) : "";
        if (!p) p = await anilistPoster(a.title);
        if (p) { a.poster = p; filled++; }
      });
      log("poster diisi:", filled, "dari", needPoster.length);
      report.posterFilled = filled;
    }

    if (episodes.length > MAX_EPISODES) {
      log("batasi episode:", episodes.length, "->", MAX_EPISODES);
      episodes.length = MAX_EPISODES;
    }

    // saring episode yang sudah ada di DB -> hanya kirim yang baru
    let finalEps = episodes;
    if (!DRY && !FORCE && episodes.length) {
      const have = await haveEps(episodes.map(function (e) { return e.episode_slug; }));
      finalEps = episodes.filter(function (e) { return !have.has(e.episode_slug); });
      log("episode sudah ada:", have.size, "-> kirim:", finalEps.length);
    }

    report.animes = animes.length;
    report.episodes = finalEps.length;
    log("dikirim anime:", animes.length, "| episode baru:", episodes.length, "| dilewati:", report.skipped);

    if (DRY) { log("DRY: tidak menulis. anime:", animes.length, "episode:", episodes.length); report.ok = true; report.durasi_detik = Math.round((Date.now() - started) / 1000); return; }
    for (let i = 0; i < animes.length; i += 60) {
      await push({ animes: animes.slice(i, i + 60), episodes: [] });
      if (i % 1200 === 0) log("push anime", i);
    }
    for (let i = 0; i < finalEps.length; i += 100) {
      await push({ animes: [], episodes: finalEps.slice(i, i + 100) });
      if (i % 5000 === 0 && i > 0) log("push episode", i);
    }
    log("push selesai");

    report.ok = true;
    if (QUOTA_HIT) { report.partial = true; report.sample = "kuota D1 habis, lanjut otomatis besok"; }
    report.durasi_detik = Math.round((Date.now() - started) / 1000);
    log("SELESAI", JSON.stringify(report));
  } catch (err) {
    report.error = String((err && err.message) || err).slice(0, 400);
    log("GAGAL:", report.error);
    process.exitCode = 1;
  } finally {
    try {
      await fetch(LOG_API, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + SYNC_KEY }, body: JSON.stringify(report) });
    } catch (e) { log("log gagal", String(e).slice(0, 70)); }
  }
}

main();
