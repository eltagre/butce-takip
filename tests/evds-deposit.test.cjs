const test=require("node:test");
const assert=require("node:assert/strict");
const {depositSeries,depositTax,depositQuote,simulateDeposit,calendar,run}=require("../investment-engine");
const fixture=require("./fixtures/evds-deposit-gold-2026-12-11.json");
const edge=import("../supabase/functions/market-data/deposit-rates.mjs");

test("calendar months select the five official series and preserve tax rule boundaries",()=>{
 assert.deepEqual([15,32,46,92,181,365,366].map(days=>depositSeries("2025-01-01",days)),
  ["TP.TRY.MT01","TP.TRY.MT02","TP.TRY.MT02","TP.TRY.MT03","TP.TRY.MT03","TP.TRY.MT04","TP.TRY.MT05"]);
 assert.equal(depositSeries("2025-07-01",92),"TP.TRY.MT02");
 for(const [date,rate] of [["2021-12-13",.05],["2024-05-01",.075],["2024-11-01",.10],["2025-02-01",.15],["2025-07-09",.175]]){
  assert.equal(depositTax(date,32),rate);
 }
 assert.equal(depositTax("2025-07-09",365),.15);
 assert.equal(depositTax("2025-07-09",366),.10);
});

test("observations become usable at publication, rates lock in and contributions get their own maturity",()=>{
 const history={"TP.TRY.MT02":[
  {date:"2026-01-02",publishedAt:"2026-01-08T17:00:00+03:00",rate:40},
  {date:"2026-01-09",publishedAt:"2026-01-15T17:00:00+03:00",rate:60},
  {date:"2026-01-30",publishedAt:"2026-02-05T17:00:00+03:00",rate:52},
  {date:"2026-02-06",publishedAt:"2026-02-12T17:00:00+03:00",rate:30},
  {date:"2026-02-20",publishedAt:"2026-02-26T17:00:00+03:00",rate:32}
 ]};
 assert.equal(depositQuote(history,"TP.TRY.MT02","2026-01-15","2026-01-15T16:59:59+03:00").rate,40);
 assert.equal(depositQuote(history,"TP.TRY.MT02","2026-01-15","2026-01-15T17:00:00+03:00").rate,60);
 const r=simulateDeposit({start:"2026-01-09",end:"2026-03-02",capital:100000,rateMode:"evds",taxMode:"historical",
  history,days:32,contributionDays:46,contribution:1234,frequency:"monthly",flowDates:["2026-02-06"]});
 assert.deepEqual(r.periods.map(p=>[p.id,p.start,p.end,p.rate,p.estimate]),[
  [1,"2026-01-09","2026-02-10",.4,false],
  [1,"2026-02-10","2026-03-14",.52,true],
  [2,"2026-02-06","2026-03-24",.52,true]
 ]);
 assert.equal(r.invested,101234);
 assert.ok(r.estimatedInterest>0);
 assert.equal(Math.round((r.settledValue+r.estimatedInterest)*100),Math.round(r.final*100));
 assert.throws(()=>simulateDeposit({start:"2026-01-02",end:"2026-01-16",capital:1000,rateMode:"evds",
  taxMode:"historical",history,days:32}),/yayımlanmış/);
 const manual=simulateDeposit({start:"2025-06-01",end:"2025-08-04",capital:1000,annual:.365,tax:0,days:32,
  compound:false,rateChanges:[{date:"2025-06-20",rate:.73}]});
 assert.deepEqual(manual.periods.map(p=>[p.net,p.balance]),[[32,1000],[64,1000]]);
 assert.equal(manual.final,1096);
});

const precision=10n**24n;
function power(base,exponent){
 let value=precision;
 for(;exponent>0;exponent>>=1){
  if(exponent&1)value=value*base/precision;
  base=base*base/precision;
 }
 return value;
}
function independentTermReturn(percent){
 const scaled=BigInt(Math.round(percent*100));
 const goal=power(precision+precision*scaled/10000n,32);
 let low=precision,high=precision*2n;
 while(high-low>1n){
  const mid=(high+low)/2n;
  if(power(mid,365)<=goal)low=mid;else high=mid;
 }
 return low-precision;
}
const round=(n,d)=>(2n*n+d)/(2n*d);
function independentDeposit(start,end,history){
 const ms=86400000;
 let principal=10000000n,settled=principal,projected=0n,lastRate;
 for(let day=Date.parse(start);day<Date.parse(end);day+=32*ms){
  const key=new Date(day).toISOString().slice(0,10);
  const observations=history["TP.TRY.MT02"].filter(row=>Date.parse(row.publishedAt)<day+21*3600000);
  lastRate=observations.at(-1).rate;
  const time=Math.min(32,(Date.parse(end)-day)/ms);
  const gross=round(principal*independentTermReturn(lastRate)*BigInt(time),precision*32n);
  const band=key<"2024-05-01"?50n:key<"2024-11-01"?75n:key<"2025-02-01"?100n:key<"2025-07-09"?150n:175n;
  const net=gross-round(gross*band,1000n);
  if(time===32){principal+=net;settled=principal;}else projected=net;
 }
 return {settled:Number(settled)/100,projected:Number(projected)/100,total:Number(settled+projected)/100};
}
test("real EVDS TL deposits and BIST gram gold: 100,000 TL over 1, 3 and 5 years",async()=>{
 const {toDepositHistory,depositCodes}=await edge;
 const rows=fixture.rates.map(([Tarih,YEARWEEK,...values])=>({Tarih,YEARWEEK,...Object.fromEntries(
  depositCodes.map((code,i)=>[code.replaceAll(".","_"),values[i]]))}));
 const market=toDepositHistory(rows,fixture.releases,"2021-11-01",fixture.end,Date.parse(fixture.end+"T23:59:59+03:00"));
 assert.equal(market.latest,"2026-12-04");
 assert.equal(market.rates["TP.TRY.MT02"].at(-1).rate,43.73);
 for(const years of [1,3,5]){
  const wanted=(2026-years)+"-12-11";
  const dates=calendar([fixture.gold],wanted,fixture.end);
  const common={start:dates[0],end:dates.at(-1),capital:100000,valuationDates:dates};
  const gold=run({...common,rows:[{symbol:"GRAM",weight:100}],history:{GRAM:fixture.gold}});
  const dep=simulateDeposit({...common,rateMode:"evds",taxMode:"historical",days:32,history:market.rates});
  const expected=independentDeposit(common.start,common.end,market.rates);
  assert.deepEqual([dep.final,dep.settledValue,dep.estimatedInterest],[expected.total,expected.settled,expected.projected]);
  assert.deepEqual(dep.points.map(p=>p.date),gold.points.map(p=>p.date));
  assert.equal(dep.curve.at(-1)[1],dep.final);
  assert.equal(gold.curve.at(-1)[1],gold.final);
  const p=Object.fromEntries(fixture.gold);
  assert.equal(gold.final,Math.round(common.capital*p[common.end]/p[common.start]*100)/100);
  console.log(JSON.stringify({years,start:common.start,end:common.end,startGold:p[common.start],endGold:p[common.end],
   gold:gold.final,deposit:dep.final,netMatured:dep.realizedInterest,pending:dep.estimatedInterest,settled:dep.settledValue}));
 }
});

test("market-data preserves JWT gate, uses verified EVDS payloads and fails without valid cache",async()=>{
 const originalFetch=global.fetch,oldDeno=global.Deno;
 const map={SUPABASE_URL:"https://local.invalid",SUPABASE_SERVICE_ROLE_KEY:"server-only",EVDS_API_KEY:"evds-only"};
 let serve,cached,blocked=false,calls=0;
 global.Deno={env:{get:key=>map[key]},serve:fn=>{serve=fn;}};
 global.fetch=async(url,init={})=>{
  if(url.startsWith("https://local.invalid/rest/v1/rpc/"))return Response.json(true);
  if(url.includes("/butcem_market_cache?")){
   if(init.method==="POST"){
    const body=JSON.parse(init.body);
    cached={expires_at:body.expires_at,payload:body.payload};
    return new Response(null,{status:201});
   }
   return Response.json(cached?[cached]:[]);
  }
  if(url.startsWith("https://appg.tcmb.gov.tr/")){
   assert.equal(init.headers?.key,undefined);
   return Response.json({content:[],page:{totalPages:0}});
  }
  if(url.startsWith("https://evds3.tcmb.gov.tr/")){
   calls++;
   if(url.includes("/series="))assert.equal(init.headers.key,"evds-only");
   else assert.equal(init.headers.key,undefined);
   return blocked?new Response("",{status:503}):Response.json({items:[
    {Tarih:"07-11-2025",YEARWEEK:"2025-45",TP_TRY_MT02:"47.1400"},
    {Tarih:"14-11-2025",YEARWEEK:"2025-46",TP_TRY_MT02:"44.7900"}
   ]});
  }
  throw Error("Unexpected provider "+url);
 };
 try{
  await import("../supabase/functions/market-data/index.ts");
  const endpoint="https://test.invalid/market-data?action=deposit_rates&start_date=2025-11-18&end_date=2025-11-28";
  const auth="Bearer x."+Buffer.from(JSON.stringify({sub:"test-account"})).toString("base64url")+".test";
  assert.equal((await serve(new Request(endpoint))).status,401);
  const signed=()=>new Request(endpoint,{headers:{authorization:auth}});
  const first=await serve(signed()),data=await first.json();
  assert.equal(first.status,200);
  assert.equal(data.data.rates["TP.TRY.MT02"].at(-1).rate,44.79);
  assert.equal(JSON.stringify(data).includes("evds-only"),false);
  blocked=true;
  const hit=await (await serve(signed())).json();
  assert.equal(hit.cache.hit,true);
  assert.equal(calls,1);
  cached.expires_at="2025-11-28T00:00:00Z";
  const outage=await serve(signed());
  assert.equal(outage.status,502);
  assert.equal((await outage.json()).ok,false);
 }finally{
  global.fetch=originalFetch;
  if(oldDeno===undefined)delete global.Deno;else global.Deno=oldDeno;
 }
});
