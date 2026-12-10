// Sonda: nájde katalógy Billy a zistí počet strán ich PDF. Len číta a vypisuje do logu, nič neukladá a nič nestojí.
import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";
const dec = (raw) => raw.replace(/\\u002F/gi, "/").replace(/\\u003C/gi, "<").replace(/\\u003E/gi, ">").replace(/\\u0026/gi, "&");
const get = async (url) => { const r = await fetch(url, { headers: { "user-agent": UA, "accept-language": "sk-SK,sk;q=0.9" }, signal: AbortSignal.timeout(60_000) }); return { status: r.status, text: dec(await r.text()) }; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const group = await get("https://view.publitas.com/billa-sk");
console.log(`skupina billa-sk: HTTP ${group.status}, ${group.text.length} znakov`);
const pubLinks = [...new Set([...group.text.matchAll(/https:\/\/(?:view\.publitas\.com|letak\.billa\.sk)\/[A-Za-z0-9_\-\/]+/g)].map((m) => m[0]))].filter((u) => !/\.(css|js|png|jpg|svg)/.test(u));
console.log("odkazy:", pubLinks.slice(0, 40).join("\n  "));
const titles = [...group.text.matchAll(/(?:BILLA[^<"]{0,100}(?:Katal[^<"]{0,80}|W\d\d[^<"]{0,40}))/g)].map((m) => m[0]).slice(0, 30);
console.log("názvy:", titles.join(" | "));
const pdfs = new Map();
for (const u of pubLinks.filter((x) => /katalog|christmas|premium|vianoc|darcek/i.test(x)).slice(0, 8)) {
  try {
    const { status, text } = await get(u);
    const found = [...new Set([...text.matchAll(/https:\/\/view\.publitas\.com\/[^"'\s<>\\]+?\.pdf/g)].map((m) => m[0]))];
    console.log(`${u} -> HTTP ${status}, PDF: ${found.length}`);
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
