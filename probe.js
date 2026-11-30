// Probe akses animasu dari GitHub runner
const LOG_API = "https://kemonbali.bid/api/sync-log";
const KEY = "kemonbali-secret-anime-sync-2026";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const FULL = {
  "User-Agent": UA,
  "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
  "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
  "Accept-Encoding": "gzip, deflate, br",
  "Upgrade-Insecure-Requests": "1",
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Site": "none",
  "Sec-Fetch-User": "?1",
  "Cache-Control": "max-age=0",
  "sec-ch-ua": '"Chromium";v="131", "Not_A Brand";v="24"',
  "sec-ch-ua-mobile": "?0",
  "sec-ch-ua-platform": '"Windows"',
};

const tests = [
  ["detail polos", "https://animasu.love/anime/kanata-kara/", {}],
  ["detail header penuh", "https://animasu.love/anime/kanata-kara/", FULL],
  ["detail referer", "https://animasu.love/anime/kanata-kara/", { "User-Agent": UA, "Referer": "https://animasu.love/pencarian/?urutan=update" }],
  ["detail anime lain", "https://animasu.love/anime/one-piece/", { "User-Agent": UA }],
  ["nonton", "https://animasu.love/nonton-kanata-kara-episode-1/", { "User-Agent": UA }],
  ["wp-json posts", "https://animasu.love/wp-json/wp/v2/posts?per_page=1", { "User-Agent": UA }],
  ["wp-json anime", "https://animasu.love/wp-json/wp/v2/anime?per_page=1", { "User-Agent": UA }],
  ["pencarian page2", "https://animasu.love/pencarian/page/2/?urutan=update", { "User-Agent": UA }],
  ["pencarian page2 alt", "https://animasu.love/pencarian/?urutan=update&page=2", { "User-Agent": UA }],
  ["search s=", "https://animasu.love/?s=kanata", { "User-Agent": UA }],
  ["genre page", "https://animasu.love/genre/action/", { "User-Agent": UA }],
  ["sedang tayang", "https://animasu.love/anime-sedang-tayang-terbaru/", { "User-Agent": UA }],
];

async function main() {
  const results = [];
  for (const [name, url, headers] of tests) {
    try {
      const r = await fetch(url, { headers, redirect: "follow" });
      const t = await r.text();
      const eps = (t.match(/nonton-[a-z0-9-]+\/"/g) || []).length;
      results.push({ name, status: r.status, bytes: t.length, epLinks: eps, title: (t.match(/<title>([^<]*)<\/title>/) || [])[1] || "" });
    } catch (e) {
      results.push({ name, error: String(e.message || e) });
    }
    await sleep(3000);
  }
  console.log(JSON.stringify(results, null, 1));
  await fetch(LOG_API, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + KEY },
    body: JSON.stringify({ ok: false, catalog: 0, animes: 0, episodes: 0, error: "PROBE " + JSON.stringify(results), sample: "probe" }),
  });
}
main();
