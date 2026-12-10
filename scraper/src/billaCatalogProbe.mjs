// Sonda: stránky katalógov Billy (billa.sk/<slug>), odkazy na PDF a počet strán. Len číta a vypisuje do logu.
import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";
const dec = (raw) => raw.replace(/\\u002F/gi, "/").replace(/\\u003C/gi, "<").replace(/\\u003E/gi, ">").replace(/\\u0026/gi, "&");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = async (url) => { const r = await fetch(url, { headers: { "user-agent": UA, "accept-language": "sk-SK,sk;q=0.9" }, signal: AbortSignal.timeout(60_000) }); return { status: r.status, text: dec(await r.text()) }; };

const main = await get("https://www.billa.sk/letaky-a-akcie");
const teasers = [...main.text.matchAll(/<a href="(\/katalog[^"]*)"[^>]*aria-label="Otvoriť ([^"]*)"/g)].map((m) => ({ href: m[1], label: m[2] }));
console.log(`teasery katalógov: ${teasers.length}`);
teasers.forEach((t) => console.log(`  ${t.href} | ${t.label}`));
const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "bk-"));
for (const t of teasers.slice(0, 4)) {
  const { status, text } = await get(`https://www.billa.sk${t.href}`);
  const pubs = [...new Set([...text.matchAll(/https:\/\/(?:view\.publitas\.com|letak\.billa\.sk)\/[^"'\s<>\\]+/g)].map((m) => m[0]))].filter((u) => !/branding|screenshots|favicon/.test(u));
  const pdfs = pubs.filter((u) => /\.pdf/.test(u));
  console.log(`\n${t.href} -> HTTP ${status}, publitas odkazy: ${pubs.length}, PDF: ${pdfs.length}`);
  pubs.slice(0, 6).forEach((u) => console.log(`    ${u}`));
  for (const pdf of pdfs.slice(0, 1)) {
    try {
      const res = await fetch(pdf.split("?")[0], { headers: { "user-agent": UA }, signal: AbortSignal.timeout(180_000) });
      const file = path.join(tmp, "x.pdf");
      await fs.writeFile(file, Buffer.from(await res.arrayBuffer()));
      console.log(`    PDF strán: ${execFileSync("pdfinfo", [file]).toString().match(/Pages:\s+(\d+)/)?.[1]}`);
    } catch (err) { console.log(`    PDF chyba: ${err.message}`); }
  }
  await sleep(1500);
}
