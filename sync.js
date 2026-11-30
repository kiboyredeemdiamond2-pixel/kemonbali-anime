// Auto Sync Animasu -> KemonAnime (100% cloud, GitHub Actions)
// Sumber akurat: arsip (poster/status/tipe) + REST kategori (id anime) + REST posts per kategori (semua episode).
const BASE = "https://animasu.love";
const TARGET_API = "https://kemonbali.bid/api/push-anime";
const STATE_API = "https://kemonbali.bid/api/db-state";
const LOG_API = "https://kemonbali.bid/api/sync-log";
const SYNC_KEY = "kemonbali-secret-anime-sync-2026";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const HEADERS = { "User-Agent": UA, "Accept": "text/html,application/json,application/xml,*/*", "Accept-Language": "id-ID,id;q=0.9,en;q=0.8" };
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
      await sleep(1000);
    } catch (e) { await sleep(1000); }
  }
  return "";
}
async function getJson(url, tries) {
  tries = tries || 3;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: HEADERS });
      if (r.ok) return await r.json();
      if (r.status === 400 || r.status === 404) return null;
      await sleep(900);
    } catch (e) { await sleep(900); }
  }
  return null;
}

// ---------- kartu arsip: poster, tipe, status, episode terakhir ----------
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
    if (p % 20 === 0) log(pathBase, "hal", p, "total:", map.size);
    if (added === 0 && cards.length > 0 && p > 3) break;
    await sleep(120);
  }
  return map;
}

// ---------- kategori REST: slug anime -> id ----------
async function scanCategories() {
  const bySlug = new Map();
  for (let p = 1; p <= 60; p++) {
    const arr = await getJson(BASE + "/wp-json/wp/v2/categories?per_page=100&page=" + p + "&_fields=id,slug,name,count");
    if (!Array.isArray(arr) || arr.length === 0) break;
    for (const c of arr) {
      if (!bySlug.has(c.slug)) bySlug.set(c.slug, { id: c.id, name: strip(c.name), count: c.count });
    }
    if (arr.length < 100) break;
    await sleep(150);
  }
  return bySlug;
}

// ---------- semua episode satu anime dari REST ----------
async function episodesOf(catId) {
  const out = [];
  for (let p = 1; p <= 5; p++) {
    const arr = await getJson(BASE + "/wp-json/wp/v2/posts?categories=" + catId + "&per_page=100&page=" + p + "&orderby=date&order=asc&_fields=id,slug,title");
    if (!Array.isArray(arr) || arr.length === 0) break;
    for (const po of arr) {
      if (!po || !po.slug) continue;
      if (!/^nonton-/.test(po.slug)) continue;
      out.push({ slug: po.slug, title: strip(po.title && po.title.rendered) });
    }
    if (arr.length < 100) break;
    await sleep(80);
  }
  return out;
}

function epNum(slug) {
  const m = slug.match(/-episode-([0-9]+(?:\.[0-9]+)?)$/);
  return m ? m[1] : "";
}
function epLabel(slug, rawTitle) {
  const n = epNum(slug);
  if (n) return "Episode " + n;
  const t = String(rawTitle || "").replace(/^Nonton\s+/i, "").replace(/\s*Sub\s*Indo\s*$/i, "").trim();
  return t || slug.replace(/^nonton-/, "").replace(/-/g, " ");
}
function titleFromSlug(slug) {
  return slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).trim();
}

async function pool(items, size, fn) {
  let i = 0;
  const workers = [];
  for (let w = 0; w < size; w++) {
    workers.push((async () => {
      while (i < items.length) {
        const idx = i++;
        await fn(items[idx], idx);
      }
    })());
  }
  await Promise.all(workers);
}

// ---------- tanya DB: anime mana yang sudah ada & berapa episodenya ----------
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
      if (!r.ok) { log("db-state gagal", r.status); continue; }
      const j = await r.json();
      for (const row of j.rows || []) map.set(row.slug, row);
    } catch (e) { log("db-state err", String(e).slice(0, 60)); }
  }
  return map;
}

async function push(payload) {
  const r = await fetch(TARGET_API, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + SYNC_KEY },
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw new Error("push gagal " + r.status + " " + (await r.text()).slice(0, 200));
  return r.json();
}

async function main() {
  const started = Date.now();
  const pruneTs = new Date(started).toISOString().slice(0, 19).replace("T", " ");
  const ONGOING_PAGES = parseInt(process.env.ONGOING_PAGES || "30", 10);
  const DONE_PAGES = parseInt(process.env.DONE_PAGES || "500", 10);
  const MAX_ANIME = parseInt(process.env.MAX_ANIME || "5200", 10);
  const FORCE = process.env.FORCE === "1";
  const report = { ok: false, catalog: 0, animes: 0, episodes: 0, skipped: 0, detailFails: 0, watchFails: 0, sample: "", error: "" };

  try {
    const ongoing = await scanArchive("/anime-sedang-tayang-terbaru/", "Ongoing", ONGOING_PAGES);
    log("arsip sedang tayang:", ongoing.size);
    const done = await scanArchive("/selesai-tayang/", "Completed", DONE_PAGES);
    log("arsip selesai tayang:", done.size);

    const catalog = new Map();
    for (const [k, v] of ongoing) catalog.set(k, v);
    for (const [k, v] of done) if (!catalog.has(k)) catalog.set(k, v);
    report.catalog = catalog.size;
    if (catalog.size === 0) throw new Error("Katalog animasu tidak terbaca");

    const cats = await scanCategories();
    log("kategori REST:", cats.size);

    const slugs = [...catalog.keys()].slice(0, MAX_ANIME);
    const state = await dbState(slugs);
    log("sudah ada di DB:", state.size);
    const animes = [];
    const episodes = [];
    let doneCount = 0, noCat = 0;

    await pool(slugs, 8, async (slug, idx) => {
      const c = catalog.get(slug);
      const cat = cats.get(slug);
      const known = state.get(slug);
      const latest = c.latest_episode || "";

      animes.push({
        slug,
        sort_rank: idx,
        title: c.title || (cat && cat.name) || titleFromSlug(slug),
        poster: c.poster || "",
        type: c.type || "TV",
        status: c.status || "Ongoing",
        latest_episode: latest,
        synopsis: "",
        rating: "",
        genres: "",
      });

      // skip kalau sudah lengkap dan episode terakhir tidak berubah (hemat kuota tulis D1)
      if (known && !FORCE && Number(known.n_eps || 0) > 0 && String(known.latest_episode || "") === String(latest)) {
        report.skipped++;
        doneCount++;
        if (doneCount % 200 === 0) log("proses", doneCount + "/" + slugs.length, "episode baru:", episodes.length);
        return;
      }

      let eps = [];
      if (cat && cat.id) {
        eps = await episodesOf(cat.id);
      } else {
        noCat++;
      }
      for (const e of eps) {
        episodes.push({
          anime_slug: slug,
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
      doneCount++;
      if (doneCount % 100 === 0) log("proses", doneCount + "/" + slugs.length, "episode:", episodes.length);
    });

    report.animes = animes.length;
    report.episodes = episodes.length;
    log("kategori tidak ditemukan:", noCat, "| anime:", animes.length, "| episode:", episodes.length);

    // push anime (upsert hanya menulis bila berubah)
    for (let i = 0; i < animes.length; i += 60) {
      await push({ animes: animes.slice(i, i + 60), episodes: [] });
      if (i % 600 === 0) log("push anime", i);
    }
    for (let i = 0; i < episodes.length; i += 100) {
      await push({ animes: [], episodes: episodes.slice(i, i + 100) });
      if (i % 2000 === 0) log("push episode", i);
    }
    log("push episode selesai:", episodes.length);

    // prune terpisah: hapus anime lama yang sudah tidak ada di sumber
    try {
      const rp = await fetch(TARGET_API, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + SYNC_KEY }, body: JSON.stringify({ animes: [], episodes: [], prune_ts: pruneTs }) });
      log("prune:", rp.status, await rp.text());
    } catch (e) { log("prune gagal", String(e)); }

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
