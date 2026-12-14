"use strict";

function openShoppingAnalysis(){
 const {el,field,metrics,money,pct,chart,number}=FinanceUI;
 const {canonical,comparable,basketDetails,statistics,range,between,monthShift,monthRange}=FinanceShopping;
 const dialog=document.querySelector("#financeShoppingDialog");
 const panel=document.querySelector("#financeShoppingContent");
 const form=el("form"), output=el("div");
 form.className="fi-fields";
 const controls=[
  field("period","Dönem","month",{choices:{month:"Bu ay",previous:"Önceki ay",m1:"Son 1 ay",m3:"Son 3 ay",m6:"Son 6 ay",m12:"Son 12 ay",year:"Bu yıl",lastYear:"Geçen yıl",all:"Tüm zamanlar",custom:"Özel aralık"}}),
  field("start","Başlangıç",today().slice(0,7)+"-01",{type:"date"}),
  field("end","Bitiş",today(),{type:"date"}),
  field("view","Görünüm","summary",{choices:{summary:"Özet",products:"Ürün fiyatları",basket:"Sepet enflasyonu",markets:"Market karşılaştırması",receipts:"Fiş geçmişi"}}),
  field("product","Ürün ara veya seç","",{type:"search",optional:true}),
  field("store","Market","",{choices:{"":"Tüm marketler"}}),
  field("comparison","Sepet karşılaştırması","days",{choices:{days:"İlk ve son alışveriş günü",previous:"Önceki ay",m3:"3 ay önce",m6:"6 ay önce",m12:"12 ay önce",custom:"Özel dönemler"}}),
  field("baseStart","Baz dönem başı",monthRange(monthShift(today().slice(0,7),-1))[0],{type:"date"}),
  field("baseEnd","Baz dönem sonu",monthRange(monthShift(today().slice(0,7),-1))[1],{type:"date"})
 ];
 const dates=controls.slice(1,3), baseDates=controls.slice(7);
 form.append(...controls);
 const list=el("datalist");list.id="shoppingProducts";form.elements.product.setAttribute("list",list.id);
 panel.replaceChildren(form,list,output);
 const sum=(rows,key)=>rows.reduce((total,row)=>total+(row[key]||0),0);
 const groups=(rows,key)=>{
  const map=new Map();
  for(const row of rows){const id=key(row);if(!map.has(id))map.set(id,[]);map.get(id).push(row);}
  return map;
 };
 const table=(headers,rows)=>{
  const wrapper=el("div"), grid=el("table"), head=grid.createTHead().insertRow(), body=grid.createTBody();
  wrapper.style.overflowX="auto";
  for(const label of headers){const cell=el("th",label);cell.scope="col";head.append(cell);}
  for(const row of rows){const tr=body.insertRow();for(const value of row){const cell=tr.insertCell();cell.append(value);}}
  wrapper.append(grid);return wrapper;
 };
 const reprice=(entry,price)=>money(price)+"/"+entry.unit;
 const rate=value=>value===null?"—":pct(value);
 const monthly=(rows,key,label)=>chart([...groups(rows,row=>row.date.slice(0,7))].map(([date,items])=>({date,value:sum(items,key)})),[{key:"value",label}],p=>p.date);
 function refresh(){
  const v=Object.fromEntries(new FormData(form)), records=FinanceRecords.list("receipt");
  const lines=FinanceShopping.activeLines(records.map(record=>record.value),state.transactions);
  const bounds=range(v.period.replace(/^m(?=\d)/,""),today(),v.start,v.end);
  const rows=between(lines,bounds);
  dates.forEach(node=>node.hidden=v.period!=="custom");
  baseDates.forEach(node=>node.hidden=v.comparison!=="custom"||v.view!=="basket");
  controls[6].hidden=v.view!=="basket";
  controls[5].hidden=v.view!=="receipts";
  const products=groups(rows.map(row=>({...row,...comparable(row)})).filter(row=>row.key),row=>row.key);
  const productNames=new Map([...products].map(([key,items])=>[key,items.at(-1).label+(items.at(-1).brand?" · "+items.at(-1).brand:"")]));
  const suggestions=[...new Set(rows.map(row=>row.name).concat([...productNames.values()]))].sort((a,b)=>a.localeCompare(b,"tr"));
  list.replaceChildren(...suggestions.map(name=>new Option(name,name)));
  const matches=row=>!v.product||canonical(row.name+" "+(productNames.get(row.key)||row.catalogName||"")).includes(canonical(v.product));
  const stores=[...new Set(rows.map(row=>row.store))].sort((a,b)=>a.localeCompare(b,"tr"));
  form.elements.store.replaceChildren(new Option("Tüm marketler",""),...stores.map(name=>new Option(name,name)));
  form.elements.store.value=stores.includes(v.store)?v.store:"";
  if(!bounds[0]||!bounds[1]||bounds[0]>bounds[1]){output.replaceChildren(el("p","Geçerli bir tarih aralığı seçin."));return;}
  if(!rows.length){output.replaceChildren(el("p","Bu dönemde yapılandırılmış fiş bulunamadı."));return;}
  const first=rows[0].date,last=rows.at(-1).date;
  const count=new Set(rows.map(row=>row.receiptId)).size,total=sum(rows,"net");
  const result=[];
  if(v.view==="summary"){
   const rankings=[...products].map(([key,items])=>[productNames.get(key),statistics(items)]).sort((a,b)=>b[1].change-a[1].change);
   const top=rankings.filter(([,item])=>item.change>0), bottom=rankings.filter(([,item])=>item.change<0).reverse();
   const basket=basketDetails(rows.filter(row=>row.date===first),rows.filter(row=>row.date===last));
   const byMarket=[...groups(rows,row=>row.store)];
   result.push(metrics([["Fişli market harcaması",money(total)],["Doğrulanmış indirim",money(sum(rows,"discount"))],
    ["Ortalama fiş",money(total/count)],["Fiş sayısı",String(count)],["İlk ve son gün sepet değişimi",first===last?"İki alışveriş günü gerekli":rate(basket.change)],["Ortak ürün",first===last?"—":String(basket.count)],
    ["En çok artan",top[0]?.[0]||"—"],["En çok düşen",bottom[0]?.[0]||"—"],
    ["En yüksek harcama",rankings.sort((a,b)=>b[1].spent-a[1].spent)[0]?.[0]||"—"]]),
    el("h4","Aylık market harcaması"),monthly(rows,"net","Harcama"),
    el("h4","Aylık doğrulanmış indirim"),monthly(rows.filter(row=>row.discount!==null&&row.discount!==undefined),"discount","İndirim"),
    el("h4","Market dağılımı"),metrics(byMarket.map(([name,items])=>[name,money(sum(items,"net"))])),
    chart(byMarket.map(([name,items])=>({name,value:sum(items,"net")})),[{key:"value",label:"Market harcaması"}],p=>p.name),
    el("h4","En fazla fiyatı artan ürünler"),chart(top.slice(0,8).map(([name,item])=>({name,value:item.change})),[{key:"value",label:"Fiyat değişimi",format:pct}],p=>p.name),
    el("h4","En sık görülen ürünler"),metrics([...groups(rows,row=>row.name)].sort((a,b)=>b[1].length-a[1].length).slice(0,8).map(([name,items])=>[name,items.length+" satır"])));
  }
  if(v.view==="products"||v.view==="markets"){
   for(const [key,history] of products){
    if(!matches(history.at(-1)))continue;
    const item=history[0],stats=statistics(history);
    result.push(el("h4",productNames.get(key)));
    if(v.view==="products"){
     result.push(metrics([["İlk",reprice(item,stats.first)],["Son",reprice(item,stats.last)],["Ağırlıklı ortalama",reprice(item,stats.average)],["En düşük",reprice(item,stats.min)],["En yüksek",reprice(item,stats.max)],
      ["Fiyat farkı",history.length>1?reprice(item,stats.change):"—"],["Değişim",history.length>1?rate(stats.rate):"Tek gözlem"],["Miktar",number(stats.quantity,3)+" "+item.unit],["Harcama",money(stats.spent)],["Alışveriş günü",String(stats.days)],["Marketler",[...new Set(history.map(row=>row.store))].join(", ")]]),
      chart(history,[{key:"price",label:productNames.get(key)}],p=>p.date+" · "+p.store+" · "+reprice(p,p.price)));
    }else{
     const perStore=[...groups(history,row=>row.store)];
     result.push(table(["Market","Son fiyat","Ağırlıklı ortalama","Gözlem tarihleri"],perStore.map(([store,items])=>[store,reprice(item,items.at(-1).price),reprice(item,statistics(items).average),[...new Set(items.map(row=>row.date))].join(", ")])));
     if(perStore.length>1){
      const prices=perStore.map(([,items])=>items.at(-1).price), min=Math.min(...prices),max=Math.max(...prices);
      result.push(el("p","Son gözlemlerin farkı "+reprice(item,max-min)+(min>0?" · "+pct(max/min-1):"")+"."));
     }
    }
   }
   if(v.view==="markets"){
    for(const related of groups([...products.values()],items=>items[0].family).values()){
     if(related.length<2||!related.some(items=>matches(items.at(-1))))continue;
     result.push(el("h4","Farklı paketlerin birim fiyatları"),table(["Paket","Market","Tarih","Son birim fiyat"],related.map(items=>{
      const row=items.at(-1);return [row.name,row.store,row.date,reprice(row,row.price)];
     })));
    }
   }
   if(v.view==="markets"&&stores.length>1){
    const byStore=groups(rows,row=>row.store);
    result.push(el("h4","Marketler arası sabit sepet"));
    for(const [i,store] of stores.entries())for(const other of stores.slice(i+1)){
     const comparison=basketDetails(byStore.get(store),byStore.get(other));
     result.push(el("p",store+" → "+other+" · "+comparison.count+" ortak ürün"+(comparison.change===null?" · En az 3 ortak ürün gerekiyor":" · "+money(comparison.oldCost)+" → "+money(comparison.newCost)+" · "+pct(comparison.change))));
    }
   }
   if(!result.length)result.push(el("p","Aramayla eşleşen, birim fiyatı hesaplanabilir ürün yok."));
  }
  if(v.view==="basket"){
   let base=v.comparison==="days"?[first,first]:v.comparison==="custom"?[v.baseStart,v.baseEnd]:monthRange(monthShift(bounds[1].slice(0,7),-(Number(v.comparison.slice(1))||1)));
   const recent=v.comparison==="days"?[last,last]:bounds;
   if(!base[0]||!base[1]||base[0]>base[1]||base[1]>=recent[0]){
    result.push(el("p",v.comparison==="days"?"Sepet karşılaştırması için iki ayrı alışveriş günü gerekli.":"Baz dönem, karşılaştırma döneminden önce bitmeli."));
   }else{
    const earlier=between(lines,base), current=between(lines,recent), basket=basketDetails(earlier,current);
    const entries=new Map([...earlier,...current].flatMap(row=>{const item=comparable(row);return item?[[item.key,item]]:[];}));
    result.push(el("p",base.join(" – ")+" → "+recent.join(" – ")),
     metrics([["Ortak ürün",String(basket.count)],["Başlangıç sepeti",basket.count?money(basket.oldCost):"—"],["Karşılaştırma sepeti",basket.count?money(basket.newCost):"—"],["Fark",basket.count?money(basket.newCost-basket.oldCost):"—"],["Kişisel sepet enflasyonu",basket.change===null?"En az 3 ortak ürün gerekiyor":pct(basket.change)]]),
     table(["Ürün","Sabit miktar","Baz birim fiyat","Son birim fiyat","Baz maliyet","Son maliyet","Fark","Değişim"],basket.items.map(item=>{
      const entry=entries.get(item.key);
      return [entry.label,number(item.quantity,3)+" "+entry.unit,reprice(entry,item.basePrice),reprice(entry,item.currentPrice),money(item.baseCost),money(item.currentCost),money(item.currentCost-item.baseCost),pct(item.change)];
     })),
     el("p","Baz miktarlar sabit tutulur. Dönem fiyatları, doğrulanmış net tutarın satın alınan miktara bölünmesiyle hesaplanır. Sonuç yalnızca fişlerdeki ortak ürünleri temsil eder."));
    if(basket.excluded.length)result.push(el("p","Dönemlerden birinde karşılaştırılabilir fiyatı eksik: "+basket.excluded.map(key=>entries.get(key).label).join(", ")));
    const unavailable=[...new Set([...earlier,...current].filter(row=>!comparable(row)||row.net<=0).map(row=>row.name))];
    if(unavailable.length)result.push(el("p","Geçerli miktar, birim veya pozitif net fiyat eksik: "+unavailable.join(", ")));
    if(basket.change!==null)result.push(chart([{date:base.join(" – "),amount:basket.oldCost},{date:recent.join(" – "),amount:basket.newCost}],[{key:"amount",label:"Sabit sepet maliyeti"}],p=>p.date));
    const official=el("div");result.push(official);shoppingCpi(official,base,recent,basket.change);
   }
  }
  if(v.view==="receipts"){
   for(const [id,items] of groups(rows,row=>row.receiptId)){
    if(form.elements.store.value&&form.elements.store.value!==items[0].store||!items.some(matches))continue;
    const receipt=records.find(record=>record.value.id===id);
    const details=el("details");details.append(el("summary",items[0].store+" · "+items[0].date+" · "+money(sum(items,"net"))));
    details.append(table(["Ürün","Tarih","Miktar","Brüt","İndirim","Net"],items.map(row=>[row.name,row.date,row.quantity===null?"—":number(row.quantity,3)+" "+row.unit,row.gross==null?"—":money(row.gross),row.discount==null?"—":money(row.discount),money(row.net)])));
    const edit=el("button","Ürün ve tarih düzenle"),remove=el("button","Fişi sil");
    edit.type=remove.type="button";
    edit.onclick=()=>editShoppingReceipt(details,receipt,items,refresh);
    remove.onclick=()=>{if(confirm("Fiş ve bağlı giderler silinsin mi?"))updateShoppingReceipt(receipt,null,refresh,details);};
    details.append(edit,remove);result.push(details);
   }
   if(!result.length)result.push(el("p","Filtrelerle eşleşen fiş yok."));
  }
  output.replaceChildren(...result);
 }
 form.onsubmit=event=>{event.preventDefault();refresh();};
 form.oninput=refresh;
 refresh();
 if(!dialog.open)dialog.showModal();
}

async function shoppingCpi(node,base,current,personal){
 const [start,end]=[base[1],current[1]];
 if([...base,...current].some(date=>!date)||start!==FinanceShopping.monthRange(start.slice(0,7))[1]||
  end!==FinanceShopping.monthRange(end.slice(0,7))[1]||end>=today()){
  node.textContent="Resmî TÜFE kıyası için yayımlanmış ay sonları gerekir. Ay içi fiş tarihleri için aylık TÜFE gösterilmez.";return;
 }
 node.textContent="TÜİK / TCMB EVDS TÜFE verisi yükleniyor.";
 try{
  const value=await v81Market("investment_benchmarks",{start_date:start.slice(0,7)+"-01",end_date:end},21600000);
  const series=new Map(value.data?.cpi||[]);
  const first=series.get(start.slice(0,7)+"-01"),last=series.get(end.slice(0,7)+"-01");
  if(value.provider!=="tcmb-evds"||!(first>0)||!(last>0))throw Error("Eksik gözlem");
  const change=last/first-1,source=value.data.sources?.cpi?.label||"TÜİK / TCMB EVDS";
  const spread=personal===null?"":" · Fark "+FinanceUI.number((personal-change)*100)+" yüzde puan";
  node.textContent=source+" · "+start.slice(0,7)+" → "+end.slice(0,7)+" · Genel TÜFE "+FinanceUI.pct(change)+spread+". Gıda TÜFE serisi mevcut değil.";
  if(personal!==null)node.append(FinanceUI.chart([
   {date:start,personal:0,official:0},{date:end,personal,official:change}
  ],[{key:"personal",label:"Kişisel sepet",format:FinanceUI.pct},{key:"official",label:"Genel TÜFE",format:FinanceUI.pct}],point=>point.date));
 }catch{node.textContent="TÜİK / TCMB EVDS üzerinden iki dönemin de yayımlanmış TÜFE değeri alınamadı.";}
}

function editShoppingReceipt(details,record,items,refresh){
 if(details.querySelector("form"))return;
 const {el,field}=FinanceUI, form=el("form");
 const date=field("date","Fiş tarihi",items[0].date,{type:"date"});
 const active=new Map(items.map(row=>[row.id,row]));
 const fields=record.value.lines.filter(line=>active.has(line.id)).map(line=>{
  const row=active.get(line.id);
  const name=field("name","Ürün adı",row.name,{type:"text"});
  const brand=field("brand","Marka",row.brand,{type:"text",optional:true});
  const catalog=field("catalog","Ortak ürün adı",row.catalogName,{type:"text",optional:true});
  const quantity=field("quantity","Miktar",row.quantity,{min:"0.001",optional:true});
  const unit=field("unit","Birim",row.unit||"adet",{choices:{adet:"Adet",kg:"kg",g:"g",l:"L",ml:"ml",cl:"cl"}});
  form.append(name,brand,catalog,quantity,unit);
  return {row,name:name.lastChild,brand:brand.lastChild,catalog:catalog.lastChild,quantity:quantity.lastChild,unit:unit.lastChild};
 });
 const button=el("button","Fiş düzenlemesini kaydet");
 form.prepend(date,el("p","Aynı ürün için ortak ürün adı kullanın. Ayırmak istediğiniz ürünlere farklı ortak adlar verin."));
 form.append(button);details.append(form);
 form.onsubmit=event=>{
  event.preventDefault();
  if(fields.some(({name})=>!name.value.trim()))return;
  const changes=new Map(fields.map(({row,name,brand,catalog,quantity,unit})=>[row.id,{
   name:name.value.trim(),ocrName:row.ocrName||row.name,brand:brand.value.trim(),catalogName:catalog.value.trim(),
   quantity:quantity.value?Number(quantity.value):null,unit:unit.value
  }]));
  const lines=record.value.lines.map(line=>({...line,...changes.get(line.id)}));
  updateShoppingReceipt(record,{...record.value,lines,date:date.lastChild.value},refresh,details);
 };
}

function updateShoppingReceipt(record,next,refresh,details){
 const prior=state.transactions, queued=deletedIds(), ids=new Set(record.value.lines.map(row=>row.transactionId).filter(Boolean));
 const byId=new Map(next?.lines.map(row=>[row.transactionId,row]));
 const stamp=new Date().toISOString();
 try{
  if(!accountMatches())throw Error("Kayıt için hesap doğrulaması gerekiyor.");
  if(next)state.transactions=prior.map(t=>{
   const row=byId.get(t.id);
   return row?{...t,date:next.date,description:next.store+" · "+row.name,updatedAt:stamp}:t;
  });
  else{
   state.transactions=prior.filter(t=>!ids.has(t.id));
   ids.forEach(queueDeletedId);
  }
  save(false,false);
  FinanceRecords.put("receipt",next||record.value,record.id,!next);
 }catch(error){
  state.transactions=prior;
  try{unqueueDeletedIds([...ids].filter(id=>!queued.has(id)));save(false,false);}catch{}
  details.append(FinanceUI.el("p",error.message));return;
 }
 render();v5Refresh();refresh();
}

