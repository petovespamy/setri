// SKÚŠKA na pár stranách: AI prečíta len vybrané strany aktuálneho letáku jedného obchodu a ukáže, aké platnosti vyčítala.
// Nič sa neukladá do data/. Výsledok je v logu a v Summary behu.
//   AI_TEST_STORE=billa|lidl  [AI_TEST_PAGES=4,17,18]  [AI_TEST_MAX=10]  node scraper/src/aiPagesTest.mjs
import fs from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { readFlyerWithAI, toAppDeals } from "./aiReader.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const DATA = path.join(ROOT, "data");
const store = process.env.AI_TEST_STORE || "billa";
const MAX = Number(process.env.AI_TEST_MAX || 10);
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";

const index = JSON.parse(await fs.readFile(path.join(DATA, "index.json"), "utf8"));
const today = new Date().toISOString().slice(0, 10);
const mine = index.leaflets.filter((l) => l.store === store && l.source).sort((a, b) => a.validFrom.localeCompare(b.validFrom));
const leaflet = mine.find((l) => l.validFrom <= today && today <= l.validTo) ?? mine.at(-1);
if (!leaflet) throw new Error(`Leták obchodu ${store} sa nenašiel.`);
const res = await fetch(leaflet.source, { headers: { "user-agent": UA } });
if (!res.ok) throw new Error(`Stiahnutie PDF zlyhalo: HTTP ${res.status}`);
const pdf = Buffer.from(await res.arrayBuffer());

let pages = process.env.AI_TEST_PAGES ? process.env.AI_TEST_PAGES.split(",").map(Number) : null;
if (!pages) {
  // Strany s dátumami mimo hlavičky: rozsah dátumov, "platí/platnosť do", dni v týždni.
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "pg-"));
  const f = path.join(tmp, "a.pdf");
  await fs.writeFile(f, pdf);
  const txt = execFileSync("pdftotext", ["-layout", f, "-"], { encoding: "utf8", maxBuffer: 1 << 28 }).split("\f");
  const re = /\d{1,2}\.\s?\d{1,2}\.\s?[–-]\s?\d{1,2}\.\s?\d{1,2}\.|platnos[ťt]\s+do|plat[ií]\s+(od|do)\s+\d|\b(štvrtok|piatok|sobota|nedeľa)\b/i;
  pages = txt.map((t, i) => (re.test(t) ? i + 1 : 0)).filter(Boolean).slice(0, MAX);
}
console.log(`Leták ${store} ${leaflet.validFrom} až ${leaflet.validTo}, čítam strany: ${pages.join(", ")}`);
const read = await readFlyerWithAI(pdf, { pages });
const { deals } = toAppDeals(read.deals, leaflet);
const withV = deals.filter((d) => d.vf || d.vt);
const lines = [
  `## Skúška platností na stranách (${store} ${leaflet.validFrom} až ${leaflet.validTo})`,
  `Strany: ${pages.join(", ")}; zliav: ${deals.length}; s vlastnou platnosťou: ${withV.length}; tokeny ${read.usage.input}/${read.usage.output}; zlyhalo strán: ${read.failedPages}`,
  ``,
  `| produkt | cena | od | do |`,
  `|---|---|---|---|`,
  ...withV.slice(0, 80).map((d) => `| ${d.n} | ${d.p} | ${d.vf ?? ""} | ${d.vt ?? ""} |`),
];
console.log(lines.join("\n"));
if (process.env.GITHUB_STEP_SUMMARY) await fs.appendFile(process.env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n");
