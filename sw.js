const SCOPE = self.registration.scope;
const CACHE = "butcem-shell:" + SCOPE + ":9.0.6";
const INDEX = new URL("index.html", SCOPE).href;
const ASSETS = [
 "index.html", "manifest.json", "icon.svg", "design.css?v=8.7.4", "vendor/supabase-2.119.2.js",
 "supabase-config.js?v=8.2", "app.js?v=9.0.6","finance-final.js?v=1","finance-final-ui.js?v=1", "finance-math.js?v=9", "finance-ui.js?v=11", "finance.css?v=9", "finance-analysis.js?v=10", "finance-insights.js?v=10", "finance-records.js?v=9", "finance-shopping.js?v=10", "finance-shopping-ui.js?v=10", "finance-planning.js?v=9", "finance-planning-ui.js?v=10", "finance-report.js?v=10", "sync-merge.js?v=9",
 "statements.js?v=9.0.5", "receipt-parser.js?v=9.0.2", "receipt-image.js?v=9.0.2", "receipts.js?v=9.0.3",
 "investment.css?v=2", "investment-assets.js?v=3", "investment-categories.js?v=1",
 "investment-engine.js?v=5", "investment-data.js?v=3", "investment-chart.js?v=3"
].map(path => new URL(path,SCOPE).href);

self.addEventListener("install",event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.addAll(ASSETS.map(url=>new Request(url,{cache:"reload"})));
 })());
});
self.addEventListener("activate",event=>{
 event.waitUntil((async()=>{
  for(const key of await caches.keys()){
   if(key!==CACHE&&(key.startsWith("butcem-shell:"+SCOPE+":")||key==="butcem-cache-v8-4-0"))await caches.delete(key);
  }
  await self.clients.claim();
 })());
});
self.addEventListener("fetch",event=>{
 const {request}=event;
 if(request.method!=="GET")return;
 const url=new URL(request.url);
 if(request.mode==="navigate"&&url.href.startsWith(SCOPE)){
  event.respondWith(fetch(request).catch(async()=>(await caches.open(CACHE)).match(INDEX)));
 }else if(ASSETS.includes(url.href)){
  event.respondWith((async()=>{
   const cache=await caches.open(CACHE);
   return await cache.match(request)||fetch(request);
  })());
 }
});
self.addEventListener("message",event=>{
 if(event.data==="SKIP_WAITING")self.skipWaiting();
});
