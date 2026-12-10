// Sonda pred krížovou kontrolou: zavolá JSON API KdeJeAkcia.sk (uvedené v ich llms.txt) pre 3 kategórie
// a uloží odpovede, aby sa podľa nich dal napísať porovnávač. Ničoho sa nedotýka v dátach.
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "probe");
const UA = "SetriCheck/1.0 (kontrola vlastných dát; peter@setri.me)";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const slugs = ["mlieko", "maslo", "pivo"];

await fs.mkdir(OUT, { recursive: true });
for (const slug of slugs) {
  const url = `https://kdejeakcia.sk/api/products/${slug}`;
  try {
    const res = await fetch(url, { headers: { "user-agent": UA, accept: "application/json" }, signal: AbortSignal.timeout(30_000) });
    const text = await res.text();
    await fs.writeFile(path.join(OUT, `api-${slug}.json`), `// ${url} HTTP ${res.status}, ${text.length} znakov, ${res.headers.get("content-type")}\n${text.slice(0, 60_000)}`);
    console.log(`${url} -> HTTP ${res.status}, ${text.length} znakov`);
  } catch (err) {
    console.log(`${url} -> chyba: ${err.message}`);
    await fs.writeFile(path.join(OUT, `api-${slug}.json`), `// ${url} chyba: ${err.message}\n`);
  }
  await sleep(3000);
}
