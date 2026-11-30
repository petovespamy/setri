const r = await fetch("https://endpoints.leaflets.schwarz/v4/flyer?flyer_identifier=online-letak-platny-od-30-11-2026&region_id=0&region_code=0");
const f = (await r.json()).flyer;
const th = f.pages.filter((p) => /štvrtk/i.test([p.keyWords, p.altText].flat().join(" ")));
console.log("strán so 'štvrtk':", th.map((p) => p.number).join(","));
const mo = f.pages.filter((p) => /pondelk/i.test([p.keyWords].flat().join(" ")));
console.log("strán s 'pondelk':", mo.map((p) => p.number).join(","));
