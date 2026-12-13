import { evdsDate, evdsRows, publicEvdsRows } from "./deposit-rates.mjs";

const DAY=86400000;
const specs={
 usd:{code:"TP.DK.USD.A.YTL",frequency:"2",unit:1,label:"TCMB EVDS · USD döviz alış"},
 gold:{code:"TP.ALTINPIYASA.KAP02",frequency:"2",unit:1000,label:"TCMB EVDS · BIST altın kapanışı"},
 cpi:{code:"TP.TUKFIY2025.GENEL",frequency:"5",unit:1,label:"TÜİK / TCMB EVDS · Genel TÜFE (2025=100)"}
};

export function benchmarkRange(start,end,today){
 return evdsDate(start)===start&&evdsDate(end)===end&&start<=end&&end<=today&&
  (Date.parse(end)-Date.parse(start))/DAY<=7306;
}
export function benchmarkRows(items,id,start,end){
 const {code,unit}=specs[id], values=new Map();
 for(const row of items){
  const rawDate=row.Tarih??row.DATE??row.date??row.YEAR_MONTH;
  const month=/^(\d{4})-(\d{1,2})$/.exec(String(rawDate??""));
  let day=evdsDate(rawDate)||(month?evdsDate(month[1]+"-"+month[2].padStart(2,"0")+"-01"):null);
  if(id==="cpi"&&day)day=day.slice(0,7)+"-01";
  const raw=row[code.replaceAll(".","_")]??row[code];
  const text=String(raw??"").trim();
  const normalized=/^\d{1,3}(?:,\d{3})+\.\d+$/.test(text)?text.replaceAll(",",""):text.replace(",",".");
  const value=/^\d+(?:\.\d+)?$/.test(normalized)?Number(normalized)/unit:NaN;
  if(!day||day<start||day>end||!Number.isFinite(value)||value<=0)continue;
  if(values.has(day)&&values.get(day)!==value)throw Error("Çelişkili EVDS gözlemi.");
  values.set(day,value);
 }
 return [...values].sort(([a],[b])=>a.localeCompare(b));
}

export async function investmentBenchmarks(start,end,key){
 const padded=new Date(Date.parse(start)-7*DAY).toISOString().slice(0,10);
 const requests=await Promise.allSettled(Object.entries(specs).map(async ([id,{code,frequency}])=>{
  const since=id==="cpi"?start.slice(0,7)+"-01":padded;
  let rows=[];
  if(key){
   try{rows=benchmarkRows(await evdsRows([code],since,end,key),id,since,end);}catch{}
  }
  if(!rows.length)rows=benchmarkRows(await publicEvdsRows([code],since,end,frequency),id,since,end);
  if(!rows.length)throw Error("Bu aralık için yayımlanmış gözlem yok.");
  return rows;
 }));
 const result={sources:{},errors:{}};
 for(const [index,id] of Object.keys(specs).entries()){
  const request=requests[index],spec=specs[id];
  if(request.status==="fulfilled"){
   result[id]=request.value;
   result.sources[id]={label:spec.label,code:spec.code};
  }else{
   result.errors[id]=spec.label+" için tarihsel veri alınamadı.";
  }
 }
 if(!Object.keys(result.sources).length)throw Error("TCMB EVDS tarihsel ölçüt verisi alınamadı.");
 return result;
}
