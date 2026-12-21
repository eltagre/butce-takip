"use strict";

const FinanceFinalUI=(()=>{
 const q=id=>document.getElementById(id);
 const fmt=n=>Number.isFinite(n)?new Intl.NumberFormat("tr-TR",{maximumFractionDigits:2}).format(n):"—";
 const dayLabel=day=>FinanceFinal.date(day)?new Date(day+"T00:00:00Z").toLocaleDateString("tr-TR",{timeZone:"UTC"}):"—";
 function make(tag,text){
  const item=document.createElement(tag);
  if(text!==undefined)item.textContent=text;
  return item;
 }
 function button(label,action){
  const b=make("button",label);b.type="button";b.className="ghost";b.onclick=action;return b;
 }
 function monthly(month){
  const data=v7?.monthlyBudgets||{};
  return Object.hasOwn(data,month)?data[month]:state.monthlyBudget>0?state.monthlyBudget:null;
 }
 function categories(month){
  const map=v7.categoryBudgetMonths||{};
  const limits=Object.hasOwn(map,month)?map[month]:v7.categoryBudgets;
  return Object.fromEntries(Object.entries(limits||{}).map(([key,value])=>[CategoryCatalog.canonical("expense",key),value]));
 }
 function renderBudget(month,spent){
  const limit=monthly(month),stat=FinanceFinal.budget(limit,spent);
  q("budgetPct").textContent=stat.usage===null?"—":new Intl.NumberFormat("tr-TR",{style:"percent",maximumFractionDigits:2}).format(stat.usage);
  q("budgetBar").style.width=stat.width+"%";
  q("budgetText").textContent=limit===null?stat.status:money(spent)+" / "+money(limit)+" · "+stat.status;
  const d=today(),passed=Number(d.slice(8,10)),length=new Date(Number(d.slice(0,4)),Number(d.slice(5,7)),0).getDate();
  q("monthlyBudgetForecast").textContent=month===currentMonth()&&limit!==null?
   "Günlük kalan harcama hakkı "+money(Math.max(0,stat.remaining)/(length-passed+1))+
   " · Ay sonu harcama tahmini "+money(spent/passed*length):"";
  return stat;
 }
 function renderCategories(){
  const host=q("v7CategoryBudgets"),limits=categories(selectedMonth);
  const month=state.transactions.filter(t=>t.date?.startsWith(selectedMonth)&&budgetType(t)==="expense");
  const names=CategoryCatalog.optionsFor("expense");
  const overall=monthly(selectedMonth),total=Object.values(limits).reduce((sum,n)=>sum+Math.max(0,Number(n)||0),0);
  q("v85CategoryLimit").textContent=v51MonthLabel(selectedMonth)+" · Kategori limitleri "+money(total)+
   (overall===null?" · Genel aylık limit belirlenmedi":" / Genel limit "+money(overall))+
   (overall!==null&&total>overall?" · Genel limit "+money(total-overall)+" aşılıyor":"");
  host.replaceChildren();
  for(const name of names){
   const spent=month.filter(t=>CategoryCatalog.canonical("expense",t.category)===name).reduce((sum,t)=>sum+Number(t.amount),0);
   const limit=Object.hasOwn(limits,name)?Number(limits[name]):null,stat=FinanceFinal.budget(limit,spent);
   const row=make("div"),header=make("div"),label=make("label",name),input=make("input");
   row.className="v7-budgetrow";header.className="v7-budgettop";
   input.type="number";input.min="0";input.step=".01";input.value=limit??"";input.placeholder="Limit";
   input.setAttribute("aria-label",name+" limiti");input.dataset.catbudget=name;
   input.onchange=()=>{
    if(!input.validity.valid)return;
    const entries={...categories(selectedMonth)};
    if(input.value==="")delete entries[name];else Object.defineProperty(entries,name,{value:input.valueAsNumber,enumerable:true,configurable:true,writable:true});
    (v7.categoryBudgetMonths??={})[selectedMonth]=entries;v7Save(false);
   };
   const details=make("p",money(spent)+" harcandı · "+stat.status+
    (stat.usage===null?"":" · Kullanım "+investmentPercent(stat.usage))+
    (stat.over>0?" · Aşım "+money(stat.over)+(stat.overRate===null?"":" ("+investmentPercent(stat.overRate)+")"):
     stat.remaining===null?"":" · Kalan "+money(stat.remaining)));
   details.className=stat.over>0?"small bad":"small";
   const progress=make("progress");progress.max=100;progress.value=stat.width;progress.setAttribute("aria-label",name+" kullanım oranı");
   label.append(input);header.append(label);row.append(header,details);
   if(limit!==null)row.append(progress);host.append(row);
  }
 }
 let editingTransfer="";
 function transfer(t=null,from=""){
  editingTransfer=t?.id||"";
  q("v7TransferFrom").innerHTML=v7AccountOptions(t?.from||from,t?.from);
  q("v7TransferTo").innerHTML=v7AccountOptions(t?.to,t?.to);
  q("v7TransferAmount").value=t?.amount??"";
  q("v7TransferDate").value=t?.date||today();q("v7TransferDesc").value=t?.description||"";
  q("v7ResetTransfer").hidden=!t;q("v7DoTransfer").textContent=t?"Değişiklikleri kaydet":"Transferi kaydet";
  if(t||from)q("v7TransferAmount").focus();
 }
 function renderAccounts(){
  const host=q("v7AccountsList"),sum=q("v7AccountSummary"),all=v7.accounts;
  const amount=all.filter(a=>!a.archived).reduce((total,a)=>total+v7AccountBalance(a),0);
  const balances=make("strong",money(amount));
  sum.replaceChildren(make("div",all.filter(a=>!a.archived).length+" aktif hesap"),balances);
  host.replaceChildren();
  for(const a of all){
   const card=make("article");card.className="v7-account";card.dataset.account=a.id;
   const header=make("strong",a.name),kind=make("p",a.type+(a.archived?" · Arşivde":""));
   const value=make("div",money(v7AccountBalance(a)));value.className="balance";
   const actions=make("div");actions.className="v7-goal-actions";
   const start=type=>{
    openTxn(type);
    q("txnFinancialAccount").value=a.id;q("cardName").value=a.name;
   };
   if(!a.archived)actions.append(button("Gelir ekle",()=>start("income")),button("Gider ekle",()=>start("expense")),
    button("Transfer",()=>transfer(null,a.id)));
   actions.append(button("Hesap hareketleri",()=>movements(a)),button("Düzenle",()=>v7OpenAccount(a.id)));
   card.append(header,kind,value,actions);host.append(card);
  }
  if(!all.length)host.append(make("p","Bakiyelerini takip etmek için bir hesap ekle."));
  q("v7TransferFrom").innerHTML=v7AccountOptions(q("v7TransferFrom").value,editingTransfer&&q("v7TransferFrom").value);
  q("v7TransferTo").innerHTML=v7AccountOptions(q("v7TransferTo").value,editingTransfer&&q("v7TransferTo").value);
  const history=q("v7TransferHistory");history.replaceChildren();
  for(const t of [...v7.transfers].sort((a,b)=>String(b.date).localeCompare(a.date)).slice(0,50)){
   const row=make("div");row.className="row";
   row.append(make("span",dayLabel(t.date)+" · "+(v7AccountName(t.from)||"Eski hesap")+" → "+
    (v7AccountName(t.to)||"Eski hesap")+" · "+money(t.amount)+(t.cancelledAt?" · İptal edildi":"")));
   if(!t.cancelledAt)row.append(button("Düzenle",()=>transfer(t)),button("İptal et",()=>{
    if(!confirm("Transfer iptal edilsin mi? Hesap bakiyeleri yeniden hesaplanacak."))return;
    t.cancelledAt=new Date().toISOString();transfer();v7Save();
   }));
   history.append(row);
  }
 }
 function movements(account){
  const dialog=make("dialog"),list=make("ul");
  const movements=state.transactions.filter(t=>FinanceFinal.accountMatches(t,account)).map(t=>
   [t.date,t.description||t.category,(t.type==="income"?"+":"−")+money(t.amount)]);
  for(const t of v7.transfers.filter(t=>[t.from,t.to].includes(account.id))){
   movements.push([t.date,t.cancelledAt?"İptal edilen transfer":"Transfer",(t.from===account.id?"−":"+")+money(t.amount)]);
  }
  for(const [day,name,value] of movements.sort((a,b)=>String(b[0]).localeCompare(a[0]))){
   list.append(make("li",dayLabel(day)+" · "+name+" · "+value));
  }
  dialog.append(make("h3",account.name+" hareketleri"),movements.length?list:make("p","Bu hesapta hareket yok."),
   button("Kapat",()=>dialog.close()));
  dialog.onclose=()=>dialog.remove();document.body.append(dialog);dialog.showModal();
 }

 function goalSources(goal){
  const field=q("v7GoalSource"),currency=q("v7GoalCurrency").value;
  const selected=field.value||goal?.source||"";
  field.replaceChildren(new Option("Manuel birikim",""));
  if(currency==="TRY")for(const a of v7.accounts.filter(a=>!a.archived&&a.type!=="Kredi Kartı"))field.add(new Option(a.name,"account:"+a.id));
  for(const a of v8.assets){
   if(currency===a.currency)field.add(new Option(a.name,"asset:"+a.id));
   else if(currency==="Gram altın"&&a.type==="gold")field.add(new Option(a.name,"grams:"+a.id));
  }
  if([...field.options].some(o=>o.value===selected))field.value=selected;
  else if(selected===goal?.source&&currency===(goal.currency||"TRY"))field.add(new Option("Bağlı kaynak kullanılamıyor",selected,true,true));
  q("v7GoalCurrent").readOnly=Boolean(field.value);
 }
 function linkedGoal(g){
  if(!g.source)return g.current;
  const [kind,id]=g.source.split(":");
  if(kind==="account"){
   const account=v7.accounts.find(a=>a.id===id);
   return account&&!account.archived&&g.currency==="TRY"?Math.max(0,v7AccountBalance(account)):null;
  }
  const asset=v8.assets.find(a=>a.id===id);
  if(!asset)return null;
  if(kind==="grams")return asset.type==="gold"&&g.currency==="Gram altın"?Number(asset.qty||0):null;
  if(g.currency!==asset.currency)return null;
  return asset.type==="deposit"&&asset.deposit?InvestmentAssets.estimate(asset.deposit,today(),asset.currency).value:Number(asset.qty||0)*Number(asset.price||0);
 }
 function goalRender(){
  const host=q("v7GoalsList");host.replaceChildren();
  if(!v7.goals.length)host.append(make("p","Bir hedef tutarı, tarih ve aylık katkı belirleyerek birikimini planla."));
  for(const g of v7.goals){
   const current=linkedGoal(g),result=current===null?null:FinanceFinal.goal({...g,current},today());
   if(!result){const row=make("p",g.name+" · Bağlı birikim kaynağı kullanılamıyor.");row.append(button("Düzenle",()=>v7OpenGoal(g.id)));host.append(row);continue;}
   const unit=g.currency||"TRY",format=n=>!Number.isFinite(n)?"—":unit==="TRY"?money(n):fmt(n)+" "+unit;
   const card=make("article");card.className="v7-goal";
   const heading=make("strong",g.name+(g.archived?" · Arşivde":""));
   const progress=make("progress");progress.max=1;progress.value=Math.min(1,result.progress);progress.setAttribute("aria-label","Hedef ilerlemesi");
   card.append(heading,make("p",format(current)+" / "+format(g.target)+" · "+investmentPercent(result.progress)),progress);
   const facts=[
    ["Kalan",format(result.left)],["Hedef tarihi",dayLabel(g.date)],
    ["Kalan süre",result.days===null?"—":result.days+" gün · "+result.months+" tam ay"],
    ["Günlük / haftalık / aylık gerekli", [result.daily,result.weekly,result.required].map(format).join(" / ")],
    ["Planlanan aylık katkı",format(g.monthly||0)],["Tahmini tamamlanma",dayLabel(result.completion)],
    ["Hedef tarihindeki tahmini birikim",format(result.expected)],
    [result.gap>=0?"Hedefe göre fazla":"Hedefe göre eksik",format(result.gap===null?null:Math.abs(result.gap))],
    ["Bugünkü hedef tutarının gelecekteki karşılığı",format(result.futureTarget)]
   ];
   const list=make("dl");
   for(const [label,value] of facts)list.append(make("dt",label),make("dd",value));
   card.append(list,make("p",result.left===0?"Hedef tamamlandı":result.days===0?"Hedef tarihi doldu":
    result.gap===null?"Bir hedef tarihi belirle.":result.gap<0?"Planlanan katkı hedefe yetişmiyor.":"Planlanan katkı hedefe yetişiyor."));
   if(g.annual||g.inflation)card.append(make("p","Tahmin · Yıllık getiri "+investmentPercent(g.annual||0)+" · Enflasyon "+investmentPercent(g.inflation||0)));
   const history=FinanceRecords.list("goalContribution").filter(row=>row.value.goalId===g.id)
    .map(row=>row.value).sort((a,b)=>a.date.localeCompare(b.date));
   if(history.length){
    const details=make("details");details.append(make("summary","Birikim hareketleri"));
    const ul=make("ul");for(const row of history)ul.append(make("li",dayLabel(row.date)+" · "+format(row.amount/100*(row.direction==='withdrawal'?-1:1))));
    details.append(ul);
    let movement=0;const seen=new Map();
    for(const item of history){movement+=item.amount*(item.direction==="withdrawal"?-1:1);seen.set(item.date,{value:movement,date:item.date});}
    const points=[...seen.values()];
    details.append(FinanceUI.chart(points,[{key:"value",label:"Net kayıtlı katkılar"}],point=>dayLabel(point.date)));
    card.append(details);
   }
   const actions=make("div");actions.className="v7-goal-actions";
   function movement(sign){
    q("v7GoalAddId").value=g.id;q("v7GoalMovementSign").value=sign;
    q("v7GoalMovementTitle").textContent=sign===1?"Hedefe para ekle":"Hedeften para çıkar";
    q("v7GoalAddAmount").value="";q("v7GoalAddDialog").showModal();
   }
   if(!g.archived&&!g.source)actions.append(button("Para ekle",()=>movement(1)),button("Para çıkar",()=>movement(-1)));
   actions.append(button("Düzenle",()=>v7OpenGoal(g.id)),button(g.archived?"Arşivden çıkar":"Arşivle",()=>{
    g.archived=!g.archived;v7Save();
   }));
   card.append(actions);host.append(card);
  }
 }

 function wealthHistory(snapshots){
  const host=q("wealthSnapshotChart");
  if(!host)return;
  host.replaceChildren();
  const ordered=[...snapshots].filter(row=>FinanceFinal.date(row.date)&&Number.isFinite(row.total)).sort((a,b)=>a.date.localeCompare(b.date));
  if(ordered.length<2){host.append(make("p","Servet grafiği için en az iki tarihli kayıt ekle."));return;}
  const data=make("div"),status=make("p","Kayıtlı anlık görüntüler · Yatırım nakit akışları ayrı kaydedilmedi.");
  const points=ordered.map(row=>({date:row.date,value:row.total,invested:null,gain:null,return:null,flow:0,quotes:[]}));
  const history={usd:ordered.filter(row=>row.usdtry>0).map(row=>[row.date,row.usdtry]),
   gold:ordered.filter(row=>row.gramGold>0).map(row=>[row.date,row.gramGold])};
  function draw(cpi){
   const result=InvestmentEngine.measure({points},{...history,cpi});
   for(const [mode,metric] of Object.entries(result.metrics)){
    metric.points=metric.points.map(p=>({...p,invested:null,gain:null,return:null,twr:null,
     value:mode==="usd"||mode==="gold"?p.benchmarkDate===p.date?p.value:null:p.value}));
   }
   InvestmentChart.render(data,[{name:"Kayıtlı servet",result}]);
  }
  const fetchCpi=button("TÜFE ile reel geçmişi getir",async()=>{
   fetchCpi.disabled=true;status.textContent="Tarihsel TÜFE alınıyor…";
   const data=await InvestmentData.benchmarks(points[0].date,points.at(-1).date);
   if(!host.contains(fetchCpi))return;
   draw(data.cpi);fetchCpi.disabled=false;
   status.textContent=data.cpi?.length?"Reel değerler ilk kayıt ayının alım gücüyle. Eksik tarihli değerler boş bırakıldı.":
    "Tarihsel TÜFE alınamadı. Kayıtlı nominal, USD ve gram altın değerleri kullanılabilir.";
  });
  host.append(fetchCpi,status,data);draw();
 }
 function setup(){
  q("v7GoalCurrency").onchange=()=>goalSources();
  q("v7GoalSource").onchange=()=>{q("v7GoalCurrent").readOnly=Boolean(q("v7GoalSource").value);};
  q("txnFinancialAccount").onchange=()=>{
   const id=q("txnFinancialAccount").value;
   q("cardName").value=id?v7AccountName(id):"";
  };
  q("cardName").oninput=()=>{q("txnFinancialAccount").value="";};
  q("monthlyBudgetEdit").onclick=()=>{
   q("monthlyBudgetTitle").textContent=v51MonthLabel(selectedMonth)+" bütçesi";
   q("monthlyBudgetAmount").value=monthly(selectedMonth)??"";
   q("monthlyBudgetDialog").showModal();
  };
  q("monthlyBudgetCategory").onclick=()=>{v5Show("finance");v7OpenTab("catbudgets");};
  q("monthlyBudgetCopy").onclick=()=>{q("monthlyBudgetAmount").value=monthly(shift(selectedMonth,-1))??"";};
  q("monthlyBudgetCancel").onclick=()=>q("monthlyBudgetDialog").close();
  q("monthlyBudgetForm").onsubmit=event=>{
   event.preventDefault();
   const input=q("monthlyBudgetAmount");if(!input.validity.valid)return;
   (v7.monthlyBudgets??={})[selectedMonth]=input.value===""?null:input.valueAsNumber;
   q("monthlyBudgetDialog").close();v7Save();render();v5Refresh();
  };
  q("categoryBudgetCopy").onclick=()=>{
   if(!confirm("Seçili ayın kategori limitleri önceki ayın limitleriyle değiştirilsin mi?"))return;
   (v7.categoryBudgetMonths??={})[selectedMonth]={...categories(shift(selectedMonth,-1))};v7Save();
  };
  q("v7ResetTransfer").onclick=()=>transfer();
  q("v7DoTransfer").onclick=()=>{
   const from=q("v7TransferFrom").value,to=q("v7TransferTo").value,amount=q("v7TransferAmount").valueAsNumber;
   const date=q("v7TransferDate").value,old=v7.transfers.find(t=>t.id===editingTransfer&&!t.cancelledAt);
   if(!from||!to||from===to||!(amount>0)||!FinanceFinal.date(date)||date>today()){
    v6Toast("Hesapları, tarihi ve pozitif tutarı kontrol et.");return;
   }
   const values={from,to,amount,date,description:q("v7TransferDesc").value.trim()};
   if(old)Object.assign(old,values);else v7.transfers.push({id:v7Id(),...values});
   transfer();v7Save();
  };
 }
 return {linkedGoal,monthly,renderBudget,renderCategories,renderAccounts,goalRender,goalSources,wealthHistory,setup};
})();
