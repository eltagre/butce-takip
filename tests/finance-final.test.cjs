const test=require("node:test");
const assert=require("node:assert/strict");
const {budget,goal,balance,recurringDates}=require("../finance-final");
const {loan,paymentFor}=require("../finance-planning");
const {parseReceipt,receiptSummary}=require("../receipt-parser");

test("budget thresholds, zero limit, and 33.33% overspend",()=>{
 assert.deepEqual([0,80,100,110].map(spend=>budget(100,spend).status),
  ["Normal","Limite yaklaşıldı","Limit doldu","Limit aşıldı"]);
 const actual=budget(1500,2000);
 assert.equal(actual.over,500);
 assert.equal((actual.usage*100).toFixed(2),"133.33");
 assert.equal((actual.overRate*100).toFixed(2),"33.33");
 assert.equal(budget(0,30).over,30);
 assert.equal(budget(null,30).remaining,null);
 assert.equal(budget(50000,24000).remaining,26000);
});

test("goal example and expired deadline",()=>{
 const result=goal({current:150000,target:500000,date:"2027-07-14",monthly:30000},"2026-12-14");
 assert.deepEqual([result.progress,result.left,result.months,result.required,result.expected,result.gap],
  [.3,350000,7,50000,360000,-140000]);
 assert.equal(result.completion,"2027-12-14");
 assert.equal(goal({current:1,target:2,date:"2025-12-01"},"2026-12-14").days,0);
});

test("account movement by legacy alias and saved transfer ID leaves total 53,000 TL",()=>{
 const bank={id:"bank",name:"Banka",aliases:["Eski Banka"],opening:50000},cash={id:"cash",name:"Nakit",opening:5000};
 const tx=[{cardName:"Eski Banka",type:"expense",amount:2000}];
 const transfers=[{from:"bank",to:"cash",amount:3000}];
 const values=[bank,cash].map(account=>balance(account,tx,transfers));
 assert.deepEqual(values,[45000,8000]);
 assert.equal(values[0]+values[1],53000);
});

test("calendar recurrence respects starts, ends and short months",()=>{
 assert.deepEqual(recurringDates({start:"2026-12-14",day:31},"2027-02"),["2027-02-28"]);
 assert.deepEqual(recurringDates({start:"2026-12-14",frequency:"weekly",end:"2027-01-20"},"2027-01"),
  ["2027-01-04","2027-01-11","2027-01-18"]);
 assert.deepEqual(recurringDates({start:"2026-12-14",day:14,frequency:"quarterly"},"2027-03"),["2027-03-14"]);
});

test("12-month 3% loan settles at the quoted payment with a corrected last cent",()=>{
 const principal=10000000,annual=.36,payment=paymentFor(principal,annual,12);
 const r=loan({principal,annual,payment,limit:12});
 assert.equal(payment,1004621);
 assert.ok(Math.abs(r.total-12055450)<=2);
 assert.equal(r.schedule.at(-1).balance,0);
 assert.equal(r.schedule.length,12);
});

test("580 TL gross receipt reconciles to 500 TL net with both product discounts",()=>{
 const p=parseReceipt("MİGROS\n2 x 45,00\nSÜT 45,00\nEKMEK 15,00\nYUMURTA 85,00\nMAKARNA 30,00\nDETERJAN 240,00\nDETERJAN İNDİRİMİ 60,00-\nŞAMPUAN 120,00\nŞAMPUAN İNDİRİMİ 20,00-\nTOPLAM 500,00\nNAKİT 500,00");
 const r=receiptSummary(p.products,p.discounts,p.total);
 assert.deepEqual([r.gross,r.discount,r.net],[58000,8000,50000]);
 assert.equal(r.rows[0].quantity,2);
 assert.equal(r.valid,true);
});

test("market withdrawals stay separate from contributed capital and profit",()=>{
 const {run,measure}=require("../investment-engine");
 const dates=["2026-01-02","2026-01-05","2026-01-06"];
 const result=run({rows:[{symbol:"A",weight:100}],history:{A:dates.map(day=>[day,100])},
  capital:100000,start:dates[0],end:dates[2],cashFlows:[{date:dates[1],amount:10000},{date:dates[2],amount:-5000}]});
 assert.deepEqual([result.final,result.contributed,result.withdrawn,result.invested],[105000,110000,5000,105000]);
 const nominal=measure(result).metrics.nominal;
 assert.deepEqual([nominal.gain,nominal.simple,nominal.twr,nominal.withdrawn],[0,0,0,5000]);
 assert.throws(()=>run({rows:[{symbol:"A",weight:100}],history:{A:dates.map(day=>[day,100])},
  capital:100000,start:dates[0],end:dates[2],cashFlows:[{date:"2026-01-04",amount:1000}]}),/işlem günü/);
});
test("UBS estimated wealth range is based on published thresholds and leaves missing rates unknown",()=>{
 const {wealthBand}=require("../finance-final");
 assert.equal(wealthBand(null),null);
 assert.deepEqual(wealthBand(120000),{label:"%82–98,4",next:1000000});
});
