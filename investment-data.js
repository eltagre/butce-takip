"use strict";

const InvestmentData=(()=>{
 const DAY=86400000;
 const assets=new Map([["GRAM","XAU/USD"],["GRAM GÜMÜŞ","XAG/USD"],["GRAMGUMUS","XAG/USD"]]);
 const aliases=new Map([["BTC","BTC/USD"],["ETH","ETH/USD"],["USD","USD/TRY"],["EUR","EUR/TRY"]]);
 const cache=new Map();
 const normalize=s=>String(s||"").trim().toUpperCase();
 async function prepare(symbols,start,end,{manual={},allowLegacy=false}={}){
  if(!InvestmentEngine.date(start)||!InvestmentEngine.date(end)||start>=end)throw Error("Geçerli bir tarih aralığı seç.");
  if(Date.parse(end)-Date.parse(start)>365.25*20*DAY)throw Error("Tek hesaplamada en fazla 20 yıl seçilebilir.");
  const padded=new Date(Date.parse(start)-7*DAY).toISOString().slice(0,10);
  async function raw(qualified){
   const [symbol,mic]=qualified.split("@");
   if(!/^[A-Z0-9._/-]{1,25}$/.test(symbol)||mic&&!/^[A-Z0-9]{4}$/.test(mic))throw Error("Geçersiz sembol veya borsa. Örnek THYAO@XIST.");
   const key=JSON.stringify([qualified,padded,end]);
   if(!cache.has(key)){
    if(cache.size>=32)cache.delete(cache.keys().next().value);
    cache.set(key,(async()=>{
     const out=await v81Market("history",{symbol,interval:"1day",start_date:padded,end_date:end,outputsize:"5000",...(mic?{mic_code:mic}:{})},V81_HISTORY_TTL);
     const data=out.data||{},meta=data.meta||{};
     if(mic&&String(meta.mic_code||"").toUpperCase()!==mic)throw Error(qualified+" için borsa eşleşmesi doğrulanamadı.");
     if(meta.symbol&&normalize(meta.symbol)!==symbol)throw Error(qualified+" için sağlayıcı farklı sembol döndürdü.");
     const prices=InvestmentEngine.series((data.values||[]).map(value=>[value.datetime,Number(value.close)]));
     if(!prices.length)throw Error(qualified+" için tarihsel fiyat bulunamadı.");
     return {prices,currency:normalize(symbol.includes("/")?symbol.split("/")[1]:meta.currency),exchange:meta.exchange||mic||""};
    })().catch(error=>{cache.delete(key);throw error;}));
   }
   return cache.get(key);
  }
  const book=Object.create(null);
  for(const symbol of new Set(symbols.map(normalize).filter(Boolean))){
   if(allowLegacy&&Object.hasOwn(manual,symbol)){
    book[symbol]=InvestmentEngine.toTry(manual[symbol],[],1,true);
    continue;
   }
   const feed=assets.get(symbol)||aliases.get(symbol)||symbol;
   const quoted=await raw(feed);
   if(!["TRY","USD","EUR"].includes(quoted.currency))throw Error(symbol+" için fiyat para birimi doğrulanamadı veya desteklenmiyor.");
   if(/^(BTC|ETH)\/USDT$/.test(feed))throw Error("USDT, USD ile eşdeğer kabul edilmiyor.");
   const fx=quoted.currency==="TRY"?[]:(await raw(quoted.currency+"/TRY")).prices;
   book[symbol]=InvestmentEngine.toTry(quoted.prices,fx,assets.has(symbol)?InvestmentEngine.GRAMS:1,quoted.currency==="TRY");
  }
  return book;
 }

 async function depositHistory(start,end){
  if(!InvestmentEngine.date(start)||!InvestmentEngine.date(end)||start>end)throw Error("TCMB için geçerli tarih aralığı seç.");
  const result=await v81Market("deposit_rates",{start_date:start,end_date:end},6*60*60*1000);
  if(result.provider!=="tcmb-evds"||!result.data?.rates||!result.fetchedAt)throw Error("TCMB mevduat geçmişi doğrulanamadı.");
  return {rates:result.data.rates,fetchedAt:result.fetchedAt,cache:result.cache,latest:result.data.latest,
   modeledCalendar:result.data.modeledCalendar};
 }

 async function benchmarks(start,end){
  const check=async(id,symbol,label)=>{
   const book=await prepare([symbol],start,end);
   if(!book[symbol]?.length)throw Error(label+" geçmişi yok.");
   return {id,rows:book[symbol],label};
  };
  const [official,usd,gold]=await Promise.allSettled([
   v81Market("investment_benchmarks",{start_date:start,end_date:end},6*60*60*1000),
   check("usd","USD/TRY","Twelve Data · USD/TRY kapanışı"),
   check("gold","GRAM","Twelve Data · XAU/USD × tarihli USD/TRY ÷ 31,1034768")
  ]);
  const data=official.status==="fulfilled"&&official.value.provider==="tcmb-evds"?official.value.data:null;
  const result={...data,sources:{...data?.sources},errors:{...data?.errors},
   fetchedAt:data?official.value.fetchedAt:null};
  for(const response of [usd,gold]){
   if(response.status!=="fulfilled")continue;
   const {id,rows,label}=response.value;
   if(!InvestmentEngine.atOrBefore(rows,start)||!InvestmentEngine.atOrBefore(rows,end))continue;
   result[id]=rows;
   result.sources[id]={label};
   delete result.errors[id];
  }
  for(const [id,label] of [["usd","USD/TRY"],["gold","Gram altın"],["cpi","TÜFE"]]){
   if(!result[id]?.length)result.errors[id]??=label+" için tarihsel veri alınamadı.";
  }
  return result;
 }
 function withManualInflation(benchmark,start,end,annualPercent){
  if(annualPercent===null)return benchmark;
  if(!Number.isFinite(annualPercent)||annualPercent<=-100)throw Error("Manuel yıllık enflasyon yüzde -100’den büyük olmalı.");
  const months=[];
  const cursor=new Date(start.slice(0,7)+"-01T00:00:00Z");
  for(let n=0;cursor.toISOString().slice(0,7)<=end.slice(0,7);n++,cursor.setUTCMonth(cursor.getUTCMonth()+1)){
   months.push([cursor.toISOString().slice(0,10),100*(1+annualPercent/100)**(n/12)]);
  }
  const {cpi:ignored,...errors}=benchmark.errors||{};
  return {...benchmark,cpi:months,errors,sources:{...benchmark.sources,cpi:{label:"Manuel varsayım · sabit yıllık %"+annualPercent}}};
 }
 return {prepare,depositHistory,benchmarks,normalize,withManualInflation};
})();
if(typeof module!=="undefined")module.exports=InvestmentData;
