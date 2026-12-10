// Sonda: nájde katalógy Billy a zistí počet strán ich PDF. Len číta a vypisuje do logu, nič neukladá a nič nestojí.
import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";
const dec = (raw) => raw.replace(/\\u002F/gi, "/").replace(/\\u003C/gi, "<").replace(/\\u003E/gi, ">").replace(/\\u0026/gi, "&");
const get = async (url) => { const r = await fetch(url, { headers: { "user-agent": UA, "accept-language": "sk-SK,sk;q=0.9" }, signal: AbortSignal.timeout(60_000) }); return { status: r.status, text: dec(await r.text()) }; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const main = await get("https://www.billa.sk/letaky-a-akcie");
const slugs = [...new Set([...main.text.matchAll(/katalog-[a-z0-9-]+/g)].map((m) => m[0]))];
console.log("sluhy katalógov na stránke:", slugs.join(", "));
const urls = [
  "https://www.billa.sk/letaky-a-akcie/katalog",
  ...slugs.map((s) => `https://www.billa.sk/letaky-a-akcie/katalog?tab=${s}`),
  ...slugs.map((s) => `https://www.billa.sk/letaky-a-akcie/${s}`),
];
const pdfs = new Map();
for (const u of urls) {
  try {
    const { status, text } = await get(u);
    const found = [...new Set([...text.matchAll(/https:\/\/view\.publitas\.com\/[^"'\s<>\\]+?\.pdf/g)].map((m) => m[0]))];
    const validity = [...text.matchAll(/Akciov[^<"]{0,20}ponuka plat[^<"]{0,60}/gi)].map((m) => m[0]).slice(0, 3);
    console.log(`${u} -> HTTP ${status}, PDF: ${found.length}, ${validity.join(" | ")}`);
    for (const f of found) if (!pdfs.has(f)) pdfs.set(f, u);
  } catch (err) { console.log(`${u} -> chyba: ${err.message}`); }
  await sleep(1500);
}
const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "bk-"));
for (const [pdf, from] of pdfs) {
  try {
    const res = await fetch(pdf, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(120_000) });
    const file = path.join(tmp, "x.pdf");
    await fs.writeFile(file, Buffer.from(await res.arrayBuffer()));
    const info = execFileSync("pdfinfo", [file]).toString();
    console.log(`PDF ${pdf} (z ${from}): strán ${info.match(/Pages:\s+(\d+)/)?.[1]}, veľkosť ${(await fs.stat(file)).size} B`);
  } catch (err) { console.log(`PDF ${pdf}: chyba ${err.message}`); }
}
