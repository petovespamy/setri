const UA = "SetriCheck/1.0 (kontrola vlastných dát; peter@setri.me)";
for (const u of ["https://cenyslovensko.sk/robots.txt","https://cenyslovensko.sk/","https://www.cenyslovensko.sk/","https://cenyslovensko.sk/sitemap.xml","https://cenyslovensko.sk/llms.txt"]) {
  try {
    const r = await fetch(u, { headers: { "user-agent": UA, "accept-language": "sk-SK" }, redirect: "follow" });
    const t = await r.text();
    console.log("==", u, r.status, r.headers.get("content-type"), t.length);
    console.log(t.slice(0, 1500).replace(/\s+/g, " "));
    const scripts = [...new Set([...t.matchAll(/src="([^"]+\.js[^"]*)"/g)].map((m) => m[1]))];
    if (scripts.length) console.log("scripts", scripts.slice(0, 10));
    const api = [...new Set([...t.matchAll(/["'(](\/?api\/[^"'\s)]+)/g)].map((m) => m[1]))];
    if (api.length) console.log("api", api.slice(0, 20));
  } catch (e) { console.log("ERR", u, e.message, String(e.cause?.code ?? e.cause)); }
}
