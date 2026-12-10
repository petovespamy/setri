// Billa katalógy (Vianočné pečenie, Vianočné darčeky, BILLA Premium…): platia popri týždennom letáku, často týždne.
// Na stránke billa.sk/letaky-a-akcie sú ako dlaždice s odkazom /katalog-… a platnosťou v texte; PDF je na stránke katalógu.
// Ukladajú sa ako samostatný „obchod“ billa-katalog (staré verzie appky ho ignorujú), appka ho zobrazí pod Billou.
import { fetchRetry } from "../utils.mjs";

const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";
const BASE = "https://www.billa.sk";

async function getHtml(url) {
  const res = await fetchRetry(url, { headers: { "user-agent": USER_AGENT, "accept-language": "sk-SK,sk;q=0.9" } });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const raw = await res.text();
  return raw.replace(/\\u002F/gi, "/").replace(/\\u003C/gi, "<").replace(/\\u003E/gi, ">").replace(/\\u0026/gi, "&");
}

const pad = (n) => String(n).padStart(2, "0");

/** „platný od 9. 12. do 31. 12.“ -> { validFrom, validTo } (rok sa dopočíta z dnešného dňa). */
export function parseValidity(label, now = new Date()) {
  const m = label.match(/od\s+(\d{1,2})\.\s*(\d{1,2})\.(?:\s*(\d{4}))?\s+do\s+(\d{1,2})\.\s*(\d{1,2})\.(?:\s*(\d{4}))?/i);
  if (!m) return null;
  const [fd, fm, fy, td, tm, ty] = [m[1], m[2], m[3], m[4], m[5], m[6]].map((v) => (v === undefined ? undefined : Number(v)));
  const year = now.getFullYear();
  let toYear = ty ?? year;
  let fromYear = fy ?? toYear;
  if (!fy && fm > tm) fromYear = toYear - 1;               // napr. 20. 12. – 10. 1. (leták cez prelom roka)
  if (!ty && !fy && fm > tm && now.getMonth() + 1 >= 6) { fromYear = year; toYear = year + 1; }
  return { validFrom: `${fromYear}-${pad(fm)}-${pad(fd)}`, validTo: `${toYear}-${pad(tm)}-${pad(td)}` };
}

export default {
  id: "billa-katalog",
  name: "Billa katalógy",

  async discover() {
    let main;
    try {
      main = await getHtml(`${BASE}/letaky-a-akcie`);
    } catch (err) {
      console.warn(`  [billa-katalog] ${err.message}`);
      return [];
    }
    const teasers = new Map();
    for (const m of main.matchAll(/<a href="(\/katalog[^"?#]*)"[^>]*aria-label="Otvoriť ([^"]*)"/g)) teasers.set(m[1], m[2]);
    const out = [];
    for (const [href, label] of teasers) {
      const validity = parseValidity(label);
      if (!validity) { console.warn(`  [billa-katalog] ${href}: nerozumiem platnosti „${label}“`); continue; }
      try {
        const html = await getHtml(`${BASE}${href}`);
        const pdf = html.match(/https:\/\/view\.publitas\.com\/[^"'\s<>\\]+?\.pdf[^"'\s<>\\]*/)?.[0];
        if (!pdf) continue;
        out.push({ pdfUrl: pdf, slug: href.replace(/^\/katalog-?/, "").replace(/[^a-z0-9-]/gi, "") || "katalog", preferHint: true, ...validity });
      } catch (err) {
        console.warn(`  [billa-katalog] ${href}: ${err.message}`);
      }
    }
    return out;
  },
};
