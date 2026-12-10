const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";
const r = await fetch("https://predajne.kaufland.sk/letak.html", { headers: { "user-agent": UA, "accept-language": "sk-SK" } });
const html = await r.text();
for (const m of html.matchAll(/leaflets\.kaufland\.com\/[^"'\s<>]+/g)) {
  const i = m.index;
  console.log("---", m[0]);
  console.log(html.slice(Math.max(0, i - 700), i + 900).replace(/\s+/g, " "));
}
for (const u of ["https://leaflets.kaufland.com/sk-SK/SK_sk_Hyper1_1020_SK48-CL1/ar/1020","https://leaflets.kaufland.com/sk-SK/SK_sk_Hyper2_1020_SK50-CL2/ar/1020","https://leaflets.kaufland.com/sk-SK/SK_sk_leaflet2_1020_SK46-OC1/ar/1020"]) {
  const x = await fetch(u, { headers: { "user-agent": UA } });
  const t = await x.text();
  console.log("==", u, x.status, t.length, (t.match(/<title>[^<]*/)||[])[0], [...new Set(t.match(/[^"'\s]+\.pdf[^"'\s]*/g)||[])].slice(0,3), (t.match(/\d{4}-\d{2}-\d{2}/g)||[]).slice(0,6));
}
