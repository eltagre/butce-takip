const test=require("node:test");
const assert=require("node:assert/strict");
const {run,simulateDeposit,measure}=require("../investment-engine");
const d=["2025-01-31","2025-02-03","2025-02-04"];
const benchmark={usd:d.map((day,i)=>[day,[20,22,24][i]]),gold:d.map((day,i)=>[day,[100,110,121][i]]),
 cpi:[["2025-01-01",100],["2025-02-01",110]]};
const options={start:d[0],end:d[2],capital:100000,contribution:10000,frequency:"monthly"};
const market=run({...options,rows:[{symbol:"ABC",weight:1}],history:{ABC:d.map((day,i)=>[day,[100,110,121][i]])}});
const equal=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+" versus "+b);

test("convert each cash flow on its own day and independently compound time-weighted returns",()=>{
 const {metrics:m,changes}=measure(market,benchmark);
 assert.equal(m.nominal.end,132000);
 assert.equal(m.nominal.invested,110000);
 equal(m.nominal.simple,.2);
 equal(m.nominal.twr,.21);
 equal(m.real.end,120000);
 equal(m.real.invested,100000+10000/1.1);
 equal(m.real.gain,120000-100000-10000/1.1);
 equal(m.real.twr,.10);
 equal(m.usd.start,5000);
 equal(m.usd.end,5500);
 equal(m.usd.invested,5000+10000/22);
 equal(m.usd.twr,.0083333333333333);
 equal(m.gold.start,1000);
 equal(m.gold.end,132000/121);
 equal(m.gold.gain,0);
 equal(m.gold.twr,0);
 equal(changes.cpi.change,.10);
 equal(changes.usd.change,.20);
 equal(changes.gold.change,.21);
 assert.equal(m.usd.points.at(-1).value,m.usd.end);
});

test("missing benchmark dates cannot use future quotes or fabricate invested capital and returns",()=>{
 const missing=measure(market,{usd:[["2025-02-04",24]],cpi:[["2025-01-01",100]]});
 assert.equal(missing.metrics.usd.start,null);
 assert.equal(missing.metrics.usd.end,5500);
 assert.equal(missing.metrics.usd.invested,null);
 assert.equal(missing.metrics.usd.simple,null);
 assert.equal(missing.metrics.usd.twr,null);
 assert.equal(missing.metrics.real.end,null);
 assert.deepEqual(missing.changes.cpi,{start:"2025-01-01",end:"2025-01-01",partial:true,change:0});
 assert.equal(missing.metrics.nominal.end,132000);
 const carried=measure(market,{usd:[["2025-01-30",19]]});
 assert.equal(carried.metrics.usd.points.at(-1).benchmarkDate,"2025-01-30");
 const stale=measure(market,{usd:[["2025-01-23",19]]});
 assert.equal(stale.metrics.usd.start,null);
});

test("deposit and market paths share the conversion and record dated contribution flows",()=>{
 const deposit=simulateDeposit({...options,annual:0,tax:0,days:32,flowDates:[d[1]],valuationDates:d});
 const metrics=measure(deposit,benchmark).metrics;
 assert.deepEqual(metrics.usd.points.map(p=>p.flow),[5000,10000/22,0]);
 equal(metrics.usd.end,110000/24);
 assert.equal(metrics.nominal.invested,110000);
});

test("official benchmark parser preserves CPI month, dates, units, and rejects null/future observations",async()=>{
 const {benchmarkRows}=await import("../supabase/functions/market-data/investment-benchmarks.mjs");
 assert.deepEqual(benchmarkRows([
  {Tarih:"03-02-2025",TP_ALTINPIYASA_KAP02:"6,195,000.0000"},
  {Tarih:"04-02-2025",TP_ALTINPIYASA_KAP02:null},
  {Tarih:"05-02-2025",TP_ALTINPIYASA_KAP02:6500000}
 ],"gold","2025-02-01","2025-02-04"),[["2025-02-03",6195]]);
 assert.deepEqual(benchmarkRows([
  {Tarih:"2025-2",TP_TUKFIY2025_GENEL:"105,35"},
  {Tarih:"2025-03",TP_TUKFIY2025_GENEL:"110,00"}
 ],"cpi","2025-01-01","2025-02-04"),[["2025-02-01",105.35]]);
});
