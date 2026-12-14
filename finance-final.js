"use strict";

const FinanceFinal=(()=>{
 const date=value=>typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&
  Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value?value:null;
 const stamp=day=>Date.parse(day+"T00:00:00Z");
 const dayMs=86400000;
 function monthsAfter(day,count){
  const cursor=new Date(stamp(day)),original=cursor.getUTCDate();
  cursor.setUTCDate(1);
  cursor.setUTCMonth(cursor.getUTCMonth()+count);
  const end=new Date(Date.UTC(cursor.getUTCFullYear(),cursor.getUTCMonth()+1,0)).getUTCDate();
  cursor.setUTCDate(Math.min(end,original));
  return cursor.toISOString().slice(0,10);
 }
 function budget(limit,spent){
  const cents=n=>Math.round(n*100);
  const set=limit!==null&&limit!==undefined&&Number.isFinite(limit)&&limit>=0;
  const compared=set?cents(limit):null,used=cents(spent);
  const usage=compared>0?used/compared:null;
  const over=set?Math.max(0,used-compared)/100:null;
  return {usage,over,overRate:compared>0?Math.max(0,usage-1):null,
   remaining:set?(compared-used)/100:null,width:usage===null?(over>0?100:0):Math.max(0,Math.min(100,usage*100)),
   status:!set?"Limit belirlenmedi":used>compared?"Limit aşıldı":used===compared?"Limit doldu":usage>=.8?"Limite yaklaşıldı":"Normal"};
 }
 function goal(g,asOf){
  const {target,current,monthly=0,annual=0,inflation=0}=g;
  if(![target,current,monthly,annual,inflation].every(Number.isFinite)||target<=0||current<0||
   monthly<0||annual<=-1||inflation<=-1||!date(asOf))return null;
  const days=date(g.date)?Math.max(0,(stamp(g.date)-stamp(asOf))/dayMs):null;
  const left=Math.max(0,target-current);
  let months=0;
  if(days>0)while(months<1200&&monthsAfter(asOf,months+1)<=g.date)months++;
  const growth=Math.log1p(annual)/12;
  const factor=count=>growth===0?count:Math.expm1(count*growth)/Math.expm1(growth);
  const projected=count=>current*Math.exp(count*growth)+monthly*factor(count);
  const futureTarget=days===null?null:target*(1+inflation)**(days/365.2425);
  let completion=left===0?asOf:null;
  if(!completion&&(monthly>0||current>0&&annual>0)){
   for(let count=1;count<=1200;count++){
    if(projected(count)>=target){completion=monthsAfter(asOf,count);break;}
   }
  }
  const expected=days===null?null:projected(months);
  return {left,progress:current/target,days,months,completion,expected,
   daily:days>0?left/days:null,weekly:days>0?left*7/days:null,
   required:months>0?Math.max(0,(target-current*Math.exp(months*growth))/factor(months)):null,
   gap:expected===null?null:expected-target,futureTarget};
 }
 function accountMatches(transaction,account){
  return transaction.cardName===account.name||(account.aliases||[]).includes(transaction.cardName);
 }
 function balance(account,transactions,transfers){
  const cents=n=>Math.round(Number(n||0)*100);
  let total=cents(account.opening);
  for(const t of transactions){
   if(accountMatches(t,account)&&(!account.opened||t.date>=account.opened)){
    if(t.type==="income")total+=cents(t.amount);
    if(t.type==="expense")total-=cents(t.amount);
   }
  }
  for(const t of transfers){
   if(t.from===account.id)total-=cents(t.amount);
   if(t.to===account.id)total+=cents(t.amount);
  }
  return total/100;
 }

 function recurringDates(rule,month){
  const first=date(month+"-01");if(!first)return [];
  const last=monthsAfter(first,1),start=date(rule.start)||first,end=date(rule.end)||last;
  if(start>=last||end<first)return [];
  const frequency=rule.frequency||"monthly";
  if(frequency==="weekly"||frequency==="days"){
   const step=(frequency==="weekly"?7:Number(rule.interval))*dayMs;
   if(!Number.isSafeInteger(step)||step<dayMs)return [];
   const offset=Math.max(0,Math.ceil((stamp(first)-stamp(start))/step));
   const days=[];
   for(let value=stamp(start)+offset*step;value<stamp(last)&&value<=stamp(end);value+=step){
    days.push(new Date(value).toISOString().slice(0,10));
   }
   return days;
  }
  const delta=(Number(first.slice(0,4))-Number(start.slice(0,4)))*12+Number(first.slice(5,7))-Number(start.slice(5,7));
  const interval=frequency==="yearly"?12:frequency==="quarterly"?3:1;
  if(delta%interval!==0)return [];
  const day=Math.min(rule.day||1,new Date(stamp(last)-dayMs).getUTCDate());
  const occurrence=month+"-"+String(day).padStart(2,"0");
  return occurrence>=start&&occurrence<=end?[occurrence]:[];
 }

 function wealthBand(usd){
  if(!Number.isFinite(usd))return null;
  // UBS Global Wealth Report 2025, 2024 wealth pyramid, sample of 56 markets.
  if(usd<10000)return {label:"Alt %0–40,7",next:10000};
  if(usd<100000)return {label:"%40,7–82",next:100000};
  if(usd<=1000000)return {label:"%82–98,4",next:1000000};
  return {label:"%98,4–100",next:null};
 }
 return {date,monthsAfter,budget,goal,accountMatches,balance,recurringDates,wealthBand};
})();
if(typeof module!=="undefined")module.exports=FinanceFinal;
