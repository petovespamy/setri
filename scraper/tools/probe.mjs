const r=await fetch("https://endpoints.leaflets.schwarz/v4/flyer?flyer_identifier=online-letak-platny-od-30-11-2026&region_id=0&region_code=0");
const f=(await r.json()).flyer;
for(const p of f.pages){const t=[p.keyWords].flat().join(" ");if(/horalky/i.test(t)||p.number==10||p.number==30){console.log("== strana",p.number,"\n",t.slice(0,900),"\nALT:",p.altText?.slice(0,200),"\nIMG:",p.image);}}
