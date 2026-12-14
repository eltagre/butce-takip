const test=require("node:test");
const assert=require("node:assert/strict");
const {project,target,freedom,realRate,monthly}=require("../finance-math");
test("zero return, irregular contributions and high inflation",()=>{
 const r=project({principal:0,contribution:1000,annual:0,months:12,inflation:1,irregular:{3:2000,6:0}});
 assert.equal(r.balance,12000);
 assert.equal(r.gain,0);
 assert.equal(r.real,6000);
});
test("annual compound equivalence and negative returns",()=>{
 assert.ok(Math.abs((1+monthly(.21))**12-1.21)<1e-12);
 assert.ok(Math.abs(project({principal:100000,annual:-.2,months:12}).balance-80000)<5);
 assert.equal(realRate(.2,.5),(1.2/1.5)-1);
});
test("month start and end payments differ by growth",()=>{
 const annual=1.01**12-1;
 assert.equal(project({contribution:1000,annual,months:1,timing:"start"}).balance,1010);
 assert.equal(project({contribution:1000,annual,months:1}).balance,1000);
});
test("goal and freedom distinguish unattained from zero months",()=>{
 assert.deepEqual(target({principal:0,contribution:0,annual:0,target:1200,months:12}),{required:100,reached:null,progress:0,gap:1200});
 assert.equal(freedom({expenses:10000,passive:10000,principal:0,contribution:0,annual:0,withdrawal:.04}).reached,0);
});
const {months,distribution,health,wealth}=require("../finance-analysis");
test("health does not treat unknown debt or short history as a score",()=>{
 const periods=[{income:10000,expense:7000},{income:10000,expense:7000},{income:10000,expense:7000}];
 const portfolio=distribution([{value:50,type:"gold"},{value:50,type:"stock"}]);
 assert.equal(health({periods,debt:null,liquid:0,budget:7000,portfolio}).score,null);
 assert.equal(health({periods:periods.slice(0,2),debt:0,liquid:0,budget:7000,portfolio}).score,null);
 assert.ok(health({periods,debt:0,liquid:42000,budget:7000,portfolio}).score>80);
});
test("transfer amounts are excluded and wealth FX gaps stay unknown",()=>{
 assert.equal(months([{date:"2026-10-01",type:"expense",amount:20,category:"Hesaplar Arası Transfer"}],["2026-10"])[0].expense,0);
 const r=wealth([{date:"2025-01-01",total:100,usdtry:20},{date:"2025-02-01",total:120,usdtry:30}]);
 assert.ok(r.try>0&&r.usd<0);
 assert.equal(r.btc,null);
});
const Shopping=require("../finance-shopping");
const Records=require("../finance-records");
test("same brand normalizes package price, while free lines vanish after deleting the last expense",()=>{
 const line={id:1,name:"Süt 500 ml",brand:"Örnek",quantity:2,unit:"adet",net:5000,gross:6000,discount:1000,transactionId:"txn"};
 assert.equal(Shopping.comparable(line).price,5000);
 assert.notEqual(Shopping.comparable(line).key,Shopping.comparable({...line,name:"Süt 1 L",quantity:1}).key);
 assert.equal(Shopping.comparable(line).key,Shopping.comparable({...line,name:"SUT 0,5 LT"}).key);
 const receipt={id:"receipt",store:"Market",lines:[line,{id:2,name:"Hediye",net:0}]};
 assert.equal(Shopping.activeLines([receipt,receipt],[{id:"txn",type:"expense",amount:50,description:"Market · Süt 500 ml",date:"2026-11-01"}]).length,2);
 assert.deepEqual(Shopping.activeLines([receipt],[]),[]);
 const edited=Shopping.activeLines([receipt],[{id:"txn",type:"expense",amount:45,description:"Market · Süt 500 ml",date:"2026-11-02"}])[0];
 assert.deepEqual([edited.net,edited.discount],[4500,null]);
});
test("fixed basket suppresses small samples and uses previous quantities",()=>{
 const make=(name,quantity,net)=>({name,quantity,net,unit:"adet",brand:"A"});
 const prior=[make("Süt",2,200),make("Ekmek",1,100),make("Pirinç",1,100)];
 const after=[make("Süt",1,200),make("Ekmek",1,100),make("Pirinç",1,100)];
 assert.equal(Shopping.basket(prior,after).change,.5);
 assert.equal(Shopping.basket(prior.slice(1),after),null);
});
test("October–December demo receipts produce weighted baskets and searchable unbranded prices",()=>{
 const names=["SÜT","Ekmek","Pirinç","Makarna","Yumurta 10'lu","Yoğurt"];
 const receipts=[
  ["2026-10-13",76,12,70,24,150,80],["2026-11-13",82,14,78,27,165,90],
  ["2026-12-03",84,14,80,28,170,92],["2026-12-08",88,15,82,29,175,96],["2026-12-13",90,15,85,30,180,100]
 ].map(([date,...costs],i)=>costs.map((net,index)=>({date,store:"Market "+(i%2),receiptId:String(i),name:names[index],quantity:index===0?2:1,unit:"adet",net:net*100,discount:i===4&&index===0?8000:0})));
 const [[oct],[nov],[dec1],[dec2],[dec3]]=receipts.map(rows=>[rows]);
 const december=Shopping.between(receipts.flat(),Shopping.range("month","2026-12-14"));
 assert.equal(december.reduce((sum,row)=>sum+row.net,0),145300);
 assert.equal(december.reduce((sum,row)=>sum+row.discount,0),8000);
 assert.equal(receipts.flat().reduce((sum,row)=>sum+row.net,0),232100);
 for(const [base,current,expected] of [[oct,nov,10.68],[nov,dec3,9.65],[oct,dec3,21.36],[dec1,dec3,6.84],[nov,december,6.21]]){
  const basket=Shopping.basket(base,current);
  assert.equal(basket.count,6);
  assert.equal(Number((basket.change*100).toFixed(2)),expected);
 }
 const milk=[oct,nov,dec1,dec2,dec3].map(([row])=>({...row,...Shopping.comparable(row)}));
 assert.deepEqual(milk.map(row=>row.price),[3800,4100,4200,4400,4500]);
 assert.equal((Shopping.statistics(milk).rate*100).toFixed(2),"18.42");
 const milkPack=name=>Shopping.comparable({name,unit:"adet",quantity:1,net:4500});
 assert.equal(milkPack("SÜT 1L").key,milkPack("SUT 1000 ML").key);
 assert.notEqual(milkPack("Yumurta 10'lu").key,milkPack("Yumurta 15'li").key);
 assert.deepEqual(Shopping.range("1","2026-03-31"),["2026-02-28","2026-03-31"]);
});
test("revision merge is deterministic and old backup cannot revive a record",()=>{
 const first={id:"a",kind:"receipt",updatedAt:"2026-11-02T00:00:00Z",value:1};
 const deleted={...first,deleted:true};
 assert.deepEqual(Records.read(Records.envelope(Records.merge([deleted],[first]))),[deleted]);
 assert.deepEqual(Records.read({version:2,records:[first]}),[]);
});
const Planning=require("../finance-planning");
test("loan schedules round interest, detect negative amortization and support early payments",()=>{
 const inputs={principal:100000,annual:.12,payment:10000};
 const regular=Planning.loan(inputs),early=Planning.loan({...inputs,extra:5000});
 assert.equal(regular.schedule[0].interest,1000);
 assert.ok(early.settled&&early.total<regular.total);
 assert.equal(Planning.loan({...inputs,payment:1000}).negative,true);
 assert.equal(Planning.paymentFor(10000,0,12),834);
});
test("property uses equity, annual vacancy and financing cash flows",()=>{
 const inputs={price:1000000,rent:10000,rentGrowth:0,appreciation:0,vacancy:2,annualCost:20000,closing:0,alternative:0};
 const empty=Planning.property({...inputs,vacancy:12});
 assert.equal(empty.years[0].flow,-20000);
 assert.equal(empty.amortization,null);
 const r=Planning.property(inputs);
 assert.equal(r.net,80000);
 assert.equal(r.years[4].gain,400000);
 assert.equal(r.years[4].alternative,1000000);
 const leveraged=Planning.property({...inputs,credit:400000,annual:0,term:12});
 assert.equal(leveraged.initial,600000);
 assert.equal(leveraged.years[0].flow,-320000);
});
test("decimal lira inputs round to integer cents without binary midpoint errors",()=>{
 const {cents}=require("../finance-math");
 assert.deepEqual([cents("1.005"),cents("-1.005"),cents("12345.12"),cents("0.01")],[101,-101,1234512,1]);
 assert.throws(()=>cents("1e100"),/geçerli aralık/);
});
test("risk needs seven aligned months and contribution estimates need two recorded periods",()=>{
 const {valuesRisk,contributionPace}=require("../finance-analysis");
 assert.equal(valuesRisk([1,2,3]),null);
 assert.equal(valuesRisk([100,100,100,100,100,100,100]).volatility,0);
 const keys=["2026-08","2026-09","2026-10"];
 assert.equal(contributionPace([{date:"2026-08-01",amount:100}],keys),null);
 assert.equal(contributionPace([{date:"2026-08-01",amount:100},{date:"2026-09-01",amount:200}],keys),100);
});
