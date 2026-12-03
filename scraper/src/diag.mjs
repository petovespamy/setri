import fs from "node:fs";
import coop from "./stores/coop.mjs";
const real = globalThis.fetch;
globalThis.fetch = async (u, i) => {
  const r = await real(u, i);
  if (String(u).endsWith("content.json")) fs.writeFileSync("content.json", await r.clone().text());
  return r;
};
console.log((await coop.fetchLeaflets()).map((l) => [l.source, l.validFrom, l.deals.length]));
