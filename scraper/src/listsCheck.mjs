// Denná kontrola servera zdieľaných zoznamov (Supabase projekt setri-zoznamy).
// Prejde celú cestu ako appka: vytvorí skúšobný zoznam, jeden „telefón“ doň zapíše položku,
// druhý si ju prečíta, a zoznam sa hneď zmaže. Skutočných zoznamov sa nedotkne.
// Kľúč je publishable (rovnaký ako v appkách), nie je tajný.
import { randomUUID } from "node:crypto";

const URL_BASE = "https://blydlskxrrfgekqrlgzc.supabase.co";
const KEY = "sb_publishable_REp62GMdTc9NwzWPE01lJg_JKNQAZ6b";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(fn, body) {
  const res = await fetch(`${URL_BASE}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: KEY, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${fn}: HTTP ${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

async function check() {
  const a = randomUUID();
  const b = randomUUID();
  const token = await call("shared_list_create", { p_device: a });
  try {
    const name = `it-${randomUUID()}`;
    const op = { n: name, c: true, d: { t: "kontrola", c: Date.now(), k: 0 } };
    await call("shared_list_sync", { p_token: token, p_device: a, p_name: "", p_since: 0, p_ops: [op] });
    const got = await call("shared_list_sync", { p_token: token, p_device: b, p_name: "", p_since: 0, p_ops: [] });
    if (got?.changes?.find((x) => x.n === name)?.d?.t !== "kontrola") {
      throw new Error("druhé zariadenie nedostalo položku");
    }
  } finally {
    await call("shared_list_delete", { p_token: token, p_device: a });
  }
}

const TRIES = 3;
for (let i = 1; i <= TRIES; i++) {
  try {
    await check();
    console.log("Zdieľané zoznamy fungujú.");
    break;
  } catch (e) {
    console.error(`Pokus ${i} zlyhal: ${e.message}`);
    if (i === TRIES) process.exit(1);
    await sleep(60000);
  }
}
