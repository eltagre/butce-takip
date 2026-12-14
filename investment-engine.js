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
 const addDays=(day,days)=>new Date(stamp(day)+days*DAY).toISOString().slice(0,10);
 function addMonths(day,months){
  const base=new Date(stamp(day)),original=base.getUTCDate();
  base.setUTCDate(1);
  base.setUTCMonth(base.getUTCMonth()+months);
  const last=new Date(Date.UTC(base.getUTCFullYear(),base.getUTCMonth()+1,0)).getUTCDate();
  base.setUTCDate(Math.min(original,last));
  return base.toISOString().slice(0,10);
 }
 const validTerm=days=>Number.isInteger(days)&&days>=1&&days<=3650;
 function depositSeries(start,days){
  if(!date(start)||!validTerm(days))throw Error("Mevduat vadesi 1–3650 gün olmalı.");
  const end=addDays(start,days);
  const index=[1,3,6,12].findIndex(months=>end<=addMonths(start,months));
  return "TP.TRY.MT0"+(index===-1?5:index+1);
 }

 // GİB Geçici 67 rehberi. Standart TL vadeli mevduat, açılış/yenileme tarihine göre.
 const taxSchedule=[
  ["2013-01-02",[.15,.12,.10]], ["2020-09-30",[.05,.03,0]],
  ["2024-05-01",[.075,.05,.025]], ["2024-11-01",[.10,.075,.05]],
  ["2025-02-01",[.15,.12,.10]], ["2025-07-09",[.175,.15,.10]]
 ];
 function depositTax(start,days){
  if(!date(start)||!validTerm(days))throw Error("Stopaj için geçerli açılış tarihi ve vade gerekli.");
  const rule=taxSchedule.findLast(([day])=>day<=start);
  if(!rule)throw Error("Bu tarih için doğrulanmış TL mevduat stopaj oranı yok. Manuel stopaj seç.");
  const end=addDays(start,days);
  return rule[1][end<=addMonths(start,6)?0:end<=addMonths(start,12)?1:2];
 }
 function depositQuote(history,code,day,asOf=day+"T23:59:59+03:00"){
  const cutoff=Date.parse(asOf);
  if(!date(day)||!Number.isFinite(cutoff))return null;
  const values=history?.[code]||[];
  // EVDS observations are dated by reference period. Only calendar-verified publications qualify.
  const quote=values.filter(row=>date(row.date)&&row.date<=day&&
   /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(row.publishedAt)&&
   Date.parse(row.publishedAt)>stamp(row.date)&&Date.parse(row.publishedAt)<=cutoff&&
   Number.isFinite(row.rate)&&row.rate>=0).reduce((latest,row)=>!latest||row.date>latest.date?row:latest,null);
  return quote&&(stamp(day)-stamp(quote.date))/DAY<=24?quote:null;
 }

 function cashFlowMap(cashFlows,start,end,allowed){
  const map=new Map();
  for(const {date:day,amount} of cashFlows){
   if(!date(day)||day<=start||day>end||!Number.isFinite(amount)||amount===0||map.has(day)||allowed&&!allowed.has(day))
    throw Error("Özel nakit akışı için dönem içinde geçerli ve benzersiz bir işlem günü seç.");
   map.set(day,cents(amount));
  }
  return map;
 }
 function simulateDeposit({start,end,capital,contribution=0,frequency="none",fee=0,inflation=null,
   rateMode="manual",taxMode="manual",annual,tax,days,contributionDays=days,renewal=annual,
   rateChanges=[],history,compound=true,basis=365,flowDates=null,valuationDates=null,cashFlows=[]}){
  if(!date(start)||!date(end)||start>=end||![capital,contribution,fee].every(Number.isFinite)||capital<=0||contribution<0||
   fee<0||fee>=1||!validTerm(days)||!validTerm(contributionDays)||![360,365,366].includes(basis)||
   !["manual","evds"].includes(rateMode)||!["manual","historical"].includes(taxMode)||
   rateMode==="manual"&&(![annual,renewal].every(r=>Number.isFinite(r)&&r>=0)||
    rateChanges.some(r=>!date(r.date)||!Number.isFinite(r.rate)||r.rate<0)||
    new Set(rateChanges.map(r=>r.date)).size!==rateChanges.length)||
   taxMode==="manual"&&(!Number.isFinite(tax)||tax<0||tax>1)||
   inflation!==null&&(!Number.isFinite(inflation)||inflation<=-1))throw Error("Mevduat senaryosu girdilerini kontrol et.");
  const duration=(stamp(end)-stamp(start))/DAY;
  if(duration>7306)throw Error("Mevduat senaryosu en fazla 20 yıl olabilir.");
  if(duration/days+(frequency==="monthly"&&contribution>0?duration**2/(50*contributionDays):0)>120000)
   throw Error("Bu tarih ve katkı aralığı çok fazla vade üretiyor. Daha kısa aralık seç.");
  const changes=[...rateChanges].sort((a,b)=>a.date.localeCompare(b.date));
  const vintages=[],points=[],periods=[];
  const contributions=flowDates&&new Set(flowDates), samples=valuationDates&&new Set(valuationDates);
  const extraFlows=cashFlowMap(cashFlows,start,end,samples);
  if([...extraFlows.values()].some(n=>n<0))throw Error("Mevduat çekimi için vade bozma ve banka koşulları gerekir. Bu senaryoda yalnız ek katkı kullanılabilir.");
  let prior=null,invested=0,fees=0,lastMonth="",factor=1,peak=1,mdd=0;
  function open(vintage,day){
   const series=rateMode==="evds"?depositSeries(day,vintage.days):null;
   const quote=series?depositQuote(history,series,day):null;
   if(series&&!quote)throw Error(day+" için yayımlanmış güncel TCMB faizi bulunamadı ("+series+").");
   const manual=changes.findLast(r=>r.date<=day)?.rate??(vintage.cycle?renewal:annual);
   const rate=quote?quote.rate/100:manual;
   const withheld=taxMode==="historical"?depositTax(day,vintage.days):tax;
   // EVDS is annual effective. Convert once to a locked period rate before prorating accrued interest.
   const fraction=quote?Math.expm1(Math.log1p(rate)*vintage.days/basis):rate*vintage.days/basis;
   vintage.term={start:day,end:addDays(day,vintage.days),series,quote,rate,withheld,fraction,principal:vintage.balance};
  }
  function amounts(vintage,elapsed){
   const {term,days}=vintage;
   const gross=Math.round(term.principal*term.fraction*elapsed/days),tax=Math.round(gross*term.withheld);
   return {gross,tax,net:gross-tax};
  }
  function record(vintage,interest,estimated,asOf){
   const {term,id}=vintage;
   periods.push({id,start:term.start,end:term.end,asOf,estimate:estimated,series:term.series,
    reference:term.quote?.date??null,publishedAt:term.quote?.publishedAt??null,rate:term.rate,
    taxRate:term.withheld,principal:term.principal/100,gross:interest.gross/100,tax:interest.tax/100,
    net:interest.net/100,balance:(compound?term.principal+interest.net:term.principal)/100});
  }
  let realized=0,estimated=0;
  for(let age=0;age<=duration;age++){
   const day=addDays(start,age),month=day.slice(0,7);
   const flow=age===0?cents(capital):frequency==="monthly"&&
    (contributions?contributions.has(day):month!==lastMonth)?cents(contribution)+(extraFlows.get(day)||0):(extraFlows.get(day)||0);
   if(flow){
    const principal=Math.round(flow*(1-fee));invested+=flow;fees+=flow-principal;
    const vintage={id:vintages.length+1,balance:principal,cash:0,days:age===0?days:contributionDays,cycle:0};
    if(day<end)open(vintage,day);
    vintages.push(vintage);
   }
   estimated=0;
   let value=0;
   for(const vintage of vintages){
    if(vintage.term?.end===day){
     const interest=amounts(vintage,vintage.days);
     record(vintage,interest,false,day);
     realized+=interest.net;
     if(compound)vintage.balance+=interest.net;else vintage.cash+=interest.net;
     vintage.cycle++;
     vintage.term=null;
     if(day<end)open(vintage,day);
    }
    if(vintage.term){
     const elapsed=(stamp(day)-stamp(vintage.term.start))/DAY;
     const interest=amounts(vintage,elapsed);
     estimated+=interest.net;
     if(day===end&&elapsed>0)record(vintage,interest,true,day);
    }
    value+=vintage.balance+vintage.cash;
   }
   value+=estimated;
   if(!Number.isSafeInteger(value))throw Error("Mevduat senaryosu hesaplama sınırını aşıyor.");
   if(!samples||samples.has(day)){
    factor=prior>0?factor*(value-flow)/prior:value/invested;peak=Math.max(peak,factor);mdd=Math.min(mdd,factor/peak-1);
    points.push({date:day,value:value/100,invested:invested/100,gain:(value-invested)/100,return:(value-invested)/invested,flow:flow/100,quotes:[]});
    prior=value;
   }
   lastMonth=month;
  }
  const last=points.at(-1);
  return {start,end,points,curve:points.map(p=>[p.date,p.value]),final:last.value,invested:last.invested,totalReturn:last.return,
   twr:factor-1,cagr:factor**(365.2425/duration)-1,mdd,fees:fees/100,real:inflation===null?null:factor/(1+inflation)-1,
   hypothetical:true,rateMode,periods,estimatedInterest:estimated/100,realizedInterest:realized/100,settledValue:(cents(last.value)-estimated)/100};
 }
 function calendar(histories,start,end,requireDaily=true){
  const sets=histories.map(rows=>new Set(series(rows).filter(([day])=>day>=start&&day<=end).map(([day])=>day)));
  const days=[...(sets[0]||[])].filter(day=>sets.every(set=>set.has(day)));
  if(days.length<2||stamp(days[0])-stamp(start)>7*DAY||stamp(end)-stamp(days.at(-1))>7*DAY||
   requireDaily&&days.some((day,i)=>i>0&&stamp(day)-stamp(days[i-1])>7*DAY))throw Error("Varlıklar için yeterli ortak işlem günü bulunamadı.");
  return days;
 }
 function run({rows,history,start,end,capital,contribution=0,frequency="none",rebalance="none",fee=0,inflation=null,requireDaily=true,valuationDates=null,cashFlows=[]}){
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
  const dates=(valuationDates||[...maps[0].keys()]).filter(day=>maps.every(m=>m.has(day)));
  if(dates.length<2||stamp(dates[0])-stamp(start)>7*DAY||stamp(end)-stamp(dates.at(-1))>7*DAY)
   throw Error("Seçilen dönemin uçlarında yeterli ortak fiyat yok.");
  if(requireDaily&&dates.some((day,i)=>i&&stamp(day)-stamp(dates[i-1])>7*DAY))throw Error("Ortak fiyat geçmişinde 7 günü aşan boşluk var.");
  const extraFlows=cashFlowMap(cashFlows,dates[0],dates.at(-1),new Set(dates));
  let invested=0,contributed=0,withdrawn=0,fees=0,lastMonth="",lastYear="",units=symbols.map(()=>0),factor=1,peak=1,mdd=0,prior=null;
  const points=[];
  for(const day of dates){
   const month=day.slice(0,7), year=day.slice(0,4), first=!points.length;
   const quotes=maps.map(map=>map.get(day));
   const prices=quotes.map(q=>q[1]);

   const regular=first?cents(capital):frequency==="monthly"&&month!==lastMonth?cents(contribution):0;
   const custom=extraFlows.get(day)||0,deposit=regular+Math.max(0,custom),withdrawal=Math.max(0,-custom);
   const flow=deposit-withdrawal, buy=deposit*(1-fee);
   invested+=flow;contributed+=deposit;withdrawn+=withdrawal;fees+=deposit-buy;
   units=units.map((quantity,i)=>quantity+buy/100*(weights.get(symbols[i])/totalWeight)/prices[i]);
   if(withdrawal){
    const value=units.reduce((sum,qty,i)=>sum+qty*prices[i]*100,0),sale=withdrawal/(1-fee);
    if(sale>value+.000001)throw Error(day+" tarihinde portföy değeri çekim için yetersiz.");
    units=units.map(qty=>qty*Math.max(0,1-sale/value));
    fees+=sale-withdrawal;
   }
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
   else if(flow>0)factor*=value/flow;
   peak=Math.max(peak,factor);mdd=Math.min(mdd,factor/peak-1);
   points.push({date:day,value:value/100,invested:invested/100,gain:(value-invested)/100,return:contributed?(value-invested)/contributed:null,
    flow:flow/100,inflow:deposit/100,outflow:withdrawal/100,quotes:quotes.map((q,i)=>({symbol:symbols[i],value:q[1],...(q[2]||{})}))});
   prior=value;lastMonth=month;lastYear=year;
  }
  const first=points[0], last=points.at(-1), elapsed=(stamp(last.date)-stamp(first.date))/DAY;
  return {points,curve:points.map(p=>[p.date,p.value]),start:first.date,end:last.date,final:last.value,invested:last.invested,
   totalReturn:last.return,contributed:contributed/100,withdrawn:withdrawn/100,cagr:factor**(365.2425/elapsed)-1,mdd,twr:factor-1,fees:Math.round(fees)/100,
   real:inflation===null?null:factor/(1+inflation)-1};
 }

 const measureModes={nominal:"Nominal TL",real:"Reel TL",usd:"USD",gold:"Gram altın"};
 function measure(result,benchmark={}){
  const histories=Object.fromEntries(["usd","gold","cpi"].map(key=>{
   try{return [key,series(benchmark[key])];}catch{return [key,[]];}
  }));
  const months=new Map(histories.cpi.map(row=>[row[0].slice(0,7),row]));
  const first=result.points[0],last=result.points.at(-1);
  const origin=months.get(first.date.slice(0,7));
  const quote=(key,day)=>key==="cpi"?months.get(day.slice(0,7)):atOrBefore(histories[key],day,7);
  const metrics={};
  for(const [mode,name] of Object.entries(measureModes)){
   const key=mode==="real"?"cpi":mode;
   let invested=0,contributed=0,withdrawn=0,prior=null,factor=1,completeFlows=true,completePath=true;
   const points=result.points.map((p,index)=>{
    const observed=mode==="nominal"?null:quote(key,p.date);
    const scale=mode==="nominal"?1:mode==="real"&&origin&&observed?origin[1]/observed[1]:
     mode!=="real"&&observed?1/observed[1]:null;
    const flow=scale===null&&p.flow?null:p.flow*(scale??0);
    if(scale===null&&(p.inflow||p.outflow||p.flow))completeFlows=false;else{
     invested+=flow||0;contributed+=(p.inflow??Math.max(0,p.flow))*(scale??0);withdrawn+=(p.outflow??Math.max(0,-p.flow))*(scale??0);
    }
    const value=scale===null?null:p.value*scale;
    if(value===null)completePath=false;
    else if(index===0&&flow>0)factor=value/flow;
    else if(prior>0&&flow!==null)factor*=(value-flow)/prior;
    else if(prior===0&&flow>0)factor*=value/flow;
    else if(prior!==0||value!==0||flow!==0)completePath=false;
    prior=value;
    const gain=value===null||!completeFlows?null:value-invested;
    return {...p,value,flow,invested:completeFlows?invested:null,gain,return:gain===null||!(contributed>0)?null:gain/contributed,
     twr:completePath?factor-1:null,benchmarkDate:observed?.[0]||null};
   });
   const opening=points[0],closing=points.at(-1);
   metrics[mode]={name,points,start:opening.value,end:closing.value,invested:closing.invested,
    gain:closing.gain,simple:closing.return,twr:closing.twr,
    contributed:completeFlows?contributed:null,withdrawn:completeFlows?withdrawn:null};
  }
  const changes=Object.fromEntries(["usd","gold","cpi"].map(key=>{
   const start=quote(key,first.date),exactEnd=quote(key,last.date);
   const reported=key==="cpi"&&!exactEnd&&start?atOrBefore(histories.cpi,last.date,62):null;
   const end=exactEnd||(reported&&reported[0]>=start[0]?reported:null);
   return [key,{start:start?.[0]??null,end:end?.[0]??null,partial:!exactEnd&&Boolean(end),change:start&&end?end[1]/start[1]-1:null}];
  }));
  const covered=metrics.real.points.findLast(p=>Number.isFinite(p.value)&&Number.isFinite(p.invested));
  const provisionalReal=metrics.real.end===null&&covered?covered:null;
  return {...result,metrics,changes,provisionalReal,benchmarkSource:benchmark.sources||{},benchmarkErrors:benchmark.errors||{},
   benchmarkFetchedAt:benchmark.fetchedAt||null};
 }
 return {measure,date,series,atOrBefore,toTry,deposit,simulateDeposit,depositSeries,depositTax,depositQuote,addDays,calendar,run,GRAMS};
})();
if(typeof module!=="undefined")module.exports=InvestmentEngine;
