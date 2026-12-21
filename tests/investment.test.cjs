const test=require("node:test");
const assert=require("node:assert/strict");
const {run,toTry,series,deposit,GRAMS}=require("../investment-engine");
const d=["2025-01-31","2025-02-03","2025-02-04"];
const opts={start:d[0],end:d[2],capital:100000,contribution:10000,frequency:"monthly"};
test("gram gold and silver use dated USD/TRY and never look ahead",()=>{
 const fx=series([["2025-01-30",35],["2025-02-03",36],["2025-02-05",50]]);
 const prices=d.map(day=>[day,100*GRAMS]);
 const usable=toTry(prices,fx,GRAMS);
 assert.deepEqual(usable.map(r=>Math.round(r[1])),[3500,3600,3600]);
 assert.equal(usable[2][2].fxDate,"2025-02-03");
 assert.deepEqual(toTry([[d[0],1]],fx.slice(1)),[]);
});
test("one engine reproduces equal scenarios in cash flow and final graph values",()=>{
 for(const symbol of ["GRAM","GRAMGUMUS","USD/TRY","EUR/TRY","BTC/USD","VOO","QQQ","SMH","THYAO@XIST","TTE"]){
  const history={[symbol]:d.map((day,i)=>[day,[100,110,121][i]])};
  const scenario=run({...opts,history,rows:[{symbol,weight:100}]});
  const backtest=run({...opts,history,rows:[{symbol,weight:20},{symbol,weight:80}]});
  assert.deepEqual(scenario,backtest);
  assert.equal(scenario.final,132000);
  assert.equal(scenario.invested,110000);
  assert.equal(scenario.points.at(-1).value,scenario.final);
  assert.ok(Math.abs(scenario.twr-.21)<1e-12);
  assert.equal(scenario.totalReturn,.2);
 }
});
test("holiday boundaries, missing history, negative and real returns",()=>{
 const history={ABC:d.map((day,i)=>[day,[100,90,80][i]])};
 const r=run({rows:[{symbol:"ABC",weight:1}],history,start:"2025-01-30",end:"2025-02-05",capital:100000,inflation:.25});
 assert.deepEqual([r.start,r.end,r.final],["2025-01-31","2025-02-04",80000]);
 assert.ok(Math.abs(r.real+.36)<1e-12);
 assert.throws(()=>run({rows:[{symbol:"ABC",weight:1}],history,start:"2024-01-01",end:d[2],capital:1}),/uçlarında/);
 assert.throws(()=>run({...opts,rows:[{symbol:"NONE",weight:1}],history:{}}),/yeterli/);
});
test("commission and 32-day withholding match independent arithmetic",()=>{
 const rates={principal:1000000,annual:.4,tax:.15,days:32};
 assert.deepEqual(deposit(rates).periods[0],{gross:35068.49,tax:5260.27,net:29808.22,balance:1029808.22,paid:0});
 assert.equal(deposit({...rates,cycles:2,compound:false}).total,1059616.44);
 assert.ok(deposit({...rates,cycles:2,renewal:.5}).total>deposit({...rates,cycles:2,compound:false}).total);
 assert.equal(deposit({...rates,days:365,tax:0}).total,1400000);
 const history={ABC:d.map(day=>[day,100])};
 const r=run({...opts,rows:[{symbol:"ABC",weight:1}],history,fee:.01});
 assert.equal(r.final,108900);
 assert.equal(r.fees,1100);
});
test("deposit scenario matches the independent maturity example and each venue reuses it",()=>{
 const opts={start:"2025-01-01",end:"2025-02-02",capital:1000000,annual:.4,tax:.15,days:32};
 const r=require("../investment-engine").simulateDeposit(opts);
 assert.equal(r.final,1029808.22);
 assert.equal(r.points.at(-1).value,r.final);
 assert.deepEqual(r,require("../investment-engine").simulateDeposit(opts));
});
test("category archive survives a stale rename and Turkish names normalize",()=>{
 const {key,merge}=require("../investment-categories");
 assert.equal(key("  İŞ   GİDERİ "),"iş gideri");
 const a={id:"c1",kind:"expense",name:"İş",updatedAt:"2025-01-02T00:00:00Z",archiveAt:"2025-01-02T00:00:00Z",archived:true};
 const b={...a,name:"İş gideri",updatedAt:"2025-01-03T00:00:00Z",archiveAt:undefined,archived:false};
 assert.deepEqual([merge([a],[b])[0].archived,merge([a],[b])[0].aliases],[true,["İş"]]);
});

test("manual inflation replaces only CPI with an explicitly sourced monthly scenario",()=>{
 const {withManualInflation}=require("../investment-data");
 const official={usd:[["2025-01-01",35]],cpi:[["2025-01-01",300]],errors:{cpi:"unavailable",gold:"unavailable"}};
 assert.equal(withManualInflation(official,"2025-01-01","2026-01-01",null),official);
 const result=withManualInflation(official,"2025-01-01","2026-01-01",20);
 assert.equal(result.cpi.length,13);
 assert.ok(Math.abs(result.cpi.at(-1)[1]-120)<1e-9);
 assert.match(result.sources.cpi.label,/Manuel/);
 assert.deepEqual(result.usd,official.usd);
 assert.equal(result.errors.cpi,undefined);
 assert.throws(()=>withManualInflation(official,"2025-01-01","2026-01-01",-100));
});
