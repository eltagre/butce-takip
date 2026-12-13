const DAY = 86400000;
const EVDS = "https://evds3.tcmb.gov.tr/igmevdsms-dis/";
const CALENDAR = "https://appg.tcmb.gov.tr/igmvytsms-dis/veriTakvimi/list";
export const depositCodes = ["TP.TRY.MT01","TP.TRY.MT02","TP.TRY.MT03","TP.TRY.MT04","TP.TRY.MT05"];

const iso = value => new Date(value).toISOString().slice(0,10);
const addDays = (value,days) => iso(Date.parse(value)+days*DAY);
export function evdsDate(value){
 const s=String(value||"");
 const tr=/^(\d{2})-(\d{2})-(\d{4})$/.exec(s);
 const day=tr?tr[3]+"-"+tr[2]+"-"+tr[1]:s.slice(0,10);
 const stamp=Date.parse(day+"T00:00:00Z");
 return Number.isFinite(stamp)&&iso(stamp)===day?day:null;
}
export function validRange(start,end,today){
 return evdsDate(start)===start&&evdsDate(end)===end&&start<=end&&end<=today&&
  start>="2021-01-01"&&(Date.parse(end)-Date.parse(start))/DAY<=7306;
}
const format=day=>day.split("-").reverse().join("-");
async function responseJson(url,init={}){
 const reply=await fetch(url,{...init,redirect:"error",signal:AbortSignal.timeout(10000)});
 if(!reply.ok)throw Error("TCMB servisi HTTP "+reply.status);
 return reply.json();
}
export async function evdsRows(codes,start,end,key){
 const url=EVDS+"series="+codes.join("-")+"&startDate="+format(start)+"&endDate="+format(end)+"&type=json";
 const json=await responseJson(url,{headers:{"key":key,"Accept":"application/json","User-Agent":"Butcem/9"}});
 const items=Array.isArray(json)?json:json?.items??json?.data;
 if(!Array.isArray(items))throw Error("TCMB EVDS veri biçimi doğrulanamadı.");
 return items;
}

// The calendar's date field serializes Turkish local wall time with a literal Z.
export function releaseMap(entries){
 const dates=new Map();
 for(const row of entries){
  const match=/^(\d{1,2})\. Hafta (\d{4})$/.exec(row.donem);
  if(row.yayinId!==38||!match||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(row.tarih))continue;
  const key=match[2]+"-"+match[1].padStart(2,"0");
  const publishedAt=row.tarih.slice(0,19)+"+03:00";
  if(!dates.has(key)||publishedAt>dates.get(key))dates.set(key,publishedAt);
 }
 return dates;
}
const calendarCache=new Map();
async function calendarYear(year){
 const hit=calendarCache.get(year);
 if(hit&&Date.now()-hit.at<6*60*60*1000)return hit.rows;
 const page=pageNo=>responseJson(CALENDAR+"?yayinId=38&lang=tr&yil="+year+"&size=20&page="+pageNo);
 const first=await page(0);
 const pages=Number(first.page?.totalPages);
 if(!Array.isArray(first.content)||!Number.isInteger(pages)||pages<0||pages>8)throw Error("TCMB yayımlama takvimi okunamadı.");
 const rest=await Promise.all(Array.from({length:Math.max(0,pages-1)},(_,i)=>page(i+1)));
 const rows=first.content.concat(...rest.map(item=>item.content));
 calendarCache.set(year,{at:Date.now(),rows});
 return rows;
}
const holidays = new Set([
 "2021-05-12","2021-05-13","2021-05-14","2021-05-15","2021-07-19","2021-07-20","2021-07-21","2021-07-22","2021-07-23",
 "2022-05-02","2022-05-03","2022-05-04","2022-07-08","2022-07-09","2022-07-10","2022-07-11","2022-07-12",
 "2023-04-20","2023-04-21","2023-04-22","2023-04-23","2023-06-27","2023-06-28","2023-06-29","2023-06-30","2023-07-01",
 "2024-04-09","2024-04-10","2024-04-11","2024-04-12","2024-06-15","2024-06-16","2024-06-17","2024-06-18","2024-06-19",
 "2025-03-29","2025-03-30","2025-03-31","2025-04-01","2025-06-05","2025-06-06","2025-06-07","2025-06-08","2025-06-09"
]);
const fixedHolidays=new Set(["01-01","04-23","05-01","05-19","07-15","08-30","10-28","10-29"]);
function isoWeek(day){
 const thursday=new Date(Date.parse(day)+(4-(new Date(day).getUTCDay()||7))*DAY);
 const year=thursday.getUTCFullYear(),first=Date.UTC(year,0,1);
 return year+"-"+String(Math.ceil(((thursday.getTime()-first)/DAY+1)/7)).padStart(2,"0");
}
export function historicalRelease(week){
 const match=/^(202[1-5])-(\d{2})$/.exec(week);
 if(!match)return null;
 const january4=match[1]+"-01-04";
 const firstMonday=addDays(january4,1-(new Date(january4).getUTCDay()||7));
 // The fourth working day of the following week. Half holidays are treated as closed.
 let day=addDays(firstMonday,Number(match[2])*7),worked=0;
 for(let count=0;count<15;count++,day=addDays(day,1)){
  const dow=new Date(day).getUTCDay();
  if(!dow||dow===6||holidays.has(day)||fixedHolidays.has(day.slice(5)))continue;
  if(++worked===4)return day+"T17:00:00+03:00";
 }
 return null;
}
export function toDepositHistory(items,entries,padded,end,now){
 const calendar=releaseMap(entries),rates=Object.fromEntries(depositCodes.map(code=>[code,[]]));
 let latest=null,modeledCalendar=false;
 for(const row of items){
  const date=evdsDate(row.Tarih||row.DATE||row.date);
  if(!date||date<padded||date>end)continue;
  const week=String(row.YEARWEEK||isoWeek(date)).replace(/^(\d{4})-(\d)$/,"$1-0$2");
  const official=calendar.get(week);
  const publishedAt=official||historicalRelease(week);
  if(!publishedAt||Date.parse(publishedAt)<=Date.parse(date)||Date.parse(publishedAt)>now)continue;
  for(const code of depositCodes){
   const key=code.replaceAll(".","_"),value=row[key]??row[code];
   const text=String(value??"").trim();
   if(!/^\d+(?:[,.]\d+)?$/.test(text))continue;
   const rate=Number(text.replace(",","."));
   const old=rates[code].find(item=>item.date===date);
   if(old){if(old.rate!==rate)throw Error("Çelişkili TCMB haftalık faiz gözlemi.");continue;}
   rates[code].push({date,rate,publishedAt,calendar:official?"official":"rule"});
   if(!latest||date>latest)latest=date;
   if(!official)modeledCalendar=true;
  }
 }
 for(const values of Object.values(rates))values.sort((a,b)=>a.date.localeCompare(b.date));
 if(!latest)throw Error("Aralık için yayımlanmış TCMB mevduat verisi bulunamadı.");
 return {rates,latest,modeledCalendar};
}

export async function publicEvdsRows(codes,start,end,frequency,aggregation="last"){
 const body={type:"json",series:codes.join("-"),aggregationTypes:codes.map(()=>aggregation).join("-"),formulas:codes.map(()=>"0").join("-"),
  startDate:format(start),endDate:format(end),frequency,decimalSeperator:".",decimal:"4",dateFormat:"0",
  lang:"tr",yon:"ASC",sira:"",ozelFormuller:[],groupSeperator:true,isRaporSayfasi:true};
 const data=await responseJson(EVDS+"fe",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify(body)});
 if(!Array.isArray(data?.items))throw Error("TCMB EVDS açık veri yanıtı doğrulanamadı.");
 return data.items;
}
async function depositRows(start,end,key){
 if(key){
  try{
   const rows=await evdsRows(depositCodes,start,end,key);
   if(rows.length)return rows;
  }catch{
   // Fall back to the same series used by TCMB's public chart.
  }
 }
 return publicEvdsRows(depositCodes,start,end,"3","avg");
}
export async function evdsDeposits(start,end,key){
 const padded=addDays(start,-28),first=Math.max(2021,Number(padded.slice(0,4))),last=Number(end.slice(0,4));
 const [rows,...calendar]=await Promise.all([depositRows(padded,end,key),
  ...Array.from({length:last-first+1},(_,index)=>calendarYear(first+index))]);
 return toDepositHistory(rows,calendar.flat(),padded,end,Date.now());
}
