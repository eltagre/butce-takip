"use strict";

const FinanceShopping = (() => {
 function canonical(text){
  return String(text||"").toLocaleLowerCase("tr-TR").normalize("NFD").replace(/\p{Diacritic}/gu,"").replace(/ı/g,"i")
   .replace(/\b(?:litre|ltr|lt)\b/g,"l").replace(/\b(?:gram|gr)\b/g,"g").replace(/\bmililitre\b/g,"ml")
   .replace(/\bkilogram\b/g,"kg").replace(/\s+/g," ").trim();
 }
 function comparable(row){
  const raw=canonical(row.name), identity=canonical(row.catalogName), brand=canonical(row.brand);
  const packagePattern=/(\d+(?:[,.]\d+)?)\s*(kg|g|ml|cl|l)\b/;
  const eggPattern=/\b(\d+)\s*['’]?\s*l[ui]\b/;
  const packageSize=packagePattern.exec(raw), eggs=/\byumurta\b/.test(raw)?eggPattern.exec(raw):null;
  const conversions={kg:[1,"kg"],g:[.001,"kg"],l:[1,"l"],ml:[.001,"l"],cl:[.01,"l"],adet:[1,"adet"]};
  const unit=canonical(row.unit), quantity=Number(row.quantity);
  let effective=quantity, converted=conversions[unit], name=raw;
  if(packageSize&&unit==="adet"){
   converted=conversions[packageSize[2]];
   effective*=Number(packageSize[1].replace(",","."));name=name.replace(packageSize[0]," ").trim();
  }
  if(eggs&&unit==="adet"){effective*=Number(eggs[1]);name=name.replace(eggs[0]," ").trim();}
  if(!converted||!(effective>0)||!name||!Number.isFinite(row.net))return null;
  const size=effective*converted[0];
  const pack=packageSize&&unit==="adet"?Number(packageSize[1].replace(",","."))*converted[0]:eggs&&unit==="adet"?Number(eggs[1]):null;
  const label=row.catalogName||row.name;
  const product=identity.replace(packagePattern," ").replace(eggs?eggPattern:/$^/," ").trim()||name;
  const family=JSON.stringify([product,brand,converted[1]]);
  return {key:JSON.stringify([family,pack]),family,pack,label,size,unit:converted[1],price:row.net/size};
 }
 function activeLines(receipts,transactions){
  const transactionsById=new Map(transactions.filter(t=>t.type==="expense").map(t=>[t.id,t]));
  const unique=new Map();
  for(const receipt of receipts){
   const available=receipt.lines.filter(line=>line.transactionId&&transactionsById.has(line.transactionId));
   if(!available.length)continue;
   for(const line of receipt.lines){
    const t=line.transactionId?transactionsById.get(line.transactionId):transactionsById.get(available[0].transactionId);
    if(!t||line.transactionId&&unique.has(line.transactionId))continue;
    const net=line.transactionId?Math.round(t.amount*100):0;
    const prefix=receipt.store+" · ";
    const description=t.description||"";
    const edited=!!line.transactionId&&description!==prefix+line.name;
    const updated={...line,date:t.date,store:receipt.store,receiptId:receipt.id,confidence:receipt.confidence,net,
     gross:net!==line.net?null:line.gross,discount:net!==line.net?null:line.discount,
     name:edited?(description.startsWith(prefix)?description.slice(prefix.length):description||line.name):line.name,
     brand:edited?"":line.brand,quantity:edited?null:line.quantity,catalogName:edited?"":line.catalogName};
    unique.set(line.transactionId||receipt.id+":"+line.id,updated);
   }
  }
  return [...unique.values()].sort((a,b)=>a.date.localeCompare(b.date));
 }
 function basket(previous,current){
  const aggregate=rows=>{
   const groups=new Map();
   for(const row of rows){
    const entry=comparable(row);
   if(!entry||row.net<=0)continue;
    const group=groups.get(entry.key)||{quantity:0,cost:0};
    group.quantity+=entry.size;group.cost+=row.net;groups.set(entry.key,group);
   }
   return groups;
  };
  const base=aggregate(previous), latest=aggregate(current);
  const matched=[...base].filter(([key])=>latest.has(key));
  let oldCost=0,newCost=0;
  const items=[];
  for(const [key,old] of matched){
   const now=latest.get(key), cost=old.quantity*now.cost/now.quantity;
   oldCost+=old.cost;newCost+=cost;
   items.push({key,quantity:old.quantity,basePrice:old.cost/old.quantity,currentPrice:now.cost/now.quantity,baseCost:old.cost,currentCost:cost,change:cost/old.cost-1});
  }
  return {count:matched.length,change:matched.length>=3?newCost/oldCost-1:null,oldCost,newCost,items,excluded:[...new Set([...base.keys(),...latest.keys()])].filter(key=>!base.has(key)||!latest.has(key))};
 }
 function statistics(rows){
  if(!rows.length)return null;
  const quantity=rows.reduce((total,row)=>total+row.size,0), spent=rows.reduce((total,row)=>total+row.net,0);
  const first=rows[0].price,last=rows.at(-1).price;
  return {first,last,average:spent/quantity,min:Math.min(...rows.map(row=>row.price)),max:Math.max(...rows.map(row=>row.price)),
   change:last-first,rate:first>0?last/first-1:null,quantity,spent,days:new Set(rows.map(row=>row.date)).size,markets:new Set(rows.map(row=>row.store)).size};
 }
 function monthShift(month,amount){
  const [year,index]=month.split("-").map(Number);
  return new Date(Date.UTC(year,index-1+amount,1)).toISOString().slice(0,7);
 }
 function monthRange(month){return [month+"-01",new Date(Date.parse(monthShift(month,1)+"-01")-86400000).toISOString().slice(0,10)];}
 function range(mode,date,from,to){
  const month=date.slice(0,7),year=date.slice(0,4);
  if(mode==="custom")return [from,to];
  if(mode==="all")return ["0001-01-01",date];
  if(mode==="previous")return monthRange(monthShift(month,-1));
  if(mode==="year")return [year+"-01-01",date];
  if(mode==="lastYear")return [(Number(year)-1)+"-01-01",(Number(year)-1)+"-12-31"];
  if(mode==="month")return [month+"-01",date];
  const past=monthShift(month,-Number(mode));
  return [past+"-"+String(Math.min(Number(date.slice(-2)),Number(monthRange(past)[1].slice(-2)))).padStart(2,"0"),date];
 }
 const between=(rows,[start,end])=>rows.filter(row=>row.date>=start&&row.date<=end);
 return {canonical,comparable,activeLines,basket:(base,current)=>{const result=basket(base,current);return result.change===null?null:result;},
  basketDetails:basket,statistics,monthShift,monthRange,range,between};
})();
if(typeof module!=="undefined")module.exports=FinanceShopping;
