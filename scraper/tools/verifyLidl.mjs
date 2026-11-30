// Jednorazová kontrola: porovná dáta Lidla v data/ s textom, ktorý Lidl zverejňuje v API letáku (keyWords).
import fs from "node:fs";
const slug = process.argv[2] || "online-letak-platny-od-30-11-2026";
const file = process.argv[3] || "data/lidl/2026-11-30.json";
const url = `https://endpoints.leaflets.schwarz/v4/flyer?flyer_identifier=${slug}&region_id=0&region_code=0`;
const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0" } });
const flyer = (await res.json()).flyer;
const pages = flyer.pages;
console.log("strán:", pages.length, "kľúče strany:", Object.keys(pages[3] || {}).join(","));
console.log("ukážka keyWords (strana 4):", JSON.stringify(pages[3]?.keyWords).slice(0, 600));
console.log("ukážka altText (strana 4):", JSON.stringify(pages[3]?.altText).slice(0, 300));
const text = (p) => [p.keyWords, p.altText].flat().filter(Boolean).join(" ").toLowerCase();
const all = pages.map(text);
const deals = JSON.parse(fs.readFileSync(file, "utf8")).deals;
const fmt = (n) => n.toFixed(2).replace(".", ",");
const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const allN = all.map(norm);
let ok = 0;
const missingPrice = [], missingName = [];
for (const d of deals) {
  const nameN = norm(d.n);
  const word = nameN.split(/[^a-z0-9]+/).filter((w) => w.length > 3)[0];
  const nameHit = word ? allN.some((t) => t.includes(word)) : true;
  const priceHit = d.p == null ? true : allN.some((t) => t.includes(fmt(d.p)) || t.includes(fmt(d.p).replace(",", ".")));
  if (!nameHit) missingName.push(`${d.n} ${d.p ?? ""}`);
  else if (!priceHit) missingPrice.push(`${d.n} | ${fmt(d.p)} €${d.o ? " (pôvodne " + fmt(d.o) + ")" : ""}${d.q ? " [" + d.q + "]" : ""}`);
  else ok++;
}
console.log(`\nzliav v dátach: ${deals.length}, sedí názov aj cena: ${ok}`);
console.log(`\nnázov sa v texte letáku nenašiel (${missingName.length}):\n` + missingName.slice(0, 150).join("\n"));
console.log(`\nnázov sa našiel, ale cena nie (${missingPrice.length}):\n` + missingPrice.slice(0, 150).join("\n"));
