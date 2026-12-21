"use strict";

const FinancePlanningUI = (() => {
 const {el,field,sourced,tool,metrics,chart,pct,money,number}=FinanceUI;
 const {cents}=FinanceMath;
 let propertyReport=null;
 const percentField=(key,label,value=0,min=-99.99)=>field(key,label,value,{min,max:1000});
 function property(){
  const assets=v8.assets.filter(asset=>asset.type==="realestate");
  const toolCard=tool("Gayrimenkul yatırım analizi",[
   field("asset","Kayıtlı mülk",assets[0]?.id||"",{choices:{"":"Manuel giriş",...Object.fromEntries(assets.map(asset=>[asset.id,asset.name]))}}),
   field("housingRegion","Konut fiyat endeksi bölgesi","TR",{choices:{TR:"Türkiye",TR41:"Bursa, Eskişehir, Bilecik"}}),
   field("price","Satın alma bedeli (TL)",0),field("rent","Aylık kira (TL)",0),
   percentField("rentGrowth","Yıllık kira artışı (%)"),percentField("appreciation","Yıllık değer artışı (%)"),
   field("vacancy","Yıllık boş kalma (ay)",0,{max:12}),field("maintenance","Yıllık bakım ve aidat (TL)",0),
   field("tax","Yıllık vergi (TL)",0),field("closing","Satın alma giderleri (TL)",0),
   field("credit","Kredi tutarı (TL)",0),percentField("annual","Kredi nominal yıllık faizi (%)",0,0),
   field("term","Kredi vadesi (ay)",120,{min:1,max:600,step:1}),percentField("alternative","Alternatif yatırım yıllık getirisi (%)")
  ],v=>{
   const report=FinancePlanning.property({price:cents(v.price),rent:cents(v.rent),rentGrowth:v.rentGrowth/100,
    appreciation:v.appreciation/100,vacancy:+v.vacancy,annualCost:cents(v.maintenance)+cents(v.tax),
    closing:cents(v.closing),credit:cents(v.credit),annual:v.annual/100,term:+v.term,alternative:v.alternative/100});
   propertyReport=report;
   publishComparison();
   const points=report.years;
   const rows=[5,10,20].flatMap(year=>{
    const row=points[year-1];
    return [[year+" yıl · Gayrimenkul toplam kazancı",money(row.gain)+" · "+pct(row.gain/report.initial)],
     [year+" yıl · Alternatif kazanç",money(row.alternative-report.initial)+" · "+pct(row.alternative/report.initial-1)]];
   });
   return [metrics([["Brüt kira getirisi",pct(report.gross/cents(v.price))],
    ["Net kira getirisi",pct(report.net/(cents(v.price)+cents(v.closing)))],
    ["Basit amortisman",report.amortization===null?"Pozitif gelir yok":number(report.amortization,1)+" yıl"],
    ["İlk yıl net nakit akışı",money(points[0].flow)],...rows]),
    chart(points,[{key:"propertyValue"},{key:"alternative"}],p=>p.year+". yıl · Gayrimenkul "+money(p.propertyValue)+" · Alternatif "+money(p.alternative)+" · Yıllık akış "+money(p.flow))];
  },"Geçmiş TCMB konut endeksi değişimi, gelecekteki değer artışı için düzenlenebilir bir varsayımdır. Yıllık giderler sabit varsayılır. Kredi eşit taksitlidir. Vergi ve satış giderlerinden yalnızca girilen giderler hesaba katılır. Karşılaştırma grafiğinde kira nakit akışı alternatif orandan yeniden değerlenir.");
  const form=toolCard.querySelector("form");
  const settings=["rent","maintenance","tax","housingRegion"];
  const refresh=el("button","TCMB konut endeksini al");
  const save=el("button","Kira ve giderleri mülke kaydet");
  for(const button of [refresh,save]){button.type="button";button.className="ghost";form.insertBefore(button,form.lastElementChild);}
  const asset=()=>assets.find(row=>row.id===form.elements.asset.value);
  let request=0;
  const appreciation=form.elements.appreciation;
  appreciation.addEventListener("input",()=>{request++;refresh.disabled=false;});
  async function loadIndex(){
   const version=++request,region=form.elements.housingRegion.value;
   refresh.disabled=true;
   sourced(form,"appreciation",undefined,"TCMB konut fiyat endeksi alınıyor…");
   try{
    const response=await v81Market("housing_growth",{region},6*60*60*1000);
    if(version!==request||!form.isConnected)return;
    const {data}=response;
    if(response.provider!=="tcmb-evds"||!Number.isFinite(data?.percent)||!InvestmentEngine.date(data.start)||!InvestmentEngine.date(data.end))
     throw Error("Konut endeksi doğrulanamadı.");
    sourced(form,"appreciation",Number(data.percent.toFixed(4)),"Otomatik varsayım · TCMB "+data.region+" · "+data.start.slice(0,7)+" → "+data.end.slice(0,7));
   }catch{
    if(version===request)sourced(form,"appreciation",null,"TCMB konut endeksi alınamadı · elle girilebilir");
   }finally{if(version===request)refresh.disabled=false;}
  }
  function loadAsset(){
   const row=asset(),plan=row?.propertyPlan;
   request++;refresh.disabled=false;
   const price=row?.currency==="TRY"?v8AssetCostTry(row):null;
   sourced(form,"price",price>0?price:null,price>0?"Otomatik · kayıtlı TL alış maliyeti":"Kayıtlı TL maliyet yok · elle girilebilir");
   for(const key of settings)sourced(form,key,plan?.[key]??(key==="housingRegion"?"TR":0),plan?.[key]!=null?"Otomatik · mülk kaydı":"Manuel varsayım");
   sourced(form,"appreciation",row?null:0,"Manuel varsayım");
   save.disabled=!row;
   if(row)void loadIndex();
  }
  save.onclick=()=>{
   const row=v8.assets.find(item=>item.id===form.elements.asset.value);
   if(!row||!accountMatches()||!settings.every(key=>form.elements[key].checkValidity()))return;
   row.propertyPlan=Object.fromEntries(settings.map(key=>[key,key==="housingRegion"?form.elements[key].value:form.elements[key].valueAsNumber]));
   v8Save(false);
   for(const key of settings)sourced(form,key,undefined,"Otomatik · mülk kaydı");
   v6Toast("Kira ve giderler mülke kaydedildi.");
  };
  refresh.onclick=loadIndex;
  form.elements.asset.onchange=loadAsset;
  form.elements.housingRegion.onchange=loadIndex;
  for(const key of ["rentGrowth","vacancy","closing","credit","annual","term","alternative"])sourced(form,key,undefined,"Manuel varsayım");
  if(asset())queueMicrotask(()=>{if(form.isConnected)loadAsset();});else loadAsset();
  return toolCard;
 }
 function publishComparison(){
  const area=document.querySelector("#financePropertyCompare");
  if(!propertyReport)return;
  area.hidden=false;
  area.replaceChildren(el("h3","Gayrimenkul senaryosu"),metrics([5,10,20].map(year=>{
   const row=propertyReport.years[year-1];
   return [year+" yılda alternatifle fark",money(row.propertyValue-row.alternative)];
  })),el("p","Aynı öz sermaye ve yeniden değerlenen yıllık nakit akışları kullanılır. Bu senaryo geçmiş fiyatlarla yapılan backtestten ayrı hesaplanır."));
 }
 const schedules={
  debt:{title:"Borç ve kredi", fields:[
   ["name","Borç adı","",{type:"text"}],["principal","Kalan anapara (TL)",0],["annual","Nominal yıllık faiz (%)",0,{max:1000}],
   ["payment","Aylık taksit (TL)",0],["extra","Aylık ek erken ödeme (TL)",0],["date","İlk ödeme tarihi","",{type:"date"}]
  ]},
  card:{title:"Kredi kartı", fields:[
   ["name","Kart adı","",{type:"text"}],["cut","Hesap kesim tarihi","",{type:"date"}],["due","Son ödeme tarihi","",{type:"date"}],
   ["limit","Kart limiti (TL)",0,{optional:true}],["totalBalance","Toplam güncel borç (TL)",0,{optional:true}],["balance","Ekstre borcu (TL)",0],["minimum","Asgari ödeme (TL)",0],
   ["installment","Sonraki aylarda taksit (TL)",0],["months","Kalan taksit ayı",0,{max:120,step:1}]
  ]},
  passive:{title:"Pasif gelir takvimi", fields:[
   ["name","Gelir adı","",{type:"text"}],["date","Ödeme tarihi","",{type:"date"}],["amount","Tutar (TL)",0],["account","Finansal hesap","",{type:"text",optional:true}],
   ["type","Gelir türü","rent",{choices:{rent:"Kira",dividend:"Temettü",bond:"Eurobond kuponu",interest:"Mevduat faizi",royalty:"Telif",other:"Diğer"}}],
   ["status","Durum","estimate",{choices:{estimate:"Tahmini",received:"Gerçekleşti"}}],
   ["repeat","Tekrar","once",{choices:{once:"Tek sefer",monthly:"Aylık · 12 ay"}}]
  ]}
 };
 function shiftDate(iso,offset){
  const [y,m,d]=iso.split("-").map(Number), base=new Date(Date.UTC(y,m-1+offset,1));
  const last=new Date(Date.UTC(base.getUTCFullYear(),base.getUTCMonth()+1,0)).getUTCDate();
  base.setUTCDate(Math.min(d,last));return base.toISOString().slice(0,10);
 }
 function scheduler(kind){
  const spec=schedules[kind],container=el("section");container.className="v8-card fi-tool";
  container.append(el("h3",spec.title));
  const form=el("form"), grid=el("div"), status=el("p"), list=el("div");

  grid.className="fi-fields";grid.append(...spec.fields.map(args=>field(...args)));
  if(kind==="passive"){
   const account=grid.querySelector('[name="account"]');
   account.setAttribute("list","accountSuggestions");
  }
  const save=el("button","Planı kaydet");save.type="submit";save.className="primary";
  const clear=el("button","Yeni plan");clear.type="button";clear.className="ghost";
  let editing=null;
  clear.onclick=()=>{editing=null;form.reset();status.textContent="";};
  form.append(grid,save,clear,status);container.append(form,list);
  const amountFields={debt:["principal","payment","extra"],card:["balance","minimum","installment","limit","totalBalance"],passive:["amount"]}[kind];
  form.onsubmit=event=>{
   event.preventDefault();
   try{
    const v=Object.fromEntries(new FormData(form));v.name=v.name.trim();
    if(!v.name)throw Error("Bir ad gir.");
    if(kind==="card"&&v.cut>v.due)throw Error("Son ödeme tarihi hesap kesiminden önce olamaz.");
    for(const name of amountFields)v[name]=cents(v[name]||0);
    if(kind==="card"&&v.totalBalance&&v.totalBalance<v.balance)throw Error("Toplam kart borcu ekstre borcundan düşük olamaz.");
   if(kind==="card"&&v.minimum>v.balance)throw Error("Asgari ödeme ekstre borcunu aşamaz.");
    FinanceRecords.put(kind,v,editing||undefined);clear.click();draw();
   }catch(error){status.textContent=error.message;}
  };
  function draw(){
   const rows=FinanceRecords.list(kind).sort((a,b)=>(a.value.due||a.value.date).localeCompare(b.value.due||b.value.date));
   list.replaceChildren();
   if(kind==="card"&&rows.length){
    const liabilities=new Map();
    for(const {value:v} of rows){
     for(let i=0;i<=Number(v.months);i++){
      const month=shiftDate(v.due,i).slice(0,7);
      liabilities.set(month,(liabilities.get(month)||0)+(i?v.installment:v.balance));
     }
    }
    list.append(el("h4","Aylık kart yükümlülükleri"),metrics([...liabilities].sort().slice(0,12).map(([month,value])=>[month,money(value)])),
     chart([...liabilities].sort().slice(0,12).map(([month,value])=>({month,value})),[{key:"value",label:"Kart yükümlülüğü"}],p=>p.month+" · "+money(p.value)));
   }

   if(kind==="passive"&&rows.length){
    const month=currentMonth(),year=month.slice(0,4);
    const planned=rows.flatMap(({value:v})=>Array.from({length:v.repeat==="monthly"?12:1},(_,i)=>
     ({date:shiftDate(v.date,i),amount:v.amount,received:i===0&&v.status==="received",type:v.type})));
    const selected=planned.filter(p=>p.date.startsWith(month)),next=planned.filter(p=>!p.received&&p.date>=today())
     .sort((a,b)=>a.date.localeCompare(b.date))[0];
    const total=items=>items.reduce((sum,row)=>sum+row.amount,0);
    const received=total(selected.filter(p=>p.received));
    const expenses=FinanceAnalysis.months(state.transactions,[month])[0].expense;
    list.append(metrics([["Bu ay planlanan",money(total(selected))],["Bu yıl planlanan",money(total(planned.filter(p=>p.date.startsWith(year))))],
     ["Bu ay gerçekleşen",money(received)],["Bu ay beklenen",money(total(selected)-received)],
     ["Sonraki ödeme",next?next.date+" · "+money(next.amount):"—"],["Gerçekleşen gelir / aylık gider",expenses>0?pct(received/expenses):"—"]]));
    const types=schedules.passive.fields.find(f=>f[0]==="type")[3].choices;
    const distribution=Object.entries(types).map(([id,label])=>[label,total(selected.filter(item=>item.type===id))]).filter(([,amount])=>amount>0);
    if(distribution.length)list.append(el("h4","Bu ay kaynak dağılımı"),metrics(distribution.map(([label,amount])=>[label,money(amount)])));
   }
   if(!rows.length)list.append(el("p","Henüz plan bulunmuyor."));
   for(const record of rows){
    const v=record.value, section=el("section");section.className="fi-plan-row";
    section.append(el("h4",v.name));
    if(kind==="debt"){
     const inputs={principal:v.principal,annual:v.annual/100,payment:v.payment};
     const regular=FinancePlanning.loan(inputs), early=FinancePlanning.loan({...inputs,extra:v.extra});
     section.append(metrics([["Kalan anapara",money(v.principal)],["Aylık taksit",money(v.payment)],
      ["Yıllık faiz",pct(v.annual/100)],["Toplam geri ödeme",regular.settled?money(regular.total):"Taksit yetersiz veya 600 ayı aşıyor"],
      ["Erken ödeme toplamı",early.settled?money(early.total):"Kapanış hesaplanamadı"],
      ["Erken ödeme tasarrufu",regular.settled&&early.settled?money(regular.total-early.total):"—"]]));
     const details=el("details");details.append(el("summary","Ödeme takvimi · "+early.schedule.length+" ay"));
     const dates=el("ol");for(const row of early.schedule)dates.append(el("li",shiftDate(v.date,row.month-1)+" · "+money(row.paid)+" · Kalan "+money(row.balance)));
     details.append(dates);section.append(details);
    }else if(kind==="card"){
     
     const total=v.totalBalance||v.balance,limit=v.limit||0;
     section.append(metrics([["Hesap kesimi",v.cut],["Son ödeme",v.due],["Ekstre borcu",money(v.balance)],
      ["Güncel toplam borç",v.totalBalance?money(total):"Yalnız ekstre kaydedildi"],
      ["Kart limiti",limit?money(limit):"—"],["Kullanılabilir limit",limit?money(limit-total):"—"],
      ["Limit kullanımı",limit?pct(total/limit):"—"],["Asgari ödeme",money(v.minimum)],
      ["Asgari ödeme sonrası kalan ekstre",money(v.balance-v.minimum)],["Tam ödeme sonrası kalan ekstre",money(0)],
      ["Kalan taksit ayı",String(v.months)]]));
     const details=el("details");details.append(el("summary","Gelecek taksitler"));
     const dates=el("ul");
     for(let i=1;i<=Number(v.months);i++)dates.append(el("li",shiftDate(v.due,i)+" · "+money(v.installment)));
     if(!dates.childElementCount)dates.append(el("li","Taksit girilmedi."));
     details.append(dates);section.append(details);
     const transfer=el("button","Hesaplar arası ödeme aç");transfer.type="button";transfer.className="ghost";
     transfer.onclick=()=>{document.querySelector("#financePlanDialog").close();v5Show("finance");v7OpenTab("accounts");document.querySelector("#v7TransferAmount").value=(v.balance/100).toFixed(2);document.querySelector("#v7TransferFrom").focus();};
     section.append(transfer);
    }else{
     const entries=el("ul");
     for(let i=0;i<(v.repeat==="monthly"?12:1);i++)entries.append(el("li",shiftDate(v.date,i)+" · "+money(v.amount)+" · "+(!i&&v.status==="received"?"Gerçekleşti":"Tahmini")));
     const types=schedules.passive.fields.find(f=>f[0]==="type")[3].choices;

     section.append(el("p",types[v.type]||"Diğer"),entries);
     if(v.status==="received"&&v.date<=today()&&v.amount>0){
      const marker="passive:"+record.id+":"+v.date;
      const posted=state.transactions.some(t=>t.note===marker);
      const post=el("button",posted?"Deftere aktarıldı":"Gerçekleşen geliri deftere aktar");
      post.type="button";post.disabled=posted;
      post.onclick=()=>{
       if(state.transactions.some(t=>t.note===marker||t.type==="income"&&t.date===v.date&&
          t.description===v.name&&t.amount===v.amount/100&&t.cardName===(v.account||""))){
        status.textContent="Bu gelire ait mevcut bir işlem var.";return;
       }
       if(!confirm("Gerçekleşen gelir işlem defterine aktarılsın mı?"))return;
       const recordToPost={id:crypto.randomUUID(),type:"income",amount:v.amount/100,category:"Diğer Gelir",
        payment:"Havale / EFT",cardName:v.account||"",description:v.name,note:marker,date:v.date,updatedAt:new Date().toISOString()};
       state.transactions.push(recordToPost);
       try{save(false);}catch(error){state.transactions.pop();status.textContent=error.message;return;}
       v5Refresh();draw();
      };
      section.append(post);
     }
    }
    const edit=el("button","Düzenle"),del=el("button","Plandan kaldır");
    edit.type=del.type="button";edit.className=del.className="ghost";
    edit.onclick=()=>{editing=record.id;for(const [name,value] of Object.entries(v)){
     if(form.elements[name])form.elements[name].value=amountFields.includes(name)?value/100:value;
    }form.elements.name.focus();status.textContent="Plan düzenleniyor."};
    del.onclick=()=>{try{FinanceRecords.put(kind,null,record.id,true);clear.click();draw();}catch(error){status.textContent=error.message;}};
    section.append(edit,del);list.append(section);
   }
  }
  draw();
  return container;
 }

 function newLoan(){
  return tool("Yeni kredi hesapla",[
   field("principal","Anapara (TL)",100000,{min:.01}),field("months","Vade (ay)",12,{min:1,max:600,step:1}),
   field("rate","Faiz oranı (%)",3,{min:0,max:1000}),
   field("basis","Faiz dönemi","monthly",{choices:{monthly:"Aylık",nominal:"Nominal yıllık",effective:"Efektif yıllık"}}),
   field("tax","Faiz üzerinden vergi (%)",0,{min:0,max:100}),
   field("cost","Tek seferlik masraf ve sigorta (TL)",0),field("extra","Aylık ek ödeme (TL)",0),
   field("date","İlk ödeme tarihi",today(),{type:"date"})
  ],v=>{
   const principal=cents(v.principal),rate=Number(v.rate)/100,months=Number(v.months);
   const monthly=v.basis==="monthly"?rate:v.basis==="effective"?Math.expm1(Math.log1p(rate)/12):rate/12;
   const annual=monthly*(1+Number(v.tax)/100)*12;
   if(!FinanceFinal.date(v.date))throw Error("İlk ödeme tarihini seç.");
   const payment=FinancePlanning.paymentFor(principal,annual,months);
   const normal=FinancePlanning.loan({principal,annual,payment,limit:months});
   const early=FinancePlanning.loan({principal,annual,payment,extra:cents(v.extra),limit:months});
   const cost=cents(v.cost);
   const table=el("table");table.className="v8-table";
   const header=table.createTHead().insertRow();
   for(const label of ["Tarih","Ödeme","Anapara","Faiz ve vergi","Ek ödeme","Kalan borç"])header.append(el("th",label));
   const body=table.createTBody();
   for(const row of early.schedule){
    const tr=body.insertRow();
    for(const cell of [shiftDate(v.date,row.month-1),money(row.paid),money(row.paid-row.interest),
     money(row.interest),money(Math.max(0,row.paid-payment)),money(row.balance)])tr.insertCell().textContent=cell;
   }
   const wrap=el("div");wrap.className="v8-tablewrap";wrap.append(table);
   return [metrics([["Aylık taksit",money(payment)],["Toplam ödeme, ek masraf dahil",money(normal.total+cost)],
    ["Toplam faiz ve vergi",money(normal.interest)],["Masraf / sigorta",money(cost)],["Kalan anapara",money(early.balance)],
    ["Taksit sayısı",String(early.schedule.length)],["Borç bitişi",shiftDate(v.date,early.schedule.length-1)],
    ["Erken kapanış",normal.schedule.length-early.schedule.length+" ay"],
    ["Faiz ve vergi tasarrufu",money(normal.interest-early.interest)],
    ["Erken ödeme dahil yeni toplam",money(early.total+cost)],
    ["Aylık / nominal yıllık / efektif yıllık faiz",[monthly,monthly*12,Math.expm1(12*Math.log1p(monthly))].map(pct).join(" / ")]]),wrap];
  },"Eşit taksitli sabit faiz. Girilen vergi faizle birlikte taksite yansır. Tek seferlik masraf ayrıca toplanır.");
 }
 function open(){

  const host=document.querySelector("#financePlanContent"),nav=el("div"),body=el("div");
  nav.className="row";
  const builders=[["Mevcut kredi",()=>scheduler("debt")],["Yeni kredi",newLoan],
   ["Kredi kartı",()=>scheduler("card")],["Pasif gelir",()=>scheduler("passive")]];
  const panels=new Map();
  for(const [title,build] of builders){
   const button=el("button",title);button.type="button";button.className="ghost";
   button.onclick=()=>{
    if(!panels.has(title))panels.set(title,build());
    for(const control of nav.children)control.setAttribute("aria-pressed",String(control===button));
    body.replaceChildren(panels.get(title));
   };
   nav.append(button);
  }
  host.replaceChildren(nav,body);nav.firstElementChild.click();
  document.querySelector("#financePlanDialog").showModal();
 }
 return {property,open};
})();
