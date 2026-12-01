// Crawl katalog Samehadaku v2 -> D1 lewat /api/push-anime
const BASE = "https://v2.samehadaku.how";
const PUSH = "https://kemonbali.bid/api/push-anime";
const KEY = "kemonbali-secret-anime-sync-2026";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const H = { "User-Agent": UA, "Accept": "text/html,application/xml,*/*", "Accept-Language": "id-ID,id;q=0.9,en;q=0.8" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const LIMIT = parseInt(process.env.MAX_ANIME || "0", 10) || 1e9;
const CONC = parseInt(process.env.CONC || "4", 10);

function dec(s) {
  return String(s || "")
    .replace(/&#0?39;/g, "'").replace(/&#8217;/g, "'").replace(/&#8211;/g, "-").replace(/&#8212;/g, "-")
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d));
}
const strip = (s) => dec(String(s || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

async function getText(url, tries = 4) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: H, redirect: "follow" });
      if (process.env.DEBUG) log("GET", r.status, url.slice(0, 90));
      if (r.status === 429 || r.status >= 500) { await sleep(2500 * (i + 1)); continue; }
      if (!r.ok) { if (process.env.DEBUG) { const b = await r.text(); log("BODY", b.slice(0, 200).replace(/\s+/g, " ")); } return ""; }
      const t = await r.text();
      if (process.env.DEBUG) log("LEN", t.length, (t.match(/<title>([^<]*)<\/title>/)||[])[1]);
      if (t.indexOf("Just a moment") > -1) { await sleep(4000 * (i + 1)); continue; }
      return t;
    } catch (e) { await sleep(1500 * (i + 1)); }
  }
  return "";
}

function parseAnime(slug, html) {
  const ogTitle = (html.match(/<meta property="og:title" content="([^"]*)"/) || [])[1] || "";
  const h1 = (html.match(/<h1[^>]*itemprop="headline"[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || "";
  const title = strip(ogTitle.replace(/\s*-\s*Samehadaku\s*$/i, "")) || strip(h1).replace(/\s+Sub Indo\s*$/i, "") || slug;
  const poster = dec((html.match(/<meta property="og:image" content="([^"]*)"/) || [])[1] || "");
  const rating = (html.match(/text-gray-900 dark:text-white font-extrabold">\s*([0-9.]+)\s*</) || [])[1] || "";
  const votes = (html.match(/\/\s*([0-9][0-9,]*)\s*<\/span>/) || [])[1] || "";

  const info = {};
  const rowsRe = /w-28 shrink-0 font-medium">\s*([^<]+?)\s*<\/span>\s*<span class="[^"]*font-semibold[^"]*">\s*([^<]*?)\s*<\/span>/g;
  let m;
  while ((m = rowsRe.exec(html))) info[strip(m[1]).toLowerCase()] = strip(m[2]);

  const genres = [];
  const gRe = /href="https:\/\/v2\.samehadaku\.how\/genre\/[^"]+\/"[^>]*>\s*([^<]+?)\s*<\/a>/g;
  while ((m = gRe.exec(html))) { const g = strip(m[1]); if (g && genres.indexOf(g) < 0) genres.push(g); }

  let synopsis = "";
  const s0 = html.indexOf("entry-content-single");
  const s1 = html.indexOf("Detail Anime");
  if (s0 > -1 && s1 > s0) {
    const box = html.slice(s0, s1);
    const parts = [];
    const pRe = /dir="auto">([\s\S]*?)<\/div>/g;
    while ((m = pRe.exec(box))) { const p = strip(m[1]); if (p.length > 1) parts.push(p); }
    synopsis = parts.join("\n\n").slice(0, 6000);
  }
  if (!synopsis) synopsis = strip((html.match(/<meta property="og:description" content="([^"]*)"/) || [])[1] || "").replace(/\.\.\.$/, "");

  const eps = [];
  const seen = new Set();
  const eRe = /href="https:\/\/v2\.samehadaku\.how\/([a-z0-9%\-._]+?-episode-([0-9]+(?:\.[0-9]+)?))\/"/g;
  while ((m = eRe.exec(html))) {
    const epSlug = m[1], num = m[2];
    if (seen.has(epSlug)) continue;
    seen.add(epSlug);
    const tail = html.slice(m.index, m.index + 900);
    const dm = tail.match(/text-\[11px\][^>]*>\s*([0-9]{1,2}\s+[A-Za-z]+\s+[0-9]{4})\s*</);
    const ts = dm ? Math.floor(Date.parse(dm[1]) / 1000) : 0;
    eps.push({ slug: epSlug, n: num, ts: isFinite(ts) ? ts : 0 });
  }
  eps.sort((a, b) => parseFloat(a.n) - parseFloat(b.n));

  const alt = [];
  if (info["japanese"]) alt.push("Japanese: " + info["japanese"]);
  if (info["synonyms"]) alt.push("Synonyms: " + info["synonyms"]);
  if (info["english"]) alt.push("English: " + info["english"]);

  return {
    anime: {
      slug, title, poster,
      type: info["type"] || "TV",
      status: info["status"] || "Ongoing",
      latest_episode: eps.length ? eps[eps.length - 1].n : "",
      synopsis, rating, votes,
      genres: genres.join(", "),
      duration: info["duration"] || "",
      season: info["season"] || "",
      studio: info["studio"] || "",
      producers: info["producers"] || "",
      released: info["released"] || "",
      source: info["source"] || "",
      alt_titles: alt.join(" \u00b7 "),
    },
    episodes: eps.map((e) => ({
      anime_slug: slug,
      episode_number: e.n,
      episode_title: title + " Episode " + e.n,
      episode_slug: e.slug,
      stream_url: "",
      servers_json: "[]",
      release_time: e.ts ? String(e.ts) : "",
    })),
  };
}

async function push(payload) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(PUSH, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + KEY }, body: JSON.stringify(payload) });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.success) return j;
      log("push fail", r.status, JSON.stringify(j).slice(0, 160));
    } catch (e) { log("push err", String(e).slice(0, 120)); }
    await sleep(1500 * (i + 1));
  }
  return null;
}

const idx = await getText(BASE + "/wp-sitemap-posts-anime-1.xml", 5);
const slugs = [];
const re = /<loc>https:\/\/v2\.samehadaku\.how\/anime\/([^<]+?)<\/loc>/g;
let mm;
while ((mm = re.exec(idx))) slugs.push(decodeURIComponent(mm[1].replace(/\/$/, "")));
log("sitemap anime:", slugs.length, "html=" + idx.length);
if (!slugs.length) process.exit(1);

const list = slugs.slice(0, LIMIT);
let done = 0, aOk = 0, eOk = 0, fail = 0;
let bufA = [], bufE = [];

async function flush(force) {
  if (!bufA.length) return;
  if (!force && bufA.length < 8) return;
  const r = await push({ animes: bufA, episodes: bufE });
  if (r) { aOk += bufA.length; eOk += bufE.length; }
  bufA = []; bufE = [];
}

async function work(slug) {
  const html = await getText(BASE + "/anime/" + encodeURIComponent(slug) + "/", 3);
  done++;
  if (!html) { fail++; log("gagal", slug); return; }
  const p = parseAnime(slug, html);
  bufA.push(p.anime); bufE.push(...p.episodes);
  await flush(false);
  if (done % 25 === 0) log("progress", done + "/" + list.length, "anime=" + aOk, "ep=" + eOk, "gagal=" + fail);
}

const queue = list.slice();
await Promise.all(Array.from({ length: CONC }, async () => {
  while (queue.length) {
    const slug = queue.shift();
    try { await work(slug); } catch (e) { fail++; log("err", slug, String(e).slice(0, 100)); }
    await sleep(120);
  }
}));
await flush(true);
log("SELESAI", "anime=" + aOk, "episode=" + eOk, "gagal=" + fail, "dari=" + list.length);
