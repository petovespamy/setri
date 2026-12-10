// Sonda: kde Billa zverejňuje ďalšie letáky (platné do 31. 12. a do 24. 12.)? Ničoho sa nedotýka v dátach.
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "probe");
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pages = [
  ["billa-letaky.txt", "https://www.billa.sk/letaky-a-akcie/letaky"],
  ["billa-akcie.txt", "https://www.billa.sk/letaky-a-akcie"],
  ["publitas-64070.txt", "https://view.publitas.com/64070"],
  ["publitas-feed.txt", "https://view.publitas.com/64070/atom.xml"],
];
await fs.mkdir(OUT, { recursive: true });
await fs.rm(path.join(OUT, "kdejeakcia-lidl-1.html"), { force: true });
for (const [file, url] of pages) {
  let out;
  try {
    const res = await fetch(url, { headers: { "user-agent": UA, "accept-language": "sk-SK,sk;q=0.9" }, signal: AbortSignal.timeout(30_000) });
    const raw = await res.text();
    const html = raw.replace(/\\u002F/gi, "/").replace(/\\u003C/gi, "<").replace(/\\u003E/gi, ">").replace(/\\u0026/gi, "&");
    const pubs = [...new Set([...html.matchAll(/https:\/\/view\.publitas\.com\/[^"'\s<>\\]+/g)].map((m) => m[0]))];
    const hints = [...html.matchAll(/(?:Akciov[^<"]{0,40}plat[^<"]{0,80}|platn[^<"]{0,100}31\.\s*12[^<"]{0,40}|katal[óo]g[^<"]{0,80}|n[áa]poj[^<"]{0,80})/gi)].map((m) => m[0]).slice(0, 40);
    out = `${url} HTTP ${res.status}, ${html.length} znakov\n--- publitas odkazy (${pubs.length}) ---\n${pubs.join("\n")}\n--- nápovedy ---\n${hints.join("\n")}\n--- začiatok ---\n${html.slice(0, 4000)}\n`;
    console.log(`${url} -> HTTP ${res.status}, publitas odkazov: ${pubs.length}`);
  } catch (err) {
    out = `${url} chyba: ${err.message}\n`;
    console.log(out.trim());
  }
  await fs.writeFile(path.join(OUT, file), out);
  await sleep(2000);
}
