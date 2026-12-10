// Nezávislá krížová kontrola: sedia ponuky v našich dátach s ponukami z KdeJeAkcia.sk?
//  - Bez AI, nič nestojí. Ničoho sa nedotýka v dátach, len číta.
//  - Vyberie náhodné ponuky z aktuálnych letákov, zistí im kategóriu a porovná ich s JSON API
//    (https://kdejeakcia.sk/llms.txt). Porovnáva sa len s letákmi, ktoré máme (rovnaký obchod a platnosť),
//    takže katalógy, ktoré nečítame, falošný poplach nespôsobia.
//  - Pri Cloudflare výzve kategóriu preskočí (nič neobchádza) a skúsi znova ďalší deň.
//  - E-mail (úloha na GitHube) príde len pri odchýlkach nad prahom. Spustenie: node scraper/src/crossCheck.mjs [--dry]
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const DATA = path.join(ROOT, "data");
const UA = "SetriCheck/1.0 (kontrola vlastných dát; peter@setri.me)";
const SAMPLE = 40;          // koľko našich ponúk sa vyberie
const MAX_SLUGS = 12;       // koľko kategórií sa stiahne (každá = 1 požiadavka)
const PAUSE_MS = 3000;
const dry = process.argv.includes("--dry");
const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Bratislava" }).format(new Date());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const plain = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const tokens = (s) => plain(s).replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((t) => t.length >= 3 && !/^\d+$/.test(t));
const slugOf = (s) => plain(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const pick = (list, n) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };

// ---------- naše dáta ----------
const index = JSON.parse(await fs.readFile(path.join(DATA, "index.json"), "utf8"));
const current = index.leaflets.filter((l) => l.validFrom <= today && today <= l.validTo);
const ours = []; // { store, validFrom, validTo, n, p, d, k }
for (const l of current) {
  const file = JSON.parse(await fs.readFile(path.join(DATA, l.file), "utf8"));
  for (const d of file.deals) if (typeof d.p === "number") ours.push({ store: l.store, validFrom: l.validFrom, validTo: l.validTo, ...d });
}
const stores = new Set(current.map((l) => l.store));
console.log(`Naše aktuálne letáky: ${current.length}, ponúk s cenou: ${ours.length}`);

// ---------- KdeJeAkcia API ----------
let challenged = 0;
const cache = new Map();
async function fetchCategory(slug) {
  if (cache.has(slug)) return cache.get(slug);
  let result = null;
  try {
    const res = await fetch(`https://kdejeakcia.sk/api/products/${slug}`, { headers: { "user-agent": UA, accept: "application/json" }, signal: AbortSignal.timeout(30_000) });
    const type = res.headers.get("content-type") || "";
    if (res.status === 403 || !type.includes("json")) { if (res.status === 403) challenged++; }
    else { const body = await res.json(); if (body.success && Array.isArray(body.offers)) result = body.offers; }
  } catch (err) { console.log(`  ${slug}: ${err.message}`); }
  cache.set(slug, result);
  await sleep(PAUSE_MS);
  return result;
}

// ---------- zoznam kategórií (z ich sitemapy) ----------
const known = new Set();
try {
  const res = await fetch("https://kdejeakcia.sk/sitemap.xml", { headers: { "user-agent": UA }, signal: AbortSignal.timeout(30_000) });
  const xml = res.ok ? await res.text() : "";
  if (!res.ok) console.log(`sitemap: HTTP ${res.status}`);
  for (const m of xml.matchAll(/kdejeakcia\.sk\/kde-(?:je|su)-([a-z0-9-]+)-v-akcii/g)) known.add(m[1]);
} catch (err) { console.log(`sitemap: ${err.message}`); }
console.log(`Kategórií v sitemape: ${known.size}`);
await sleep(PAUSE_MS);

// ---------- vzorka a porovnanie ----------
const slugCandidates = (d) => {
  // Bez sitemapy (napr. Cloudflare výzva) sa skúšajú prvé kľúčové slová ponuky ako názvy kategórií.
  if (!known.size) return [...new Set((d.k ?? []).slice(0, 3).map(slugOf).filter((x) => x.length >= 3))];
  const words = [...tokens(d.n), ...(d.k ?? []).flatMap(tokens)];
  const out = [];
  for (const w of words) {
    for (const slug of known) {
      const base = slug.split("-")[0];
      if (slug === w || (w.length >= 5 && base.length >= 5 && (base.startsWith(w.slice(0, -1)) || w.startsWith(base.slice(0, -1))))) { if (!out.includes(slug)) out.push(slug); }
    }
  }
  return out.slice(0, 2);
};
const sample = pick(ours.filter((d) => slugCandidates(d).length), SAMPLE);
const slugs = [];
for (const d of sample) for (const s of slugCandidates(d)) if (!slugs.includes(s) && slugs.length < MAX_SLUGS) slugs.push(s);

const shopOf = (o) => (o.shop === "coop-jednota" ? "coop" : o.shop);
const inOurLeaflet = (o) => current.some((l) => l.store === shopOf(o) && o.validFrom <= l.validTo && o.validTo >= l.validFrom && o.validTo <= l.validTo && o.validFrom >= l.validFrom);
const similar = (a, b) => {
  const ta = new Set(tokens(a)), tb = tokens(b);
  if (!ta.size || !tb.length) return false;
  const hit = tb.filter((t) => ta.has(t)).length;
  return hit >= Math.max(1, Math.ceil(Math.min(ta.size, tb.length) * 0.6));
};

const report = { compared: 0, ok: 0, wrongPrice: [], missingInSource: [], missingOurs: [], skippedSlugs: [], categoriesRead: 0 };
const seenOurs = new Set();
for (const slug of slugs) {
  if (challenged >= 3) { console.log("Cloudflare výzva pri 3 kategóriách, končím (nič neobchádzam, skúsi sa znova zajtra)."); break; }
  const offers = await fetchCategory(slug);
  if (!offers) { report.skippedSlugs.push(slug); continue; }
  report.categoriesRead++;
  const relevant = offers.filter((o) => stores.has(shopOf(o)) && inOurLeaflet(o));
  const mine = ours.filter((d) => relevant.some((o) => similar(`${d.n} ${d.d ?? ""}`, o.name)) || slugCandidates(d).includes(slug));
  // 1) Naša ponuka -> ich ponuky
  for (const d of mine) {
    const key = `${d.store}|${d.n}|${d.p}|${d.validFrom}`;
    if (seenOurs.has(key)) continue;
    const theirs = relevant.filter((o) => shopOf(o) === d.store && similar(`${d.n} ${d.d ?? ""}`, o.name));
    if (!theirs.length) continue;           // neviem ju spárovať, nehlásim
    seenOurs.add(key);
    report.compared++;
    if (theirs.some((o) => Math.abs(o.price - d.p) < 0.005)) { report.ok++; continue; }
    // viac rôznych balení = nejasné párovanie, nehlásim; jedna zhoda = pravdepodobná chyba ceny
    const sameStoreSameName = mine.filter((m) => m.store === d.store && similar(m.n, theirs[0].name));
    if (theirs.length === 1 && sameStoreSameName.length === 1) report.wrongPrice.push(`${d.store}: ${d.n}${d.d ? ` (${d.d})` : ""}: u nás ${d.p} €, zdroj ${theirs[0].price} € (${theirs[0].validFrom} – ${theirs[0].validTo})`);
  }
  // 2) Ich ponuka -> naše (diery v pokrytí)
  for (const o of relevant) {
    const found = ours.some((d) => d.store === shopOf(o) && similar(`${d.n} ${d.d ?? ""}`, o.name));
    if (!found) report.missingOurs.push(`${shopOf(o)}: ${o.name} ${o.price} € (${o.validFrom} – ${o.validTo})`);
  }
  console.log(`  ${slug}: ${offers.length} ponúk u nich, ${relevant.length} z našich letákov`);
}

// ---------- výsledok ----------
const lines = [
  `Kategórií prečítaných: ${report.categoriesRead}, preskočených: ${report.skippedSlugs.length}${challenged ? ` (Cloudflare výzva: ${challenged})` : ""}`,
  `Porovnaných ponúk: ${report.compared}, zhodných: ${report.ok}`,
  `Iná cena (${report.wrongPrice.length}):`, ...report.wrongPrice.slice(0, 15).map((s) => `  - ${s}`),
  `U nás chýba (${report.missingOurs.length}):`, ...[...new Set(report.missingOurs)].slice(0, 20).map((s) => `  - ${s}`),
];
console.log(lines.join("\n"));

const tooManyWrong = report.wrongPrice.length >= 3 && report.wrongPrice.length >= report.compared * 0.1;
const tooManyMissing = new Set(report.missingOurs).size >= 5;
if ((tooManyWrong || tooManyMissing) && !dry) {
  const { GITHUB_TOKEN: token, GITHUB_REPOSITORY: repo } = process.env;
  if (!token || !repo) { console.log("(bez GitHubu) upozornenie sa neposiela"); process.exit(0); }
  const res = await fetch(`https://api.github.com/repos/${repo}/issues`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json" },
    body: JSON.stringify({ title: `Krížová kontrola ${today}: odchýlky od KdeJeAkcia`, body: `@${repo.split("/")[0]}\n\nZdroj: KdeJeAkcia.sk (len kontrola, dáta sa nemenia).\n\n${lines.join("\n")}` }),
    signal: AbortSignal.timeout(60_000),
  });
  console.log(res.ok ? "Upozornenie odoslané." : `Upozornenie sa nepodarilo poslať: HTTP ${res.status}`);
}
