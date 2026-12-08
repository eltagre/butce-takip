"use strict";

const InvestmentEngine=(()=>{
 const DAY=86400000, GRAMS=31.1034768;
 const date=value=>{
  const text=String(value).slice(0,10),stamp=Date.parse(text+"T00:00:00Z");
  return Number.isFinite(stamp)&&new Date(stamp).toISOString().slice(0,10)===text?text:null;
 };
 const stamp=value=>Date.parse(value+"T00:00:00Z");
 const cents=value=>{
  const result=Math.round(value*100);
  if(!Number.isSafeInteger(result))throw Error("Tutar hesaplama sınırını aşıyor.");
  return result;
 };
 function series(rows){
  const result=new Map();
  for(const row of rows||[]){
   const [raw,value,provenance]=row, day=date(raw), price=Number(value);
   if(!day||!(Number.isFinite(price)&&price>0))continue;
   if(result.has(day)&&result.get(day)[1]!==price)throw Error(day+" için çelişkili kapanış fiyatı.");
   result.set(day,[day,price,provenance]);
  }
  return [...result.values()].sort((a,b)=>a[0].localeCompare(b[0]));
 }
 function atOrBefore(rows,day,maxAge=7){
  let lo=0,hi=rows.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(rows[mid][0]<=day)lo=mid+1;else hi=mid;}
  const row=rows[lo-1];
  return row&&(stamp(day)-stamp(row[0]))/DAY<=maxAge?row:null;
 }
 function toTry(prices,fx=[],divider=1,alreadyTry=false){
  return series(prices).flatMap(([day,price])=>{
   const rate=alreadyTry?[day,1]:atOrBefore(fx,day);
   return rate?[[day,price*rate[1]/divider,{sourceDate:day,price,fx:alreadyTry?null:rate[1],fxDate:alreadyTry?null:rate[0]}]]:[];
  });
 }
 function deposit({principal,annual,tax,days,basis=365,cycles=1,renewal=annual,compound=true}){
  if(![principal,annual,tax,renewal].every(Number.isFinite)||principal<0||annual<0||renewal<0||tax<0||tax>1||
   !Number.isInteger(days)||days<1||![360,365,366].includes(basis)||!Number.isInteger(cycles)||cycles<1||cycles>1200)throw Error("Mevduat varsayımları geçersiz.");
  let balance=cents(principal), paid=0;
  const periods=[];
  for(let i=0;i<cycles;i++){
   const gross=Math.round(balance*(i?renewal:annual)*days/basis),withheld=Math.round(gross*tax),net=gross-withheld;
   if(compound)balance+=net;else paid+=net;
   periods.push({gross:gross/100,tax:withheld/100,net:net/100,balance:balance/100,paid:paid/100});
  }
  return {periods,total:(balance+paid)/100};
 }
 function simulateDeposit({start,end,capital,contribution=0,frequency="none",fee=0,inflation=null,annual,tax,days,renewal=annual,compound=true}){
  if(!date(start)||!date(end)||start>=end||![capital,contribution,fee].every(Number.isFinite)||capital<=0||contribution<0||fee<0||fee>=1||
   inflation!==null&&(!Number.isFinite(inflation)||inflation<=-1))throw Error("Mevduat senaryosu girdilerini kontrol et.");
  const duration=Math.round((stamp(end)-stamp(start))/DAY);
  if(duration>7306)throw Error("Mevduat senaryosu en fazla 20 yıl olabilir.");
  const vintages=[],points=[],books=new Map();
  const params={annual,tax,days,renewal,compound};
  let prior=null,invested=0,fees=0,lastMonth="",factor=1,peak=1,mdd=0;
  function book(principal){
   if(books.has(principal))return books.get(principal);
   deposit({...params,principal});
   const balances=[{balance:cents(principal),cash:0}];
   for(let i=0;i<Math.floor(duration/days);i++){
    const old=balances.at(-1),gross=Math.round(old.balance*(i?renewal:annual)*days/365),net=gross-Math.round(gross*tax);
    balances.push(compound?{balance:old.balance+net,cash:old.cash}:{balance:old.balance,cash:old.cash+net});
   }
   books.set(principal,balances);return balances;
  }
  for(let age=0;age<=duration;age++){
   const day=new Date(stamp(start)+age*DAY).toISOString().slice(0,10),month=day.slice(0,7);
   const flow=age===0?cents(capital):frequency==="monthly"&&month!==lastMonth?cents(contribution):0;
   if(flow){
    const principal=Math.round(flow*(1-fee));invested+=flow;fees+=flow-principal;
    vintages.push({start:age,balances:book(principal/100)});
   }
   const value=vintages.reduce((sum,item)=>{
    const period=Math.floor((age-item.start)/days),part=(age-item.start)%days,base=item.balances[period];
    const gross=Math.round(base.balance*(period?renewal:annual)*part/365);
    return sum+base.balance+base.cash+gross-Math.round(gross*tax);
   },0);
   if(!Number.isSafeInteger(value))throw Error("Mevduat senaryosu hesaplama sınırını aşıyor.");
   factor=prior>0?factor*(value-flow)/prior:value/invested;peak=Math.max(peak,factor);mdd=Math.min(mdd,factor/peak-1);
   points.push({date:day,value:value/100,invested:invested/100,gain:(value-invested)/100,return:(value-invested)/invested,flow:flow/100,quotes:[]});
   prior=value;lastMonth=month;
  }
  const last=points.at(-1);
  return {start,end,points,curve:points.map(p=>[p.date,p.value]),final:last.value,invested:last.invested,totalReturn:last.return,
   twr:factor-1,cagr:factor**(365.2425/duration)-1,mdd,fees:fees/100,real:inflation===null?null:factor/(1+inflation)-1,hypothetical:true};
 }
 function run({rows,history,start,end,capital,contribution=0,frequency="none",rebalance="none",fee=0,inflation=null,requireDaily=true}){
  if(!date(start)||!date(end)||start>=end)throw Error("Başlangıç ve bitiş tarihlerini kontrol et.");
  if(![capital,contribution,fee].every(Number.isFinite)||capital<=0||contribution<0||fee<0||fee>=1||
    (inflation!==null&&(!Number.isFinite(inflation)||inflation<=-1)))throw Error("Sermaye, katkı, komisyon veya TÜFE geçersiz.");
  const weights=new Map();
  for(const row of rows){
   const symbol=String(row.symbol||"").trim().toUpperCase(), weight=Number(row.weight);
   if(symbol&&Number.isFinite(weight)&&weight>0)weights.set(symbol,(weights.get(symbol)||0)+weight);
  }
  if(!weights.size)throw Error("Portföy ağırlığı yok.");
  const totalWeight=[...weights.values()].reduce((a,b)=>a+b,0);
  const symbols=[...weights.keys()];
  const maps=symbols.map(symbol=>new Map(series(history[symbol]).filter(([day])=>day>=start&&day<=end).map(r=>[r[0],r])));
  const dates=[...maps[0].keys()].filter(day=>maps.every(m=>m.has(day)));
  if(dates.length<2||stamp(dates[0])-stamp(start)>7*DAY||stamp(end)-stamp(dates.at(-1))>7*DAY)
   throw Error("Seçilen dönemin uçlarında yeterli ortak fiyat yok.");
  if(requireDaily&&dates.some((day,i)=>i&&stamp(day)-stamp(dates[i-1])>7*DAY))throw Error("Ortak fiyat geçmişinde 7 günü aşan boşluk var.");
  let invested=0,fees=0,lastMonth="",lastYear="",units=symbols.map(()=>0),factor=1,peak=1,mdd=0,prior=null;
  const points=[];
  for(const day of dates){
   const month=day.slice(0,7), year=day.slice(0,4), first=!points.length;
   const quotes=maps.map(map=>map.get(day));
   const prices=quotes.map(q=>q[1]);
   const flow=first?cents(capital):frequency==="monthly"&&month!==lastMonth?cents(contribution):0;
   const buy=flow*(1-fee);
   invested+=flow;fees+=flow-buy;
   units=units.map((quantity,i)=>quantity+buy/100*(weights.get(symbols[i])/totalWeight)/prices[i]);
   if(!first&&((rebalance==="monthly"&&month!==lastMonth)||(rebalance==="yearly"&&year!==lastYear))){
    const amounts=units.map((qty,i)=>qty*prices[i]);
    const value=amounts.reduce((sum,n)=>sum+n,0);
    const target=symbols.map(symbol=>value*weights.get(symbol)/totalWeight);
    const turnover=target.reduce((sum,n,i)=>sum+Math.abs(n-amounts[i]),0);
    const charge=turnover*fee;
    fees+=charge*100;
    units=target.map((n,i)=>n*(value-charge)/value/prices[i]);
   }
   const value=cents(units.reduce((sum,quantity,i)=>sum+quantity*prices[i],0));
   if(prior!==null&&prior>0)factor*=(value-flow)/prior;
   else factor=value/flow;
   peak=Math.max(peak,factor);mdd=Math.min(mdd,factor/peak-1);
   points.push({date:day,value:value/100,invested:invested/100,gain:(value-invested)/100,return:(value-invested)/invested,
    flow:flow/100,quotes:quotes.map((q,i)=>({symbol:symbols[i],value:q[1],...(q[2]||{})}))});
   prior=value;lastMonth=month;lastYear=year;
  }
  const first=points[0], last=points.at(-1), elapsed=(stamp(last.date)-stamp(first.date))/DAY;
  return {points,curve:points.map(p=>[p.date,p.value]),start:first.date,end:last.date,final:last.value,invested:last.invested,
   totalReturn:last.return,cagr:factor**(365.2425/elapsed)-1,mdd,twr:factor-1,fees:Math.round(fees)/100,
   real:inflation===null?null:factor/(1+inflation)-1};
 }
 return {date,series,atOrBefore,toTry,deposit,simulateDeposit,run,GRAMS};
})();
if(typeof module!=="undefined")module.exports=InvestmentEngine;
