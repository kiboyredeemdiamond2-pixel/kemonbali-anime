const LOG_API = "https://kemonbali.bid/api/sync-log";
const KEY = "kemonbali-secret-anime-sync-2026";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const H = { "User-Agent": UA, "Accept": "*/*", "Accept-Language": "id-ID,id;q=0.9" };
const ID = 242351;
const tests = [
  ["ajax root", "https://animasu.love/wp-admin/admin-ajax.php"],
  ["ajax getplayer", "https://animasu.love/wp-admin/admin-ajax.php?action=get_player&id=" + ID],
  ["ajax mirror", "https://animasu.love/wp-admin/admin-ajax.php?action=get_mirror&id=" + ID],
  ["ajax episode", "https://animasu.love/wp-admin/admin-ajax.php?action=get_episode&id=" + ID],
  ["ajax post", "https://animasu.love/wp-admin/admin-ajax.php?action=get_post&id=" + ID],
  ["wp-json root", "https://animasu.love/wp-json/"],
  ["rest posts id", "https://animasu.love/wp-json/wp/v2/posts/" + ID],
];
async function main() {
  const out = [];
  for (const [n, u] of tests) {
    try {
      const r = await fetch(u, { headers: H });
      const t = await r.text();
      out.push({ n, s: r.status, b: t.length, player: /blogger\.com\/video|vidhide|yourupload|mega\.nz|abyssplayer/.test(t), head: t.slice(0, 80).replace(/\s+/g, " ") });
    } catch (e) { out.push({ n, err: String(e.message).slice(0, 40) }); }
    await new Promise((r) => setTimeout(r, 700));
  }
  console.log(JSON.stringify(out));
  await fetch(LOG_API, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + KEY }, body: JSON.stringify({ ok: false, catalog: 0, animes: 0, episodes: 0, error: "AJAXPROBE " + JSON.stringify(out), sample: "probe" }) });
}
main();
