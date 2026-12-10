// Sonda pred krížovou kontrolou: uloží ukážku HTML zo stránok KdeJeAkcia.sk, aby sa podľa nej dal napísať parser.
// Ničoho sa nedotýka v dátach. Stiahne len 2 stránky (s pauzou), čo je ako keby ich otvoril človek.
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "probe");
const UA = "SetriCheck/1.0 (kontrola vlastných dát; peter@setri.me)";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pages = [
  ["kdejeakcia-lidl-1.html", "https://kdejeakcia.sk/akcie?shop=lidl"],
  ["kdejeakcia-lidl-2.html", "https://kdejeakcia.sk/akcie?shop=lidl&page=2"],
];

await fs.mkdir(OUT, { recursive: true });
for (const [file, url] of pages) {
  try {
    const res = await fetch(url, { headers: { "user-agent": UA, accept: "text/html" }, signal: AbortSignal.timeout(30_000) });
    const html = await res.text();
    const links = [...html.matchAll(/href="([^"]*(?:page|strana|p=)[^"]*)"/gi)].map((m) => m[1]).slice(0, 15);
    const info = `<!-- ${url} HTTP ${res.status}, ${html.length} znakov; odkazy na strany: ${JSON.stringify(links)} -->\n`;
    await fs.writeFile(path.join(OUT, file), info + html.slice(0, 80_000));
    console.log(`${url} -> HTTP ${res.status}, ${html.length} znakov`);
  } catch (err) {
    console.log(`${url} -> chyba: ${err.message}`);
    await fs.writeFile(path.join(OUT, file), `<!-- ${url} chyba: ${err.message} -->\n`);
  }
  await sleep(3000);
}
