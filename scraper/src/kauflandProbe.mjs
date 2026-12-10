const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";
for (const u of ["https://predajne.kaufland.sk/aktualna-ponuka/prehlad.html?kloffer-week=current", "https://predajne.kaufland.sk/aktualna-ponuka/prehlad.html?kloffer-week=next", "https://predajne.kaufland.sk/aktualna-ponuka.html", "https://predajne.kaufland.sk/letak.html", "https://www.kaufland.sk/letaky.html"]) {
  try {
    const r = await fetch(u, { headers: { "user-agent": UA, "accept-language": "sk-SK" } });
    const html = await r.text();
    console.log("==", u, r.status, html.length);
    const m = html.match(/window\.SSR\[[^\]]+\]\s*=\s*(\{[\s\S]*?\});?\s*<\/script>/);
    if (m) {
      const ssr = JSON.parse(m[1]);
      console.log("props keys", Object.keys(ssr.props), "offerData keys", Object.keys(ssr.props.offerData));
      for (const c of ssr.props.offerData.cycles) {
        console.log("cycle", Object.keys(c).filter((k) => k !== "categories").map((k) => `${k}=${JSON.stringify(c[k])?.slice(0, 80)}`).join(" "));
        for (const cat of c.categories) console.log("  ", cat.main ? "MAIN" : "extra", cat.displayName, cat.dateFrom, cat.dateTo, cat.offers.length);
      }
    }
    const links = [...new Set([...html.matchAll(/href="([^"]*(?:letak|katalog|prospekt|leaflet|brochure|broschur)[^"]*)"/gi)].map((x) => x[1]))];
    console.log("links", links.slice(0, 40));
  } catch (e) { console.log("ERR", u, e.message); }
}
