import { execSync } from "node:child_process";
import fs from "node:fs";
const deals = JSON.parse(fs.readFileSync("data/kaufland/2026-12-10.json", "utf8")).deals;
const pdfs = {
  tyzdenny: "https://assets.leaflets.schwarz/leaflets/pdfs/01a23c83-01b0-70d6-92c8-d6b65598016e/Kaufland-10-12-2026-16-12-2026-00.pdf",
  pecenie: "https://assets.leaflets.schwarz/leaflets/pdfs/01a1b02d-7625-7c07-b103-71614e8aaf0a/Kaufland-12-11-2026-16-12-2026-00.pdf",
  vianoce_hyper1: "https://assets.leaflets.schwarz/leaflets/pdfs/01a1ca23-d0cf-7f07-861d-5eacfba99dec/Kaufland-26-11-2026-24-12-2026-00.pdf",
  nonfood_hyper2: "https://assets.leaflets.schwarz/leaflets/pdfs/01a23ba7-217a-7279-b3c5-88801977c769/Kaufland-10-12-2026-16-12-2026-00.pdf",
};
for (const [k, u] of Object.entries(pdfs)) {
  try {
    execSync(`curl -sSL -o /tmp/${k}.pdf '${u}'`);
    const info = execSync(`pdfinfo /tmp/${k}.pdf | grep Pages`).toString().trim();
    const txt = execSync(`pdftotext -layout /tmp/${k}.pdf -`, { maxBuffer: 1 << 28 }).toString().toLowerCase().replace(/\s+/g, " ");
    const prices = new Set((txt.match(/\d+[.,]\d{2}/g) || []));
    let hit = 0;
    for (const d of deals) if (d.n && txt.includes(d.n.toLowerCase().slice(0, 14))) hit++;
    const priceHit = deals.filter((d) => prices.has(String(d.p.toFixed(2)).replace(".", ",")) || prices.has(d.p.toFixed(2))).length;
    console.log(k, info, "textLen", txt.length, "našich názvov v PDF:", hit, "/", deals.length, "cien v PDF:", priceHit, "unik. cien v PDF:", prices.size);
  } catch (e) { console.log(k, "ERR", e.message.slice(0, 200)); }
}
