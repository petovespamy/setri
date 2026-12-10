// Sonda: kde sú v dátach stránky billa.sk odkazy na katalógy (platné teraz). Len číta a vypisuje do logu.
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";
const dec = (raw) => raw.replace(/\\u002F/gi, "/").replace(/\\u003C/gi, "<").replace(/\\u003E/gi, ">").replace(/\\u0026/gi, "&");
const res = await fetch("https://www.billa.sk/letaky-a-akcie", { headers: { "user-agent": UA, "accept-language": "sk-SK,sk;q=0.9" }, signal: AbortSignal.timeout(60_000) });
const html = dec(await res.text());
console.log(`HTTP ${res.status}, ${html.length} znakov`);
for (const slug of ["katalog-vianocne-pecenie-2-billa", "katalog-vianocne-darceky-billa", "katalog-billa-premium"]) {
  const i = html.indexOf(slug);
  console.log(`\n===== ${slug} (pozícia ${i}) =====`);
  if (i >= 0) console.log(html.slice(Math.max(0, i - 700), i + 1300).replace(/\s+/g, " "));
}
const links = [...new Set([...html.matchAll(/https?:\/\/[^"'\s<>\\]*(?:publitas|letak\.billa|katalog)[^"'\s<>\\]*/gi)].map((m) => m[0]))];
console.log("\n===== odkazy =====\n" + links.slice(0, 40).join("\n"));
