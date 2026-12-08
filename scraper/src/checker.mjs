// Nezávislá náhodná kontrola: sedia ponuky v appke s letákom?
//  1. Vyberie náhodné strany aktuálnych (a už zverejnených budúcich) letákov a z nich pár ponúk, ktoré má appka.
//  2. Lacný model (Haiku) porovná ponuky s obrázkom strany.
//  3. Nezhody preverí silnejší model (Sonnet).
//  4. Len ak nezhodu potvrdí aj on, založí na GitHube úlohu (príde e-mail). Ponuky nikdy nemení.
// Mesačná útrata má tvrdý strop CHECK_CAP_USD. Spustenie: node scraper/src/checker.mjs [--test-mail]
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { AI_READ_MODEL, PROMPT_VERSION, toAppDeals } from "./aiReader.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const DATA = path.join(ROOT, "data");
const STATE = path.join(ROOT, "scraper", "checker_state.json");

const FIRST = { model: "claude-haiku-5-5", in: 0.1, out: 0.5 };   // USD za milión tokenov
const SECOND = { model: "claude-sonnet-5-5", in: 2, out: 10 };
const CAP = Number(process.env.CHECK_CAP_USD) || 0.9;
const PAGES_PER_RUN = 10;
const OFFERS_PER_PAGE = 3;
const MAX_TOKENS = 8000;
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";

const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Bratislava" }).format(new Date());
const readJson = async (file, fallback) => { try { return JSON.parse(await fs.readFile(file, "utf8")); } catch { return fallback; } };
const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const keyOfDeal = (d) => `${d.n.toLowerCase()}|${d.p ?? ""}`;

// ---------- upozornenie e-mailom (cez úlohu na GitHube) ----------
async function openIssue(title, body) {
  const { GITHUB_TOKEN: token, GITHUB_REPOSITORY: repo } = process.env;
  if (!token || !repo) { console.log(`(bez GitHubu) ${title}\n${body}`); return; }
  const res = await fetch(`https://api.github.com/repos/${repo}/issues`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json" },
    body: JSON.stringify({ title, body: `@${repo.split("/")[0]}\n\n${body}` }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`upozornenie sa nepodarilo poslať: HTTP ${res.status}`);
  console.log(`Upozornenie odoslané: ${title}`);
}

// ---------- rozpočet ----------
async function loadState() {
  const s = await readJson(STATE, {});
  const month = today.slice(0, 7);
  return s.month === month ? s : { month, spent: 0, capNotified: false };
}
const saveState = (s) => fs.writeFile(STATE, JSON.stringify(s, null, 2) + "\n");
const worstCost = (m) => (8000 * m.in + MAX_TOKENS * m.out) / 1e6;

class OverBudget extends Error {}

/** Jeden opakovaný pokus, keď model vráti nedokončenú odpoveď. */
async function ask(state, m, jpeg, prompt) {
  try {
    return await askOnce(state, m, jpeg, prompt);
  } catch (err) {
    if (err instanceof OverBudget) throw err;
    return askOnce(state, m, jpeg, prompt);
  }
}

async function askOnce(state, m, jpeg, prompt) {
  if (state.spent + worstCost(m) > CAP) throw new OverBudget();
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: m.model,
      max_tokens: MAX_TOKENS,
      messages: [{ role: "user", content: [
        { type: "image", source: { type: "base64", media_type: "image/jpeg", data: jpeg.toString("base64") } },
        { type: "text", text: prompt },
      ] }],
    }),
    signal: AbortSignal.timeout(180_000),
  });
  if (!res.ok) throw new Error(`API HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const body = await res.json();
  const u = body.usage ?? {};
  state.spent += (((u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0)) * m.in + (u.output_tokens ?? 0) * m.out) / 1e6;
  await saveState(state);
  const text = body.content?.map((c) => c.text ?? "").join("") ?? "";
  const json = text.slice(text.indexOf("["), text.lastIndexOf("]") + 1);
  if (!json.startsWith("[")) throw new Error(`neúplná odpoveď (${body.stop_reason})`);
  const list = JSON.parse(json);
  if (!Array.isArray(list)) throw new Error("odpoveď nie je pole");
  return list;
}

function prompt(offers, leaflet) {
  const rows = offers.map((d, i) => JSON.stringify({
    id: i + 1, nazov: d.n, balenie: d.d, cena: d.p, povodnaCena: d.o, zlavaPercent: d.x, podmienka: d.q,
    platiOd: d.vf ?? leaflet.validFrom, platiDo: d.vt ?? leaflet.validTo,
  })).join("\n");
  return `Na obrázku je jedna strana slovenského letáku. Nižšie sú ponuky, ktoré z tejto strany ukazuje mobilná aplikácia.
Pri každej najprv nájdi produkt na obrázku, sám prečítaj, čo je tam vytlačené, a až potom porovnaj.

${rows}

Chyba je len toto: iná cena alebo pôvodná cena; iný produkt alebo balenie; chýbajúca alebo vymyslená podmienka (karta, kupón, počet kusov); appka by ponuku ukazovala v deň, keď podľa jasne vytlačeného dátumu neplatí (v letáku začína NESKÔR než platiOd alebo končí SKÔR než platiDo); produkt na strane vôbec nie je.
Chyba NIE je: skrátený alebo inak usporiadaný text; chýbajúci nepodstatný detail; percento líšiace sa najviac o 2 body alebo dopočítané z cien; pri podmienke s počtom kusov nespomenutá karta či kupón; dátum, ktorý na strane nevidno; skorší začiatok alebo neskorší koniec v letáku než v appke. Ak si nie si istý, daj ok=true.
Odpovedz IBA JSON poľom, pre každé id jeden objekt: {"id":1,"ok":true} alebo {"id":2,"ok":false,"letak":"čo je naozaj v letáku","chyba":"čo nesedí"}.`;
}

const wrongOnes = (answer, offers) => answer
  .filter((a) => a && a.ok === false && offers[a.id - 1])
  .map((a) => ({ offer: offers[a.id - 1], flyer: String(a.letak ?? ""), why: String(a.chyba ?? "") }));

// ---------- letáky ----------
async function pdfOf(leaflet) {
  // COOP má v indexe adresu stránky, PDF treba dohľadať cez jeho sťahovač.
  if (leaflet.store === "coop") {
    const { default: coop } = await import("./stores/coop.mjs");
    const found = (await coop.fetchLeaflets()).find((l) => l.validFrom === leaflet.validFrom);
    return found?.pdf ?? null;
  }
  if (!/\.pdf(\?|$)|digitalcontent\.api\.tesco/i.test(leaflet.source ?? "")) return null; // obchod bez PDF letáku
  const res = await fetch(leaflet.source, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`PDF: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

/** Strany letáku s ponukami appky. Číslo strany sa zistí z cache scrapera (odtlačok obrázka strany). */
async function pagesOf(leaflet, cache, tmp) {
  const pdf = await pdfOf(leaflet);
  if (!pdf) return null;
  const dir = await fs.mkdtemp(path.join(tmp, `${leaflet.store}-`));
  await fs.writeFile(path.join(dir, "flyer.pdf"), pdf);
  execFileSync("pdftoppm", ["-jpeg", "-jpegopt", "quality=85", "-scale-to", "1568", path.join(dir, "flyer.pdf"), path.join(dir, "p")]);
  const files = (await fs.readdir(dir)).filter((f) => f.endsWith(".jpg")).sort();
  const model = process.env[`AI_READ_MODEL_${leaflet.store.toUpperCase()}`] || AI_READ_MODEL;
  const appDeals = new Map((await readJson(path.join(DATA, leaflet.file), { deals: [] })).deals.map((d) => [keyOfDeal(d), d]));
  const pages = [];
  for (const [i, f] of files.entries()) {
    const jpeg = await fs.readFile(path.join(dir, f));
    const hit = cache[crypto.createHash("sha256").update(`${model}|${PROMPT_VERSION}|`).update(jpeg).digest("hex").slice(0, 24)];
    if (!hit) continue;
    const raw = hit.d.map((e) => ({ name: e.n, detail: e.d, price: e.p, oldPrice: e.o, discountPercent: e.x, condition: e.q, from: e.f, to: e.t, page: i + 1 }));
    const offers = toAppDeals(raw, leaflet).deals.map((d) => appDeals.get(keyOfDeal(d))).filter((d) => d && (!d.vt || d.vt >= today));
    if (offers.length) pages.push({ leaflet, page: i + 1, jpeg, offers });
  }
  return pages;
}

async function main() {
  if (process.argv.includes("--test-mail")) {
    await openIssue("Kontrola ponúk: skúšobný e-mail", "Toto je skúška. Ak ti prišla mailom, upozornenia kontrolóra fungujú. Túto úlohu môžeš zavrieť.");
    return;
  }
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("Chýba ANTHROPIC_API_KEY.");
  const state = await loadState();
  const index = await readJson(path.join(DATA, "index.json"), { leaflets: [] });
  const cache = (await readJson(path.join(DATA, "ai_page_cache.json"), { entries: {} })).entries;
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "check-"));

  // Keď sa míňa rýchlejšie, než ubieha mesiac, skontroluje sa polovica strán.
  const [y, m, d] = today.split("-").map(Number);
  const fast = state.spent > CAP * (d / new Date(Date.UTC(y, m, 0)).getUTCDate());
  const wanted = fast ? PAGES_PER_RUN / 2 : PAGES_PER_RUN;

  // Z každého obchodu jeden náhodný leták.
  const perStore = new Map();
  for (const l of shuffle(index.leaflets.filter((l) => l.validTo >= today))) if (!perStore.has(l.store)) perStore.set(l.store, l);
  const queues = [];
  for (const l of shuffle([...perStore.values()])) {
    try {
      const pages = await pagesOf(l, cache, tmp);
      if (pages === null) continue;
      console.log(`[${l.store}] ${l.validFrom}: strán na kontrolu ${pages.length}`);
      if (pages.length) queues.push(shuffle(pages));
    } catch (err) {
      console.warn(`[${l.store}] leták sa nepodarilo pripraviť: ${err.message}`);
    }
  }
  const sample = [];
  while (sample.length < wanted && queues.some((q) => q.length)) {
    for (const q of queues) if (q.length && sample.length < wanted) sample.push(q.pop());
  }
  if (!sample.length) {
    await openIssue(`Kontrola ponúk nefunguje ${today}`, "Kontrolór nenašiel ani jednu stranu letáku na kontrolu. Treba ho opraviť.");
    return;
  }

  const confirmed = [];
  let checked = 0, suspicious = 0, failed = 0, overBudget = false;
  for (const p of sample) {
    const offers = shuffle(p.offers).slice(0, OFFERS_PER_PAGE);
    try {
      const first = wrongOnes(await ask(state, FIRST, p.jpeg, prompt(offers, p.leaflet)), offers);
      checked += offers.length;
      if (!first.length) continue;
      suspicious += first.length;
      // Silnejší model dostane len podozrivé ponuky a nevie, čo namietal prvý.
      const again = first.map((f) => f.offer);
      for (const w of wrongOnes(await ask(state, SECOND, p.jpeg, prompt(again, p.leaflet)), again)) confirmed.push({ ...w, page: p });
    } catch (err) {
      if (err instanceof OverBudget) { overBudget = true; break; }
      failed++;
      console.warn(`[${p.leaflet.store}] strana ${p.page}: ${err.message}`);
    }
  }
  await fs.rm(tmp, { recursive: true, force: true });

  const summary = `Skontrolované ponuky: ${checked}, podozrivé: ${suspicious}, potvrdené nezhody: ${confirmed.length}, zlyhané strany: ${failed}, tento mesiac minuté: ${state.spent.toFixed(3)} $ z ${CAP} $`;
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) await fs.appendFile(process.env.GITHUB_STEP_SUMMARY, summary + "\n");

  if (confirmed.length) {
    const rows = confirmed.map(({ offer, flyer, why, page }) => [
      `### ${page.leaflet.store}: ${offer.n}`,
      `- V appke: ${offer.p ?? "bez ceny"} €${offer.o ? ` (pôvodne ${offer.o} €)` : ""}${offer.q ? `, ${offer.q}` : ""}${offer.d ? `, ${offer.d}` : ""}`,
      `- V letáku: ${flyer}`,
      `- Nesedí: ${why}`,
      `- Leták ${page.leaflet.validFrom} – ${page.leaflet.validTo}, strana ${page.page}: ${page.leaflet.source}${page.leaflet.store === "coop" ? "" : `#page=${page.page}`}`,
    ].join("\n"));
    await openIssue(`Nesedí ponuka (${confirmed.length}) – ${today}`, rows.join("\n\n"));
  }
  if (overBudget && !state.capNotified) {
    await openIssue(`Kontrola ponúk: mesačný limit ${CAP} $ minutý`, "Kontrolór do konca mesiaca nič nekontroluje. Od 1. dňa ďalšieho mesiaca pokračuje sám.");
    state.capNotified = true;
    await saveState(state);
  }
  if (failed === sample.length) throw new Error("Nepodarilo sa skontrolovať ani jednu stranu.");
}

await main();
