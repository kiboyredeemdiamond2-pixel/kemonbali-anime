const LOG_API = "https://kemonbali.bid/api/sync-log";
const KEY = "kemonbali-secret-anime-sync-2026";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = [];
async function t(name, url, opts) {
  try {
    const r = await fetch(url, Object.assign({ headers: { "User-Agent": UA, "Accept": "*/*" } }, opts || {}));
    const txt = await r.text();
    out.push({ name, status: r.status, bytes: txt.length, sample: txt.slice(0, 150).replace(/\s+/g, " ") });
  } catch (e) { out.push({ name, error: String(e.message || e).slice(0, 70) }); }
  await sleep(1000);
}
async function main() {
  await t("samehadaku home", "https://samehadaku.email/");
  await t("otakudesu home", "https://otakudesu.cloud/");
  await t("anichin", "https://anichin.vip/");
  await t("anime-indo op", "https://anime-indo.org/");
  await t("kuramanime", "https://kuramanime.dad/");
  await t("sankavollerei", "https://sankavollerei.web.id/");
  await t("animasu api mirror", "https://api.animasu.love/");
  await t("vidhide api", "https://vidhidepro.com/");
  await t("blogger video", "https://www.blogger.com/video.g?token=test");
  console.log(JSON.stringify(out));
  await fetch(LOG_API, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + KEY }, body: JSON.stringify({ ok: false, catalog: 0, animes: 0, episodes: 0, error: "PROBE6 " + JSON.stringify(out), sample: "probe" }) });
}
main();
