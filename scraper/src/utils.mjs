// Spoločné pomocné funkcie scrapera.

/** fetch, ktorý pri sieťovej chybe alebo chybe servera (5xx, 403, 429) skúsi znova (spolu 4 pokusy). */
export async function fetchRetry(url, options = {}, tries = 4) {
  let lastErr;
  for (let i = 1; i <= tries; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000), ...options });
      if (res.ok || ![403, 429, 500, 502, 503, 504].includes(res.status) || i === tries) return res;
      lastErr = new Error(`HTTP ${res.status}`);
    } catch (err) {
      lastErr = err;
      if (i === tries) throw err;
    }
    console.warn(`  opakujem ${url} (pokus ${i}/${tries - 1}): ${lastErr.message}`);
    await new Promise((r) => setTimeout(r, 3000 * i));
  }
  throw lastErr;
}

/** Odstráni úplne rovnaké zľavy (rovnaký názov, ceny, detail, množstvová podmienka a platnosť). */
export function dedupeDeals(deals) {
  const seen = new Set();
  return deals.filter((d) => {
    const key = JSON.stringify([d.n, d.p, d.o, d.d, d.x, d.vf, d.vt]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const dealKey = (d) => JSON.stringify([d.n, d.p, d.o, d.d, d.x, d.q, d.vf, d.vt]);

/**
 * Ponuky, ktorých vlastná platnosť (vt) siaha za koniec letáku (napr. vianočná brožúra do 8. 12. v letáku, ktorý končí 1. 12.),
 * sa doplnia do nasledujúcich letákov toho istého obchodu, kým ich platnosť trvá. Appka tak nemusí poznať viac letákov naraz.
 * Vstup: pole { validFrom, validTo, deals } zoradené podľa validFrom. Vráti zoznam zmenených letákov (indexy).
 */
export function carryOverDeals(leaflets) {
  const changed = new Set();
  for (let i = 0; i < leaflets.length; i++) {
    const a = leaflets[i];
    for (const deal of a.deals ?? []) {
      if (!deal.vt || deal.vt <= a.validTo) continue;
      for (let j = i + 1; j < leaflets.length; j++) {
        const b = leaflets[j];
        if (b.validFrom <= a.validTo || b.validFrom > deal.vt) continue;
        const keys = (b._keys ??= new Set(b.deals.map(dealKey)));
        const copy = { ...deal };
        if (copy.vf && copy.vf <= b.validFrom) delete copy.vf; // už platí od začiatku nasledujúceho letáku
        const k = dealKey(copy);
        if (keys.has(k)) continue;
        b.deals.push(copy);
        keys.add(k);
        changed.add(j);
      }
    }
  }
  for (const l of leaflets) delete l._keys;
  return [...changed];
}
