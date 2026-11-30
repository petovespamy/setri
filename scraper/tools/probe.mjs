import fs from "node:fs";
const r = await fetch("https://endpoints.leaflets.schwarz/v4/flyer?flyer_identifier=online-letak-platny-od-30-11-2026&region_id=0&region_code=0");
const f = (await r.json()).flyer;
fs.mkdirSync("lidl-check", { recursive: true });
for (const p of f.pages) {
  if ((p.number - 1) % 4 !== 0) continue;
  const res = await fetch(p.image);
  fs.writeFileSync(`lidl-check/p${String(p.number).padStart(3, "0")}.jpg`, Buffer.from(await res.arrayBuffer()));
}
console.log(fs.readdirSync("lidl-check").length, "obrázkov");
