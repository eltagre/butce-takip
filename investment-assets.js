"use strict";

const InvestmentAssets=(()=>{
 const q=id=>document.getElementById(id),DAY=86400000;
 let rateRequest=0;
 const fields=["Bank","Principal","Annual","Tax","Start","Days","Basis","Renew","Compound","Next"];
 function when(value){return Date.parse(value+"T00:00:00Z");}
 function estimate(d,day,currency){
  const elapsed=Math.floor((when(day)-when(d.start))/DAY);
  if(!Number.isFinite(elapsed))throw Error("Mevduat tarihi geçersiz.");
  if(elapsed<0)return {active:false,value:0,elapsed,closed:0,paid:0};
  const closed=d.renew?Math.floor(elapsed/d.days):Math.min(1,Math.floor(elapsed/d.days));
  if(closed>1200)return {active:true,value:d.principal,elapsed,closed,paid:0,unavailable:true};
  const completed=closed?InvestmentEngine.deposit({...d,cycles:closed,renewal:d.next??d.annual}).periods.at(-1):null;
  const current=completed?.balance??d.principal;
  const remaining=closed&&!d.renew?0:elapsed%d.days;
  const accrued=remaining?InvestmentEngine.deposit({...d,principal:current,annual:closed?(d.next??d.annual):d.annual,days:remaining}).periods[0]:{gross:0,tax:0,net:0};
  return {active:true,value:Math.round((current+accrued.net)*100)/100,currency,elapsed,closed,paid:completed?.paid||0,current,accrued};
 }
 function readDeposit(){
  const n=key=>Number(q("deposit"+key).value);
  const d={bank:q("depositBank").value.trim(),principal:n("Principal"),annual:n("Annual")/100,tax:n("Tax")/100,
   start:q("depositStart").value,days:n("Days"),basis:n("Basis"),renew:q("depositRenew").checked,compound:q("depositCompound").checked,
   next:q("depositNext").value===""?null:n("Next")/100};
  if(q("depositAnnual").value===""||q("depositTax").value===""||!d.bank||!(d.principal>0)||!InvestmentEngine.date(d.start))throw Error("Banka, pozitif anapara ve başlangıç tarihi gerekli.");
  InvestmentEngine.deposit({...d,renewal:d.next??d.annual});
  return d;
 }
 function open(asset){
  rateRequest++;
  q("depositTcmbStatus").textContent="";
  q("depositTcmbFetch").disabled=false;
  CategoryCatalog.fillAssets(q("assetCategoryId"),asset?.categoryId||"");
  q("assetValuationMode").value=asset?.valuationMode||(asset?.type==="deposit"?"deposit":
   (!asset||["stock","etf","crypto","gold"].includes(asset.type)&&asset.symbol)?"auto":"manual");
  q("assetValuationDate").value=asset?.valuationDate||today();
  q("assetAcquiredDate").value=asset?.acquiredDate||"";
  q("assetUnit").value=asset?.unit||"adet";
  q("assetLiquidity").value=asset?.liquidity||"";
  q("assetEurRate").value=asset?.eurRate||"";
  q("assetInputMode").value="unit";
  const d=asset?.deposit;
  const defaults=[d?.bank||"",d?.principal||"",d?.annual!=null?d.annual*100:"",d?.tax!=null?d.tax*100:"",d?.start||today(),
   d?.days||32,d?.basis||365,!!d?.renew,d?.compound!==false,d?.next!=null?d.next*100:""];
  fields.forEach((key,i)=>{
   const field=q("deposit"+key);
   if(field.type==="checkbox")field.checked=defaults[i];else field.value=defaults[i];
  });
  update();
  const history=q("assetValuationHistory");history.replaceChildren();
  for(const row of (asset?.valuationHistory||[]).slice().sort((a,b)=>b.date.localeCompare(a.date))){
   const li=document.createElement("li");li.textContent=row.date+" · "+row.total.toLocaleString("tr-TR",{maximumFractionDigits:2})+" "+row.currency+" · "+row.source;history.append(li);
  }
  const series=(asset?.valuationHistory||[]).filter(r=>r.currency===asset.currency).sort((a,b)=>a.date.localeCompare(b.date));
  const chart=q("assetValuationChart");
  chart.replaceChildren();
  if(asset?.currency==="TRY"&&series.length>=2){
   const start=series[0].total;
   InvestmentChart.render(chart,[{name:asset.name,result:{points:series.map(r=>({date:r.date,value:r.total,invested:start,gain:r.total-start,return:start?(r.total-start)/start:0,quotes:[]}))}}]);
  }
  q("assetDepositRecord").hidden=!(d&&!d.renew&&!d.compound&&estimate(d,today()).closed>=1);
 }
 function update(){
  const isDeposit=q("v8AssetType").value==="deposit",mode=q("assetValuationMode");
  if(isDeposit)mode.value="deposit";else if(mode.value==="deposit")mode.value="manual";
  mode.disabled=isDeposit;
  q("depositFields").hidden=!isDeposit;
  q("depositTcmbFetch").hidden=q("v8AssetCurrency").value!=="TRY";
  q("assetManualFields").hidden=isDeposit||mode.value==="auto";
  q("v8AssetPrice").required=!isDeposit;
  for(const id of ["v8AssetSymbol","v8AssetQty","v8AssetPrice","v8AssetCost","v8AssetPrev","v81AssetSearch"]){
   q(id).parentElement.hidden=isDeposit||(id==="v81AssetSearch"&&mode.value==="manual");
  }
  q("assetEurRate").parentElement.hidden=q("v8AssetCurrency").value!=="EUR";
  q("depositResult").textContent="";
  if(isDeposit){
   try{
    const d=readDeposit(),final=InvestmentEngine.deposit({...d,renewal:d.next??d.annual}).periods[0];
    const todayValue=estimate(d,today()),remaining=Math.max(0,d.days-Math.max(0,todayValue.elapsed));
    if(todayValue.unavailable)throw Error("1.200 vade üzerinde birikmiş faiz hesaplanamıyor. Portföyde kayıtlı anapara gösteriliyor.");
    const fmt=n=>Number(n).toLocaleString("tr-TR",{minimumFractionDigits:2,maximumFractionDigits:2});
    const currency=q("v8AssetCurrency").value;
    q("depositResult").textContent="Geçen "+Math.max(0,todayValue.elapsed)+" gün · İlk vadeye kalan "+remaining+
     " gün · Biriken brüt "+fmt(todayValue.accrued?.gross||0)+" · Biriken stopaj "+fmt(todayValue.accrued?.tax||0)+
     " · Biriken net "+fmt(todayValue.accrued?.net||0)+" · İlk vade brüt "+fmt(final.gross)+" · Stopaj "+fmt(final.tax)+
     " · Net "+fmt(final.net)+" · Vade sonu "+fmt(d.principal+final.net)+" "+currency+
     " · Net %"+fmt(100*final.net/d.principal)+" · Yıllıklandırılmış %"+fmt(100*((1+final.net/d.principal)**(d.basis/d.days)-1));
   }catch(error){q("depositResult").textContent=error.message;}
  }
 }
 function enrich(asset,prior){
  asset.categoryId=q("assetCategoryId").value;
  asset.valuationMode=q("assetValuationMode").value;
  asset.eurRate=Number(q("assetEurRate").value)||null;
  if(asset.currency==="EUR"&&!(asset.eurRate>0))throw Error("Manuel EUR/TRY kuru gerekli.");
  if(asset.type==="deposit"){
   asset.deposit=readDeposit();asset.valuationMode="deposit";asset.symbol="";
   asset.qty=1;asset.cost=asset.deposit.principal;asset.price=asset.deposit.principal;asset.prev=asset.deposit.principal;
  }else if(asset.valuationMode==="manual"){
   asset.unit=q("assetUnit").value.trim()||"adet";asset.liquidity=q("assetLiquidity").value;
   asset.acquiredDate=q("assetAcquiredDate").value;asset.valuationDate=q("assetValuationDate").value;
   if(!InvestmentEngine.date(asset.valuationDate)||!(asset.qty>0&&asset.price>=0))throw Error("Değerleme tarihi, miktarı ve tutarı kontrol et.");
   if(q("assetInputMode").value==="total")asset.price/=asset.qty;
   const total=Math.round(asset.price*asset.qty*100)/100;
   const history=[...(prior.valuationHistory||[])];
   if(!history.length||history.at(-1).total!==total||history.at(-1).date!==asset.valuationDate||history.at(-1).currency!==asset.currency){
    const before=history.filter(row=>row.currency===asset.currency).at(-1)?.total??null;
    history.push({id:crypto.randomUUID(),date:asset.valuationDate,total,currency:asset.currency,source:"Manuel",previous:before,change:before===null?null:Math.round((total-before)*100)/100});
   }
   asset.valuationHistory=history;
  }
  return asset;
 }

 async function showTcmbRate(){
  const version=++rateRequest,button=q("depositTcmbFetch"),status=q("depositTcmbStatus");
  const days=Number(q("depositDays").value),day=today();
  button.disabled=true;status.textContent="TCMB ortalaması alınıyor…";
  try{
   const code=InvestmentEngine.depositSeries(day,days);
   const market=await InvestmentData.depositHistory(day,day);
   const quote=InvestmentEngine.depositQuote(market.rates,code,day,new Date().toISOString());
   if(!quote)throw Error("Güncel yayımlanmış TCMB ortalaması bulunamadı.");
   if(version!==rateRequest||days!==Number(q("depositDays").value)||q("v8AssetCurrency").value!=="TRY")return;
   const rate=new Intl.NumberFormat("tr-TR",{maximumFractionDigits:3}).format(quote.rate);
   status.textContent="TCMB EVDS "+code+" · %"+rate+" yıllık bileşik · Gözlem "+quote.date+" · Yayım "+quote.publishedAt.slice(0,10)+
    " · Alınma "+new Date(market.fetchedAt).toLocaleString("tr-TR",{timeZone:"Europe/Istanbul"})+
    (market.cache?.hit?" · Önbellek":"")+" · Sektör ortalaması. Banka garantili teklif değildir.";
  }catch(error){if(version===rateRequest)status.textContent=error.message;}
  finally{if(version===rateRequest)button.disabled=false;}
 }
 function setup(){
  q("depositTcmbFetch").onclick=showTcmbRate;
  for(const field of [q("depositDays"),q("v8AssetCurrency")])field.addEventListener("input",()=>{
   rateRequest++;q("depositTcmbStatus").textContent="";q("depositTcmbFetch").disabled=false;
  });
  q("assetNewCategory").onclick=()=>CategoryCatalog.create("asset",q("assetCategoryId"));
  q("assetValuationMode").onchange=update;
  q("v8AssetCurrency").addEventListener("change",update);
  q("v8AssetType").addEventListener("change",()=>{
   if(!["stock","etf","crypto","gold","deposit"].includes(q("v8AssetType").value))q("assetValuationMode").value="manual";
   queueMicrotask(update);
  });
  q("depositFields").addEventListener("input",update);
  q("assetDepositRecord").onclick=()=>{
   const asset=v8.assets.find(a=>a.id===q("v8AssetId").value);
   if(!asset?.deposit||asset.deposit.renew||asset.deposit.compound||estimate(asset.deposit,today()).closed<1)return;
   const d=asset.deposit,id="deposit-interest:"+asset.id+":"+d.start+":"+d.days;
   if(asset.postedDepositInterest?.includes(id)||state.transactions.some(t=>t.id===id)||deletedIds().has(id)){v6Toast("Bu dönem için gelir kaydı zaten oluşturuldu.");return;}
   const payout=InvestmentEngine.deposit(d).periods[0].net*v8Fx(asset);
   if(!(payout>0)||!Number.isFinite(payout)){v6Toast("Faiz veya TL karşılığı doğrulanamadı.");return;}
   if(asset.currency!=="TRY"){v6Toast("Döviz faizini gerçek ödeme kuru ile manuel kaydet.");return;}
   const paidDate=new Date(when(d.start)+d.days*DAY).toISOString().slice(0,10);
   if(!confirm(money(payout)+" tutarındaki faizin ödendiğini onaylıyor musun?"))return;
   state.transactions.push({id,type:"income",amount:Math.round(payout*100)/100,category:"Faiz / Getiri",payment:"Diğer",description:asset.name+" · Vade faizi",date:paidDate,updatedAt:new Date().toISOString()});
   asset.postedDepositInterest=[...new Set([...(asset.postedDepositInterest||[]),id])];
   save();v8Save(false);v5Refresh();v6Toast("Faiz kaydedildi.");
  };
 }
 const displayName=a=>CategoryCatalog.records().find(r=>r.kind==="asset"&&r.id===a.categoryId)?.name||v8TypeName(a.type);
 const displayColor=(a,fallback)=>CategoryCatalog.records().find(r=>r.kind==="asset"&&r.id===a.categoryId)?CategoryCatalog.color(CategoryCatalog.records().find(r=>r.id===a.categoryId).color):fallback;
 function priceStatus(asset){
  if(asset.type==="deposit")return asset.deposit&&estimate(asset.deposit,today()).unavailable?"Kayıtlı anapara · Faiz kapsam dışı":"Hesaplanan · tahmini faiz";
  if(asset.valuationMode==="manual"||!asset.symbol)return "Manuel"+(asset.valuationDate?" · "+asset.valuationDate:"");
  const fetched=asset.marketUpdatedAt, old=!fetched||Date.now()-Date.parse(fetched)>2*DAY;
  return [asset.marketSource||"Piyasa", asset.marketPriceDate?"Fiyat "+asset.marketPriceDate:"Fiyat zamanı belirsiz",
   asset.marketError?"Son istek başarısız, eski fiyat korundu":old?"Eski / doğrulanmamış fiyat":"Son başarılı sorgu "+new Date(fetched).toLocaleString("tr-TR")].join(" · ");
 }
 return {open,setup,enrich,estimate,displayName,displayColor,priceStatus};
})();
