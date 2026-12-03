import fs from "node:fs";
import coop from "./stores/coop.mjs";
const real = globalThis.fetch;
globalThis.fetch = async (u, i) => {
  const r = await real(u, i);
  if (String(u).endsWith("content.json")) fs.writeFileSync("content.json", await r.clone().text());
  return r;
};
console.log((await coop.fetchLeaflets()).map((l) => [l.source, l.validFrom, l.deals.length]));
const d = JSON.parse(fs.readFileSync("content.json", "utf8"));
const lines = [`kluce: ${Object.keys(d)} skupiny: ${d.framesData?.length}`];
for (const g of (d.framesData ?? []).slice(0, 4))
  for (const f of g.frameData) {
    const t = (f.textBoundary || []).flat().map((x) => x[0]).join("");
    if (t.trim()) lines.push(JSON.stringify(t.slice(0, 120)));
  }
lines.push("VZORKA " + JSON.stringify(d.framesData?.[1] ?? d).slice(0, 2500));
fs.writeFileSync("diag.txt", lines.join("\n"));
