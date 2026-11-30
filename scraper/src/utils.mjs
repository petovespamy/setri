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
