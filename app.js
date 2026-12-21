const scopedKeys=["butcem_v1","butcem_v5_deleted_ids","butcem_v8_wealth","butcem_v8_prices","butcem_v81_market_cache","butcem_v7_finance","butcem_v5_preferences","butcem_v83_intelligence"];
const ownerMarker="butcem_local_owner_v1";
const activeAccountKey="butcem_active_account_v1";
const legacyOwner=localStorage.getItem(ownerMarker);
const bootOwner=sessionStorage.getItem(activeAccountKey) ?? legacyOwner ?? "";
function scopedKey(key, owner=bootOwner){
 return owner ? "butcem_account:"+owner+":"+key : legacyOwner ? "butcem_guest:"+key : key;
}
function migrateLegacy(owner){
 const marker="butcem_account:"+owner+":legacy-imported";
 if(localStorage.getItem(marker))return;
 for(const key of scopedKeys){
  const old=localStorage.getItem(key), dest=scopedKey(key,owner);
  if(old!==null&&localStorage.getItem(dest)===null)localStorage.setItem(dest,old);
 }
 const templates=localStorage.getItem("butcem_templates_local");
 if(templates!==null&&localStorage.getItem("butcem_templates_"+owner)===null){
  localStorage.setItem("butcem_templates_"+owner,templates);
 }
 localStorage.setItem(marker,"1");
}
if(bootOwner&&bootOwner===legacyOwner)migrateLegacy(bootOwner);
let switchingAccount=false;
function accountMatches(){
 return !switchingAccount&&bootOwner===(currentUser?.id||"")&&localStorage.getItem(ownerMarker)===legacyOwner;
}
window.addEventListener("storage", event=>{
 if(event.key===ownerMarker&&event.newValue!==legacyOwner){
  switchingAccount=true;
  document.body.classList.add("v870-session-pending");
  location.reload();
 }
});
const KEY = scopedKey("butcem_v1");
const DATA_VERSION=4;
const DEFAULT_CATS=["Yemek","Kahve","Market","Benzin","Ulaşım","Alışveriş","Eğlence","Ev / Kira","Faturalar","Abonelikler","Sağlık","Eğitim","Seyahat / Tatil","Hediye","Kişisel Bakım","Araç","Evcil Hayvan","Vergi / Harç","Bağış","Diğer"];
const $=s=>document.querySelector(s);
function currentMonth(){let d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`}
let selectedMonth=currentMonth();
let transactionPage=0, transactionFilterKey="";
function normalize(raw){
  const s=(raw&&typeof raw==="object")?raw:{};
  const existing=Array.isArray(s.categories)?s.categories.filter(Boolean):[];const categories=existing.length?[...new Set(existing)]:[...DEFAULT_CATS];return {dataVersion:DATA_VERSION,transactions:Array.isArray(s.transactions)?s.transactions:[],monthlyBudget:Number(s.monthlyBudget)||0,categories,lastBackupAt:s.lastBackupAt||null,settingsUpdatedAt:s.settingsUpdatedAt||null,lastCloudSyncAt:s.lastCloudSyncAt||null};
}
function readLedger(raw){try{return normalize(JSON.parse(raw))}catch{return normalize(null)}}
let savedLedger=localStorage.getItem(KEY);
let state=readLedger(savedLedger);
function save(renderNow=true,queueSync=true){
 if(!accountMatches())throw Error("Yerel kayıtlar başka hesaba bağlı.");
 const latest=localStorage.getItem(KEY);
 let next=state;
 if(latest!==savedLedger){
  const baseline=readLedger(savedLedger), stored=readLedger(latest);
  const original=new Map(baseline.transactions.map(t=>[txKey(t),t]));
  const local=new Map(state.transactions.map(t=>[txKey(t),t]));
  const combined=new Map(stored.transactions.map(t=>[txKey(t),t]));
  for(const [key,transaction] of local){
   if(!original.has(key)||(combined.has(key)&&JSON.stringify(transaction)!==JSON.stringify(original.get(key))))combined.set(key,transaction);
  }
  for(const key of original.keys())if(!local.has(key))combined.delete(key);
  next={...state,transactions:[...combined.values()]};
  for(const key of ["monthlyBudget","categories","lastBackupAt","settingsUpdatedAt","lastCloudSyncAt"]){
   if(JSON.stringify(state[key])===JSON.stringify(baseline[key]))next[key]=stored[key];
  }
 }
 next.dataVersion=DATA_VERSION;
 const serialized=JSON.stringify(next);
 localStorage.setItem(KEY,serialized);
 savedLedger=serialized;
 state=next;
 if(renderNow)render();
 if(queueSync)queueCloudSync();
}
function money(n){return new Intl.NumberFormat("tr-TR",{style:"currency",currency:"TRY",maximumFractionDigits:2}).format(n||0)}
function today(){let d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`}
function shift(mk,n){let [y,m]=mk.split("-").map(Number),d=new Date(y,m-1+n,1);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`}
function mname(mk){let [y,m]=mk.split("-").map(Number);return new Intl.DateTimeFormat("tr-TR",{month:"long",year:"numeric"}).format(new Date(y,m-1,1))}
function day(s){return Number(s.slice(8,10))}
function download(name,text,type){let b=new Blob([text],{type}),a=document.createElement("a");a.href=URL.createObjectURL(b);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
const TRANSFER_CAT="Hesaplar Arası Transfer";
function budgetType(t){return t.category===TRANSFER_CAT?"transfer":t.type}
const INCOME_CATS=["Maaş","Aile Desteği","Burs","Ek Gelir","Satış","Kira Geliri","Faiz / Getiri","Temettü","İade","Hediye","Diğer Gelir"];
const DELETE_QUEUE_KEY = scopedKey("butcem_v5_deleted_ids");
function deletedIds(){try{return new Set(JSON.parse(localStorage.getItem(DELETE_QUEUE_KEY)||"[]").map(String))}catch(e){return new Set()}}
function queueDeletedId(id){const s=deletedIds();s.add(String(id));localStorage.setItem(DELETE_QUEUE_KEY,JSON.stringify([...s]))}
function unqueueDeletedIds(ids){const s=deletedIds();ids.forEach(id=>s.delete(String(id)));localStorage.setItem(DELETE_QUEUE_KEY,JSON.stringify([...s]))}
function fillCategoryOptions(type,selected=""){
 const cats=[...new Set([...CategoryCatalog.optionsFor(type),...(selected?[selected]:[]),TRANSFER_CAT])];
 $("#category").innerHTML="";
 cats.forEach(c=>{let o=document.createElement("option");o.value=c;o.textContent=c;if(c===selected)o.selected=true;$("#category").appendChild(o)});
 $("#category").add(new Option("+ Yeni kategori oluştur","__new_category__"));
}
function updateAccountSuggestions(){
 const vals=[...new Set([...state.transactions.flatMap(t=>[t.cardName,t.payment]),...(typeof v7!=="undefined"?v7.accounts.map(a=>a.name):[])].filter(Boolean))].sort((a,b)=>a.localeCompare(b,"tr"));
 const dl=$("#accountSuggestions");if(dl)dl.innerHTML=vals.map(v=>`<option value="${v51Esc(v)}"></option>`).join("");
}
function openTxn(type,txn=null){
 $("#txnType").value=type;
 $("#txnEditId").value=txn?.id||"";
 $("#txnTitle").textContent=txn?(type==="expense"?"Harcamayı düzenle":"Geliri düzenle"):(type==="expense"?"Harcama ekle":"Gelir ekle");
 $("#amount").value=txn?.amount??"";
 $("#description").value=txn?.description||"";
 $("#date").value=txn?.date||today();
 const last=!txn?state.transactions.filter(t=>t.type===type&&budgetType(t)!=="transfer").sort((a,b)=>String(b.updatedAt||b.date).localeCompare(String(a.updatedAt||a.date)))[0]:null;
 $("#cardName").value=txn?.cardName||last?.cardName||"";
 const account=v7.accounts.find(a=>FinanceFinal.accountMatches({cardName:$("#cardName").value},a));
 $("#txnFinancialAccount").innerHTML=v7AccountOptions(account?.id,account?.id);
 const note=txn?.note||"";$("#v87Tags").value=(note.match(/(?:^|\s)#[\p{L}\p{N}_-]+/gu)||[]).map(x=>x.trim().slice(1)).join(", ");$("#txnNote").value=note.replace(/(?:^|\s)#[\p{L}\p{N}_-]+/gu,"").trim();
 fillCategoryOptions(type,CategoryCatalog.canonical(type,txn?.category||last?.category||""));
 $("#payment").disabled=false;
 const pay=txn?.payment||last?.payment||"Nakit";if(![...$("#payment").options].some(o=>o.value===pay)){let o=document.createElement("option");o.value=pay;o.textContent=pay;$("#payment").appendChild(o)}
 $("#payment").value=pay;
 $("#deleteTxnBtn").style.display=txn?"inline-block":"none";
 $("#duplicateTxnBtn").style.display=txn?"inline-block":"none";
 updateAccountSuggestions();
 $("#txnDialog").showModal();
}
function findTxn(id){return state.transactions.find(t=>String(t.id)===String(id))}
function deleteTransaction(id){
 const t=findTxn(id);if(!t)return;
 if(!confirm(`"${t.description||t.category||"Bu işlem"}" silinsin mi? Bu işlem geri alınamaz.`))return;
 queueDeletedId(id);
 state.transactions=state.transactions.filter(x=>String(x.id)!==String(id));
 state.settingsUpdatedAt=state.settingsUpdatedAt||new Date().toISOString();
 save();
 if($("#txnDialog").open)$("#txnDialog").close();
 if(typeof v5Refresh==="function")v5Refresh();
 v6Toast("İşlem silindi");
}
let quickTxnMode="expense";
function setQuickTxnMode(type){
 quickTxnMode=type;
 $("#expenseBtn").className=type==="expense"?"primary v51-mode-active":"ghost";
 $("#incomeBtn").className=type==="income"?"primary v51-mode-active":"ghost";
}
$("#expenseBtn").onclick=()=>{if(quickTxnMode==="expense")openTxn("expense");else setQuickTxnMode("expense")};
$("#incomeBtn").onclick=()=>{if(quickTxnMode==="income")openTxn("income");else setQuickTxnMode("income")};
$("#fab").onclick=()=>$("#v6QuickDialog").showModal();
setQuickTxnMode("expense");
$("#v6QuickExpense").onclick=()=>{$("#v6QuickDialog").close();setQuickTxnMode("expense");openTxn("expense")};
$("#v6QuickIncome").onclick=()=>{$("#v6QuickDialog").close();setQuickTxnMode("income");openTxn("income")};
$("#cancelTxn").onclick=()=>$("#txnDialog").close();
$("#txnForm").onsubmit=e=>{e.preventDefault();let amount=Number($("#amount").value);if(!(amount>0))return;const editId=$("#txnEditId").value,type=$("#txnType").value;const obj={id:editId||(crypto.randomUUID?crypto.randomUUID():Date.now()+""+Math.random()),type,amount,category:$("#category").value,payment:$("#payment").value,cardName:$("#cardName").value.trim(),description:$("#description").value.trim(),note:[$("#txnNote").value.trim(),...Array.from(new Set($("#v87Tags").value.split(",").map(x=>x.trim().replace(/^#/,"").replace(/[^\p{L}\p{N}_-]/gu,"")).filter(Boolean))).map(x=>"#"+x)].filter(Boolean).join(" "),date:$("#date").value,updatedAt:new Date().toISOString()};if(editId){const i=state.transactions.findIndex(t=>String(t.id)===String(editId));if(i>=0)state.transactions[i]={...state.transactions[i],...obj};else state.transactions.push(obj)}else state.transactions.push(obj);save();$("#txnDialog").close();v6Toast(editId?"İşlem güncellendi":"İşlem kaydedildi");if(typeof v5Refresh==="function")v5Refresh()};
$("#deleteTxnBtn").onclick=()=>{const id=$("#txnEditId").value;if(id)deleteTransaction(id)};
$("#duplicateTxnBtn").onclick=()=>{const id=$("#txnEditId").value,t=findTxn(id);if(!t)return;$("#txnDialog").close();const copy={...t,id:"",date:today(),description:t.description||""};openTxn(t.type,copy);$("#txnEditId").value=""};
$("#prev").onclick=()=>{selectedMonth=shift(selectedMonth,-1);render();if(typeof v5Refresh==="function")v5Refresh()};$("#next").onclick=()=>{let n=shift(selectedMonth,1);if(n<=currentMonth()){selectedMonth=n;render();if(typeof v5Refresh==="function")v5Refresh()}};
$("#settingsBtn").onclick=()=>{$("#monthlyBudget").value=state.monthlyBudget||"";let p=v5GetPrefs?.()||{};$("#v6StartView").value=p.startView||"summary";$("#v6ThemeSelect").value=p.theme||"light";updateBackupStatus();$("#settingsDialog").showModal()};$("#cancelSettings").onclick=()=>$("#settingsDialog").close();
$("#settingsForm").onsubmit=e=>{e.preventDefault();state.monthlyBudget=Math.max(0,Number($("#monthlyBudget").value)||0);state.settingsUpdatedAt=new Date().toISOString();let p=v5GetPrefs?.()||{modules:["budget"]};p.startView=$("#v6StartView").value;p.theme=$("#v6ThemeSelect").value;v5SetPrefs?.(p);v5Theme?.(p.theme);save();$("#settingsDialog").close();v6Toast("Ayarlar kaydedildi")};

function backupObject(){return {app:"Butcem",format:"butcem-backup",backupVersion:3,financeState:extendedPayload(0),wealthState:extendedPayload(1),prices:v8Prices,financeV9:v83.financeV9,categoryCatalog:CategoryCatalog.records(),createdAt:new Date().toISOString(),data:normalize(state)}}
$("#fullBackupBtn").onclick=()=>{let obj=backupObject();state.lastBackupAt=obj.createdAt;localStorage.setItem(KEY,JSON.stringify(state));download(`butcem-tam-yedek-${today()}.json`,JSON.stringify(obj,null,2),"application/json;charset=utf-8");updateBackupStatus()};
$("#restoreBtn").onclick=()=>$("#restoreFile").click();
$("#restoreFile").onchange=async e=>{
 const f=e.target.files[0], owner=currentUser?.id;if(!f)return;
 try{
   const parsed=JSON.parse(await f.text());
   if(parsed.format!=="butcem-backup"||!parsed.data||!Array.isArray(parsed.data.transactions))throw new Error();
   if(currentUser?.id!==owner||(bootOwner&&bootOwner!==owner))throw Error("Hesap değişti");
   const safety=backupObject();
   download(`butcem-geri-yukleme-oncesi-guvenlik-${today()}.json`,JSON.stringify(safety,null,2),"application/json;charset=utf-8");
   if(!confirm(`Yedekte ${parsed.data.transactions.length} işlem bulundu. Mevcut verilerin yerine bu yedek geri yüklensin mi? Önce mevcut verilerin güvenlik kopyası indirildi.`)){e.target.value="";return}

   const sameAccount=accountMatches()&&currentUser?.id===owner;
   if(!sameAccount)throw Error("Hesap değişti.");
   const validate=(data,lists,maps)=>!data||typeof data==="object"&&!Array.isArray(data)&&
    lists.every(key=>Array.isArray(data[key])&&data[key].every(row=>row&&typeof row==="object"))&&
    maps.every(key=>data[key]===undefined||data[key]&&typeof data[key]==="object"&&!Array.isArray(data[key]));
   if(!validate(parsed.financeState,["accounts","transfers","recurring","goals"],["categoryBudgets","monthlyBudgets","categoryBudgetMonths"])||
    !validate(parsed.wealthState,["assets","snapshots"],["rates","profile","market"]))throw Error("Yedek bölümleri geçersiz.");
   const categories=CategoryCatalog.records();
   const restored=normalize(parsed.data);
   restored.transactions=restored.transactions.filter(t=>!deletedIds().has(String(t.id)));
   state=restored;
   if(parsed.financeState){
    const currentTemplates=v87Records();
    const cancelled=new Map(v7.transfers.filter(item=>item.cancelledAt).map(item=>[item.id,item]));
    parsed.financeState.transfers=parsed.financeState.transfers.map(item=>cancelled.get(item.id)||item);
    applyExtendedPayload(0,{...parsed.financeState,templateRecords:v87MergeRecords(currentTemplates,parsed.financeState.templateRecords||[])},new Date().toISOString());
   }
   if(parsed.wealthState)applyExtendedPayload(1,parsed.wealthState,new Date().toISOString());
   if(parsed.prices&&typeof parsed.prices==="object"&&!Array.isArray(parsed.prices)){
    v8Prices=parsed.prices;localStorage.setItem(V8_PRICE_KEY,JSON.stringify(v8Prices));
   }
   v7.categoryCatalog=CategoryCatalog.merge(categories,Array.isArray(parsed.categoryCatalog)?parsed.categoryCatalog:[]);CategoryCatalog.applyAliases();v7Save(false);save();if(parsed.financeV9?.version===1&&(!v83.financeV9||v83.financeV9.version===1)){v83.financeV9=FinanceRecords.envelope(FinanceRecords.merge(FinanceRecords.read(v83.financeV9),FinanceRecords.read(parsed.financeV9)));v83Save();}v8Render();v5Refresh();updateBackupStatus();alert("Yedek başarıyla geri yüklendi.");
 }catch(err){alert("Bu dosya geçerli bir Bütçem tam yedeği değil.");}
 e.target.value="";
};

$("#csvImportBtn").onclick=()=>$("#csvImportFile").click();

function parseCSV(text){
  text=text.replace(/^\ufeff/,"");
  const rows=[]; let row=[], field="", quoted=false;
  for(let i=0;i<text.length;i++){
    const c=text[i], n=text[i+1];
    if(c==='"'){
      if(quoted && n==='"'){field+='"';i++;}
      else quoted=!quoted;
    }else if(c===',' && !quoted){row.push(field);field="";}
    else if((c==='\n'||c==='\r') && !quoted){
      if(c==='\r'&&n==='\n')i++;
      row.push(field); field="";
      if(row.some(x=>x!==""))rows.push(row);
      row=[];
    }else field+=c;
  }
  if(field!==""||row.length){row.push(field);rows.push(row)}
  return rows;
}
function normHeader(s){return String(s||"").trim().toLocaleLowerCase("tr-TR").replace(/\s+/g," ")}
function parseAmount(v){
  let s=String(v??"").trim().replace(/[₺\s]/g,"");
  if(s.includes(",") && s.includes(".")) s=s.replace(/\./g,"").replace(",",".");
  else if(s.includes(",")) s=s.replace(",",".");
  return Number(s);
}
$("#csvImportFile").onchange=async e=>{
  const f=e.target.files[0]; if(!f)return;
  try{
    const rows=parseCSV(await f.text());
    if(rows.length<2)throw new Error("CSV boş");
    const headers=rows[0].map(normHeader);
    const idx=(...names)=>{for(const n of names){let i=headers.indexOf(normHeader(n));if(i>=0)return i}return -1};
    const di=idx("Tarih","Date"), ti=idx("Tür","Tip","Type"), ci=idx("Kategori","Category"),
          ai=idx("Tutar","Amount"), pi=idx("Ödeme","Ödeme Yöntemi","Payment"),
          xi=idx("Açıklama","Description"), ni=idx("Not","Note"), cardi=idx("Kart","Kart Adı","Card Name");
    if(di<0||ai<0)throw new Error("Tarih/Tutar sütunu bulunamadı");
    const imported=[];
    for(const r of rows.slice(1)){
      const date=String(r[di]||"").trim(), amount=parseAmount(r[ai]);
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!(amount>0))continue;
      let rawType=ti>=0?normHeader(r[ti]):"expense";
      let type=(rawType.includes("gelir")||rawType==="income")?"income":"expense";
      imported.push({
        id:(crypto.randomUUID?crypto.randomUUID():Date.now()+""+Math.random()),
        type, amount,
        category:(ci>=0&&r[ci])?String(r[ci]).trim():(type==="income"?"Diğer Gelir":"Diğer"),
        payment:type==="income"?"Gelir":((pi>=0&&r[pi])?String(r[pi]).trim():"Nakit"),
        cardName:(cardi>=0&&r[cardi])?String(r[cardi]).trim():"",
        description:(xi>=0&&r[xi])?String(r[xi]).trim():"",
        note:(ni>=0&&r[ni])?String(r[ni]).trim():"",
        date
      });
    }
    if(!imported.length)throw new Error("Aktarılabilir işlem bulunamadı");
    const existingKeys=new Set(state.transactions.map(t=>[t.date,t.type,Number(t.amount),t.category,t.payment,t.description||""].join("|")));
    const fresh=imported.filter(t=>!existingKeys.has([t.date,t.type,Number(t.amount),t.category,t.payment,t.description||""].join("|")));
    if(!confirm(`CSV'de ${imported.length} geçerli işlem bulundu. ${fresh.length} tanesi mevcut kayıtlarda yok ve eklenecek. Devam edilsin mi?`)){e.target.value="";return}
    const safety=backupObject();
    download(`butcem-csv-aktarim-oncesi-${today()}.json`,JSON.stringify(safety,null,2),"application/json;charset=utf-8");
    state.transactions.push(...fresh);
    state.categories=[...new Set([...state.categories,...fresh.filter(t=>budgetType(t)==="expense").map(t=>t.category)])];
    save(); updateBackupStatus();
    alert(`${fresh.length} işlem başarıyla içe aktarıldı. Şimdi eski uygulamayla toplamları karşılaştır.`);
  }catch(err){alert("CSV içe aktarılamadı: "+err.message)}
  e.target.value="";
};

$("#csvBtn").onclick=()=>{let rows=[["Tarih","Tür","Kategori","Tutar","Ödeme","Açıklama"]];state.transactions.forEach(t=>rows.push([t.date,t.type,t.category,t.amount,t.payment,t.description||""]));let csv=rows.map(r=>r.map(v=>`"${safeCsvValue(v).replaceAll('"','""')}"`).join(",")).join("\n");download(`butcem-${today()}.csv`,"\ufeff"+csv,"text/csv;charset=utf-8")};
function updateBackupStatus(){let el=$("#backupStatus");if(!el)return;if(state.lastBackupAt){let d=new Date(state.lastBackupAt);el.textContent=`Son manuel tam yedek: ${d.toLocaleString("tr-TR")}. Yerel kayıtlar ayrıca cihazda tutuluyor.`}else el.textContent="Henüz tam yedek alınmadı. Kayıtların şu anda bu cihazda saklanıyor."}


// ---------- V4 Hesap & Bulut ----------
let sb=null, currentUser=null, cloudTimer=null, cloudBusy=false, cloudReady=false;

function cloudConfigured(){
  const c=window.BUTCEM_SUPABASE||{};
  return !!(c.url&&c.key&&!c.url.includes("BURAYA_")&&!c.key.includes("BURAYA_"));
}
function initCloudClient(){
  if(!cloudConfigured() || !window.supabase?.createClient) return false;
  try{
    sb=window.supabase.createClient(window.BUTCEM_SUPABASE.url,window.BUTCEM_SUPABASE.key,{
      auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}
    });
    cloudReady=true; return true;
  }catch(e){console.warn("Supabase başlatılamadı",e);return false}
}
function setCloudUI(main,detail){
  if($("#cloudStatus"))$("#cloudStatus").textContent=main;
  if($("#cloudDetail"))$("#cloudDetail").textContent=detail||"";
  if($("#summaryCloudStatus"))$("#summaryCloudStatus").textContent=main;
  if($("#accountSyncInfo"))$("#accountSyncInfo").textContent=detail||main;
}
function updateAuthDialog(){
  const blocked=!accountMatches();
  document.body.classList.remove("v870-session-pending");
  document.body.classList.toggle("v865-account-locked",blocked);
  if(blocked){document.querySelectorAll("dialog[open]").forEach(d=>{if(d.id!=="authDialog")d.close()});if(!$("#authDialog").open)$("#authDialog").showModal();}
  const logged=!!currentUser;
  $("#authLoggedOut").style.display=logged?"none":"block";
  $("#authLoggedIn").style.display=logged?"block":"none";
  if(logged)$("#accountEmail").textContent=currentUser.email||"Hesabım";
}
function openAuth(){updateAuthDialog();if(!$("#authDialog").open)$("#authDialog").showModal()}
$("#summaryCloud").onclick=openAuth;
$("#cloudPrivacyBtn").onclick=()=>{openAuth();$("#authPrivacyDetails").open=true;$("#authPrivacyDetails").querySelector("summary").focus();};
$("#cloudBtn").onclick=openAuth;$("#cloudCardBtn").onclick=openAuth;
$("#authCancel").onclick=()=>{if(!document.body.classList.contains("v865-account-locked"))$("#authDialog").close()};$("#authCancel2").onclick=$("#authCancel").onclick;$("#authDialog").addEventListener("cancel",e=>{if(document.body.classList.contains("v865-account-locked"))e.preventDefault()});

function txToCloud(t,userId){return {
 user_id:userId,id:String(t.id),type:t.type,amount:Number(t.amount||0),category:t.category||null,
 payment:t.payment||null,card_name:t.cardName||null,description:t.description||null,note:t.note||null,
 txn_date:t.date,updated_at:t.updatedAt||new Date().toISOString()
}}
function txFromCloud(t){return {
 id:String(t.id),type:t.type,amount:Number(t.amount||0),category:t.category||"",
 payment:t.payment||"",cardName:t.card_name||"",description:t.description||"",note:t.note||"",
 date:t.txn_date,updatedAt:t.updated_at||null
}}
function txKey(t){
 return String(t.id||[t.date,t.type,Number(t.amount),t.category,t.payment,t.description||""].join("|"));
}
function mergeTransactions(local,remote){
 const m=new Map();
 for(const t of remote)m.set(txKey(t),t);
 for(const t of local){
   const k=txKey(t), old=m.get(k);
   if(!old || syncTime(t.updatedAt)>syncTime(old.updatedAt))m.set(k,t);
 }
 return [...m.values()];
}
function syncOwnerMatches(owner){
 return owner===bootOwner&&accountMatches();
}
function syncTime(value){return Date.parse(value)||0}

async function cloudPages(table, columns, order, owner){
 const rows=[];
 let cursor;
 for(;;){
  let query=sb.from(table).select(columns).eq("user_id",owner).order(order).limit(500);
  if(cursor!==undefined)query=query.gt(order,cursor);
  const {data,error}=await query;
  if(!syncOwnerMatches(owner))throw Error("Hesap değişti");
  if(error)throw error;
  rows.push(...data);
  if(data.length<500)return rows;
  cursor=data.at(-1)[order];
 }
}
async function processPendingDeletes(owner){
 const ids=[...deletedIds()].sort();
 for(let i=0;i<ids.length;i+=100){
  const batch=ids.slice(i,i+100);
  if(!syncOwnerMatches(owner))throw Error("Hesap değişti");
  const {error}=await sb.rpc("butcem_delete_transactions",{expected_owner:owner,transaction_ids:batch});
  if(error)throw error;
  if(!syncOwnerMatches(owner))throw Error("Hesap değişti");
  unqueueDeletedIds(batch);
 }
}
async function pullCloud(){
 const owner=currentUser.id;
 const [removed,txs,{data:settings,error}]=await Promise.all([
  cloudPages("butcem_transaction_tombstones","transaction_id","transaction_id",owner),
  cloudPages("butcem_transactions","*","id",owner),
  sb.from("butcem_settings").select("*").eq("user_id",owner).maybeSingle()
 ]);
 if(!syncOwnerMatches(owner))throw Error("Hesap değişti");
 if(error)throw error;
 const tomb=deletedIds();
 for(const row of removed)tomb.add(row.transaction_id);
 const alive=t=>!tomb.has(String(t.id));
 const remote=txs.map(txFromCloud).filter(alive);
 state.transactions=mergeTransactions(state.transactions.filter(alive),remote);
 if(settings){
   const remoteStamp=settings.settings_updated_at||settings.updated_at||"";
   const localStamp=state.settingsUpdatedAt||"";
   if(!localStamp || syncTime(remoteStamp)>=syncTime(localStamp)){
     state.monthlyBudget=Number(settings.monthly_budget)||0;
     if(Array.isArray(settings.categories)&&settings.categories.length)state.categories=settings.categories;
     state.settingsUpdatedAt=remoteStamp;
   }
 }
 save(false,false);
 return {remote,settings};
}
async function pushCloud({remote,settings}){
 if(!sb||!currentUser)return;
 const owner=currentUser.id;const guard=()=>{if(!syncOwnerMatches(owner))throw Error('Hesap değişti; eşitleme durduruldu.')};
 if(state.transactions.length){
   const versions=new Map(remote.map(t=>[txKey(t),syncTime(t.updatedAt)]));
   const pending=deletedIds();
   const rows=state.transactions.filter(t=>!pending.has(String(t.id))&&
       (!versions.has(txKey(t))||syncTime(t.updatedAt)>versions.get(txKey(t))))
     .map(t=>txToCloud(t,owner));
   for(let i=0;i<rows.length;i+=500){
     guard();
     const {error}=await sb.from("butcem_transactions").upsert(rows.slice(i,i+500),{onConflict:"user_id,id"});
     guard();
     if(error)throw error;
   }
 }
 guard();
 if(settings&&syncTime(state.settingsUpdatedAt)<=syncTime(settings.settings_updated_at||settings.updated_at))return;
 const {error:sErr}=await sb.from("butcem_settings").upsert({
   user_id:owner,monthly_budget:Number(state.monthlyBudget)||0,categories:state.categories,
   settings_updated_at:state.settingsUpdatedAt||new Date().toISOString(),updated_at:new Date().toISOString()
 },{onConflict:"user_id"});
 guard();
 if(sErr)throw sErr;
}

// ---------- V8.3.1 Unified Cloud: Finans + Varlıklar + Performans ----------
const extendedTables=["butcem_finance_state","butcem_wealth_state","butcem_intelligence_state"];
const extendedBaseKey=scopedKey("butcem_sync_baseline_v1");
function extendedBaselines(){
 try{return JSON.parse(localStorage.getItem(extendedBaseKey)||"{}")}catch{return {}}
}
function extendedPayload(index){
 const source=[v7,v8,v83][index];
 const {cloudUpdatedAt,templateRecords,...payload}=source;
 return index===0?{...payload,templateRecords:v87Records()}:payload;
}
function applyExtendedPayload(index,payload,stamp){
 const {templateRecords,...data}=payload;
 if(index===0){
  localStorage.setItem(v87TemplateKey(),JSON.stringify(templateRecords||[]));
  v7={...v7Defaults(),...data,cloudUpdatedAt:stamp};
  localStorage.setItem(V7_KEY,JSON.stringify(v7));
 }else if(index===1){
  const defaults=v8Defaults();
  v8={...defaults,...data,rates:{...defaults.rates,...data.rates},profile:{...defaults.profile,...data.profile},
   market:{...defaults.market,...data.market},cloudUpdatedAt:stamp};
  localStorage.setItem(V8_KEY,JSON.stringify(v8));
 }else{
  v83={period:"1m",customStart:"",customEnd:"",...data,cloudUpdatedAt:stamp};
  localStorage.setItem(V83_KEY,JSON.stringify(v83));
 }
}
async function pullExtendedCloud(){
 const owner=currentUser.id;
 const responses=await Promise.all(extendedTables.map(table=>
  sb.from(table).select("payload,updated_at").eq("user_id",owner).maybeSingle()));
 if(!syncOwnerMatches(owner))throw Error("Hesap değişti");
 for(const response of responses)if(response.error)throw response.error;
 const baselines=extendedBaselines();
 for(const [index,{data:row}] of responses.entries()){
  if(!row)continue;
  const table=extendedTables[index],local=extendedPayload(index);
  const listed=[v7,v8,v83][index].cloudUpdatedAt;
  const {cloudUpdatedAt:unused,...remote}=row.payload||{};
  const base=baselines[table];
  const merged=base||listed
   ? mergeCloudPayload(base,local,remote,syncTime(listed)>syncTime(row.updated_at))
   : {...local,...remote};
  if(index===2){
   const finances=FinanceRecords.merge(FinanceRecords.read(local.financeV9),FinanceRecords.read(remote.financeV9));
   if(finances.length)merged.financeV9=FinanceRecords.envelope(finances);
   if(remote.financeV9&&remote.financeV9.version!==1)merged.financeV9=remote.financeV9;
  }
  if(index===0){
   merged.templateRecords=v87MergeRecords(remote.templateRecords,local.templateRecords);
   const categoryCatalog=CategoryCatalog.merge(local.categoryCatalog||[],remote.categoryCatalog||[]);
   if(categoryCatalog.length)merged.categoryCatalog=categoryCatalog;
  }
  applyExtendedPayload(index,merged,sameSyncValue(merged,remote)?row.updated_at:listed);
  baselines[table]=remote;
 }
 localStorage.setItem(extendedBaseKey,JSON.stringify(baselines));
 if(CategoryCatalog.records().length){CategoryCatalog.applyAliases();CategoryCatalog.fillLists();save(false,false);}
 return responses.map(response=>response.data);
}
async function pushExtendedCloud(snapshot){
 const owner=currentUser.id;
 const guard=()=>{if(!syncOwnerMatches(owner))throw Error("Hesap değişti")};
 const baselines=extendedBaselines();
 for(const [index,table] of extendedTables.entries()){
  guard();
  const payload=extendedPayload(index),row=snapshot[index];
  if(row&&sameSyncValue(payload,baselines[table]))continue;
  const updated_at=new Date(Math.max(Date.now(),syncTime(row?.updated_at)+1)).toISOString();
  const query=sb.from(table);
  let operation;
  if(!row){
   operation=query.insert({user_id:owner,payload,updated_at});
  }else{
   operation=query.update({payload,updated_at}).eq("user_id",owner);
   operation=row.updated_at?operation.eq("updated_at",row.updated_at):operation.is("updated_at",null);
  }
  const {data,error}=await operation.select("updated_at");
  guard();
  if(error&&error.code!=="23505")throw error;
  if(error||!data?.length){
   cloudRerun=true;
   return false;
  }
  baselines[table]=payload;
  localStorage.setItem(extendedBaseKey,JSON.stringify(baselines));
 }
 return true;
}
function renderExtendedAfterSync(){
 try{v7Render();updateAccountSuggestions()}catch{}
 try{v8Render();v83Populate();if($("#v8AnalysisPanel").classList.contains("active"))FinanceInsights.analysis()}catch{}
}

let cloudRerun=false;
async function syncCloud(manual=false){
 if(!sb||!currentUser)return;
 if(cloudBusy){cloudRerun=true;return;}
 if(!accountMatches())return;
 cloudBusy=true;
 const syncOwner=currentUser.id;const assertOwner=()=>{if(!syncOwnerMatches(syncOwner))throw Error('Hesap değişti')};
 if(manual) setCloudUI("Senkronize ediliyor…","Cihaz ve hesabındaki veriler karşılaştırılıyor.");
 try{
   // Bekleyen silmeleri önce buluta uygula; böylece silinen kayıt başka cihazdan geri dirilmez.
   await processPendingDeletes(syncOwner);assertOwner();
   const snapshot=await pullCloud();assertOwner();
   const extendedSnapshot=await pullExtendedCloud();assertOwner();
   await pushCloud(snapshot);assertOwner();
   if(!await pushExtendedCloud(extendedSnapshot))return;
   assertOwner();
   await pullCloud();assertOwner();
   await pullExtendedCloud();assertOwner();
   state.lastCloudSyncAt=new Date().toISOString();
   localStorage.setItem(KEY,JSON.stringify(state));
   const when=new Date(state.lastCloudSyncAt).toLocaleString("tr-TR");
   setCloudUI("Senkronize edildi",`Son senkronizasyon: ${when}`);
   render();
   renderExtendedAfterSync();
   if(manual)alert("Tüm Bütçem verileri bulutla senkronize edildi.");
 }catch(e){
   if(!syncOwnerMatches(syncOwner))return;
   if(["PGRST205","PGRST202","42P01"].includes(e.code)){
    setCloudUI("Bulut şeması güncellemesi bekleniyor","Yerel kayıtlar bu cihazda duruyor.");
    if(manual)alert("Güvenli eşitleme için bulut şeması güncellemesi gerekli.");
    return;
   }
   console.error(e);
   setCloudUI("Cihazda kaydedildi","Buluta bağlanılamadı. Bütçe, finans ve portföy verilerin cihazda duruyor; bağlantı gelince tekrar deneyebilirsin.");
   if(manual)alert("Bulut senkronizasyonu yapılamadı: "+(e.message||"Bağlantı hatası"));
 }finally{cloudBusy=false;if(cloudRerun){cloudRerun=false;queueCloudSync();}}
}
function queueCloudSync(){
 if(!currentUser||!sb)return;
 clearTimeout(cloudTimer);cloudTimer=setTimeout(()=>syncCloud(false),2500);
}
async function applySession(user,explicitLogout=false){
 if(switchingAccount)return false;
 currentUser=user||null;
 const next=currentUser?.id||"";
 if(!next&&bootOwner&&!explicitLogout&&sessionStorage.getItem(activeAccountKey)===null){
  updateAuthDialog();
  return false;
 }
 if(next!==bootOwner){
  switchingAccount=true;
  document.body.classList.add("v870-session-pending");
  const hasGuestRecords=state.transactions.length>0||state.monthlyBudget>0||
   !!localStorage.getItem("butcem_templates_local")||
   scopedKeys.some(key=>key!=="butcem_v1"&&key!=="butcem_v5_preferences"&&localStorage.getItem(key)!==null);
  try{
   if(next&&!bootOwner&&!legacyOwner&&hasGuestRecords&&navigator.locks){
    await navigator.locks.request(ownerMarker,()=>{
     if(localStorage.getItem(ownerMarker))return;
     if(confirm("Bu cihazdaki misafir kayıtları sana aitse hesabına kopyalayabilirsin. Kopyalansın mı?")){
      localStorage.setItem(ownerMarker,next);
      migrateLegacy(next);
     }
    });
   }
   sessionStorage.setItem(activeAccountKey,next);
   location.reload();
  }catch{
   switchingAccount=false;
   updateAuthDialog();
   setCloudUI("Hesap değiştirilemedi","Tarayıcı depolaması kullanılamıyor. Yerel kayıtlar korunuyor.");
  }
  return false;
 }
 updateAuthDialog();
 setCloudUI(next?"Hesap bağlı":"Bu cihazda kayıtlı",currentUser?.email||"Bulut hesabı bağlı değil.");
 return true;
}
async function refreshSession(){
 const {data,error}=await sb.auth.getSession();
 if(error){updateAuthDialog();return}
 if(await applySession(data.session?.user)&&currentUser)await syncCloud(false);
}
$("#signInBtn").onclick=async()=>{
 if(!sb){alert("Bulut bağlantısı henüz yapılandırılmadı.");return}
 const email=$("#authEmail").value.trim(),password=$("#authPassword").value;
 const {data,error}=await sb.auth.signInWithPassword({email,password});
 if(error){alert(error.message);return}
 if(await applySession(data.user))await syncCloud(true);
};
$("#signUpBtn").onclick=async()=>{
 if(!sb){alert("Bulut bağlantısı henüz yapılandırılmadı.");return}
 const email=$("#authEmail").value.trim(),password=$("#authPassword").value;
 const {data,error}=await sb.auth.signUp({email,password});
 if(error){alert(error.message);return}
 if(data.session){if(await applySession(data.user))await syncCloud(true);alert("Hesabın oluşturuldu ve bu cihazdaki veriler hesabına aktarılıyor.");}
 else alert("Hesap oluşturuldu. Supabase e-posta doğrulaması açıksa gelen kutundaki bağlantıya basıp sonra giriş yap.");
};
$("#signOutBtn").onclick=async()=>{if(sb){const {error}=await sb.auth.signOut();if(error){alert("Çıkış yapılamadı: "+error.message);return}}await applySession(null,true);};
$("#syncNowBtn").onclick=()=>syncCloud(true);

 // Password recovery uses an isolated, memory-only auth client; no budget sync.
 const recoveryDialog=$("#recoveryDialog"), recoveryEmail=$("#recoveryEmail"), recoveryCode=$("#recoveryCode"), recoveryPassword=$("#recoveryPassword"), recoveryConfirm=$("#recoveryConfirm"), recoveryStatus=$("#recoveryStatus"), recoverySend=$("#recoverySend"), recoverySave=$("#recoverySave");
 let recoveryClient=null,recoveryAddress="",verified=false,busy=false,nextSend=0;
 function recoveryUI(){recoverySend.disabled=busy||Date.now()<nextSend;recoverySave.disabled=busy||!recoveryAddress;$("#recoveryCancel").disabled=busy;recoveryEmail.disabled=busy||verified;recoveryCode.disabled=busy||verified;}
 function recoveryMessage(s){recoveryStatus.textContent=s}
 function recoveryError(e){if(e?.status===429)return "Çok fazla istek. Biraz bekleyip tekrar dene.";if(e?.code==="otp_expired")return "Kod geçersiz veya süresi dolmuş. Yeni kod iste.";if(e?.code==="weak_password")return "Şifre güvenlik koşullarını karşılamıyor.";return "İşlem tamamlanamadı. Bağlantını, kodunu ve şifre koşullarını kontrol et."}
 $("#forgotPasswordBtn").onclick=()=>{if(!sb||currentUser){alert("Şifre sıfırlamak için önce çıkış yap.");return}recoveryEmail.value=$("#authEmail").value.trim();recoveryCode.value="";recoveryPassword.value="";recoveryConfirm.value="";recoveryAddress="";verified=false;recoveryClient=window.supabase.createClient(window.BUTCEM_SUPABASE.url,window.BUTCEM_SUPABASE.key,{auth:{storageKey:"butcem-recovery",persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});recoveryMessage("E-posta adresini gir ve kod iste.");recoveryUI();recoveryDialog.showModal()};
 recoverySend.onclick=async()=>{if(busy||Date.now()<nextSend||!recoveryClient||currentUser)return;if(!recoveryEmail.reportValidity()||!recoveryEmail.value.trim())return;busy=true;recoveryUI();try{if(verified){await recoveryClient.auth.signOut({scope:"local"});verified=false}recoveryAddress="";const email=recoveryEmail.value.trim();const {error}=await recoveryClient.auth.resetPasswordForEmail(email);if(error)throw error;recoveryAddress=email;recoveryCode.value="";nextSend=Date.now()+60000;setTimeout(recoveryUI,60500);recoveryMessage("Bu adres kayıtlıysa doğrulama e-postası gönderildi. Gelen kutunu ve spam klasörünü kontrol et.")}catch(e){recoveryMessage(recoveryError(e))}finally{busy=false;recoveryUI()}};
 recoverySave.onclick=async()=>{if(busy||!recoveryClient||!recoveryAddress||currentUser)return;const pass=recoveryPassword.value;if(recoveryEmail.value.trim()!==recoveryAddress){recoveryMessage("E-posta değişti; yeniden kod iste.");return}if(pass.length<8||pass!==recoveryConfirm.value){recoveryMessage("Şifre en az 8 karakter olmalı ve iki giriş eşleşmeli.");return}if(!verified&&!/^(?:\d{6}|\d{8})$/.test(recoveryCode.value.trim())){recoveryMessage("E-postana gelen 6 veya 8 haneli doğrulama kodunu gir.");return}busy=true;recoveryUI();try{if(!verified){const {data,error}=await recoveryClient.auth.verifyOtp({email:recoveryAddress,token:recoveryCode.value.trim(),type:"recovery"});if(error)throw error;if(!data.session)throw Error("No recovery session");verified=true}const {error}=await recoveryClient.auth.updateUser({password:pass});if(error)throw error;const revoke=await recoveryClient.auth.signOut({scope:"global"});recoveryPassword.value="";recoveryConfirm.value="";recoveryCode.value="";$("#authEmail").value=recoveryAddress;$("#authPassword").value="";recoveryDialog.close();alert(revoke.error?"Şifre güncellendi. Diğer oturumların kapatılması doğrulanamadı.":"Şifre güncellendi. Yeni şifrenle giriş yapabilirsin.")}catch(e){recoveryMessage(recoveryError(e))}finally{busy=false;recoveryUI()}};
 $("#recoveryCancel").onclick=()=>{if(!busy)recoveryDialog.close()};
 recoveryDialog.addEventListener("cancel",e=>{if(busy)e.preventDefault()});
 recoveryDialog.addEventListener("close",()=>{const client=recoveryClient;recoveryClient=null;verified=false;recoveryAddress="";recoveryCode.value="";recoveryPassword.value="";recoveryConfirm.value="";if(client)client.auth.signOut({scope:"local"}).catch(()=>{})});


if(initCloudClient()){
 sb.auth.onAuthStateChange((event,session)=>{
  setTimeout(async()=>{if(await applySession(session?.user,event==="SIGNED_OUT")&&currentUser)queueCloudSync();},0);
 });
 refreshSession();
}else{
 updateAuthDialog();
 setCloudUI("Bu cihazda kayıtlı","V4 hazır; Supabase bağlantısı yapıldığında hesap ve bulut aktif olacak.");
}

function render(){
 $("#monthLabel").textContent=mname(selectedMonth);$("#next").disabled=selectedMonth>=currentMonth();
 let tx=state.transactions.filter(t=>t.date&&t.date.startsWith(selectedMonth)),ex=tx.filter(t=>budgetType(t)==="expense"),inc=tx.filter(t=>budgetType(t)==="income");
 let et=ex.reduce((s,t)=>s+Number(t.amount||0),0),it=inc.reduce((s,t)=>s+Number(t.amount||0),0),net=it-et;
 $("#expenseTotal").textContent=money(et);$("#incomeTotal").textContent=money(it);$("#netTotal").textContent=money(net);$("#netTotal").className="value "+(net>=0?"good":"bad");
 const budgetStat=FinanceFinalUI.renderBudget(selectedMonth,et);let rem=budgetStat.remaining;$("#remaining").textContent=rem===null?"—":money(rem);$("#remaining").className="value "+(rem===null?"":rem>=0?"good":"bad");


 let prev=shift(selectedMonth,-1),pex=state.transactions.filter(t=>budgetType(t)==="expense"&&t.date&&t.date.startsWith(prev)),pt=pex.reduce((s,t)=>s+Number(t.amount||0),0),diff=et-pt;
 $("#compare").textContent=pex.length?(diff===0?`Önceki ayla aynı: ${money(et)}`:`Önceki aya göre ${money(Math.abs(diff))} ${diff>0?"daha fazla":"daha az"} harcadın.`):"Önceki ay için yeterli veri yok.";
 let ins=$("#insights");ins.innerHTML="";
 let cmpDay=selectedMonth===currentMonth()?new Date().getDate():31,curSame=ex.filter(t=>day(t.date)<=cmpDay).reduce((s,t)=>s+t.amount,0),preSame=pex.filter(t=>day(t.date)<=cmpDay).reduce((s,t)=>s+t.amount,0);
 if(pex.length){let d=curSame-preSame,box=document.createElement("div");box.className="item";box.textContent=`Ayın ${cmpDay}. gününe kadar geçen aya göre ${money(Math.abs(d))} ${d>=0?"daha fazla":"daha az"} harcama.`;ins.appendChild(box);
   if(pt>0){let sum=0,reached=null;[...ex].sort((a,b)=>a.date.localeCompare(b.date)).forEach(t=>{if(reached===null){sum+=t.amount;if(sum>=pt)reached=day(t.date)}});if(reached!==null){let b=document.createElement("div");b.className="item";b.textContent=`Geçen ayın toplamı olan ${money(pt)} seviyesine bu ay ${reached}. günde ulaştın.`;ins.appendChild(b)}}
 }
 if(!ins.children.length){let b=document.createElement("div");b.className="item";b.textContent="Yeni aylar biriktikçe burada otomatik karşılaştırmalar oluşacak.";ins.appendChild(b)}

 let sums={};ex.forEach(t=>sums[t.category]=(sums[t.category]||0)+t.amount);let arr=Object.entries(sums).sort((a,b)=>b[1]-a[1]),cat=$("#categories");cat.innerHTML="";if(!arr.length)cat.innerHTML='<div class="small">Bu ay harcama yok.</div>';let max=arr[0]?.[1]||1;arr.forEach(([k,v])=>{let r=document.createElement("div");r.className="barrow";r.innerHTML=`<div>${k}</div><div class="bar"><span style="width:${v/max*100}%"></span></div><div class="small">${money(v)}</div>`;cat.appendChild(r)});
 let list=$("#transactions"),search=($("#txnSearch")?.value||"").trim().toLocaleLowerCase("tr-TR"),scope=$("#txnScope")?.value||"month",ft=$("#txnFilterType")?.value||"all",fc=$("#txnFilterCategory")?.value||"all",fp=$("#txnFilterPayment")?.value||"all",sort=$("#txnSort")?.value||"date_desc";
 let baseTx=scope==="all"?[...state.transactions]:[...tx];
 let catSelect=$("#txnFilterCategory"),paySelect=$("#txnFilterPayment");
 if(catSelect){const before=catSelect.value;const allCats=[...new Set(baseTx.map(t=>t.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"tr"));catSelect.innerHTML='<option value="all">Tüm kategoriler</option>'+allCats.map(c=>`<option value="${v51Esc(c)}">${v51Esc(c)}</option>`).join("");catSelect.value=allCats.includes(before)?before:"all";fc=catSelect.value}
 if(paySelect){const before=paySelect.value;const pays=[...new Set(baseTx.map(t=>t.cardName||t.payment).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"tr"));paySelect.innerHTML='<option value="all">Tüm hesaplar</option>'+pays.map(c=>`<option value="${v51Esc(c)}">${v51Esc(c)}</option>`).join("");paySelect.value=pays.includes(before)?before:"all";fp=paySelect.value}
 let filtered=baseTx.filter(t=>(ft==="all"||budgetType(t)===ft)&&(fc==="all"||t.category===fc)&&(fp==="all"||(t.cardName||t.payment)===fp)&&(!search||[t.description,t.category,t.payment,t.cardName,t.note,String(t.amount)].join(" ").toLocaleLowerCase("tr-TR").includes(search)));
 const sorters={date_desc:(a,b)=>String(b.date).localeCompare(String(a.date)),date_asc:(a,b)=>String(a.date).localeCompare(String(b.date)),amount_desc:(a,b)=>Number(b.amount)-Number(a.amount),amount_asc:(a,b)=>Number(a.amount)-Number(b.amount)};
 filtered.sort(sorters[sort]||sorters.date_desc);
 list.innerHTML="";if($("#txnCount"))$("#txnCount").textContent=`${filtered.length} işlem`;
 const fIncome=filtered.filter(t=>budgetType(t)==="income").reduce((s,t)=>s+Number(t.amount||0),0),fExpense=filtered.filter(t=>budgetType(t)==="expense").reduce((s,t)=>s+Number(t.amount||0),0);
 if($("#txnFilterSummary"))$("#txnFilterSummary").textContent=`Gelir ${money(fIncome)} · Harcama ${money(fExpense)} · Net ${money(fIncome-fExpense)} · ${filtered.filter(t=>budgetType(t)==="transfer").length} transfer`;
 if(!filtered.length)list.innerHTML='<div class="small">Bu filtrelerde işlem bulunamadı.</div>';
 const pageSize=100, pageCount=Math.max(1,Math.ceil(filtered.length/pageSize));
 const filterKey=JSON.stringify([selectedMonth,search,scope,ft,fc,fp,sort]);
 if(filterKey!==transactionFilterKey){transactionPage=0;transactionFilterKey=filterKey;}
 transactionPage=Math.min(transactionPage,pageCount-1);
 filtered.slice(transactionPage*pageSize,(transactionPage+1)*pageSize).forEach(t=>{let r=document.createElement("div");r.className="item v52-item v6-tappable";r.onclick=e=>{if(!e.target.closest("button"))openTxn(t.type,t)};let l=document.createElement("div");l.className="v52-item-main";let title=document.createElement("div"),meta=document.createElement("div");title.className="v52-item-title";title.textContent=t.description||t.category;meta.className="meta";meta.textContent=`${t.category} • ${t.date} • ${t.payment}`;l.append(title,meta);if(t.cardName){let pill=document.createElement("span");pill.className="v6-account-pill";pill.textContent=t.cardName;l.appendChild(pill)}let side=document.createElement("div");side.className="v52-item-side";let a=document.createElement("div");a.className="amount "+(budgetType(t)==="transfer"?"":t.type==="income"?"good":"bad");a.textContent=(t.type==="income"?"+":"-")+money(t.amount);let acts=document.createElement("div");acts.className="v52-actions";let edit=document.createElement("button");edit.className="ghost";edit.type="button";edit.textContent="Düzenle";edit.onclick=()=>openTxn(t.type,t);let del=document.createElement("button");del.className="ghost v52-delete";del.type="button";del.textContent="Sil";del.onclick=()=>deleteTransaction(t.id);acts.append(edit,del);side.append(a,acts);r.append(l,side);list.appendChild(r)});
 if(pageCount>1){
  const nav=document.createElement("nav");
  nav.className="row";
  nav.setAttribute("aria-label","İşlem listesi sayfaları");
  const current=document.createElement("span");
  current.textContent="Sayfa "+(transactionPage+1)+" / "+pageCount;
  current.setAttribute("aria-live","polite");
  for(const [caption,step] of [["Önceki sayfa",-1],["Sonraki sayfa",1]]){
   const button=document.createElement("button");
   button.type="button";button.className="ghost";button.textContent=caption;
   button.disabled=transactionPage+step<0||transactionPage+step>=pageCount;
   button.onclick=()=>{
    transactionPage+=step;
    render();
    const buttons=list.querySelectorAll("nav button");
    const preferred=buttons[step>0?1:0];
    (preferred.disabled?buttons[step>0?0:1]:preferred).focus();
   };
   nav.append(button);
  }
  nav.insertBefore(current,nav.lastChild);
  list.append(nav);
 }
}
if("serviceWorker"in navigator){
  navigator.serviceWorker.register("sw.js?v=9.0.8").then(reg=>{
    reg.update().catch(()=>{});
    if(reg.waiting) reg.waiting.postMessage("SKIP_WAITING");
    reg.addEventListener("updatefound",()=>{
      const nw=reg.installing;
      if(!nw)return;
      nw.addEventListener("statechange",()=>{
        if(nw.state==="installed"&&navigator.serviceWorker.controller){
          nw.postMessage("SKIP_WAITING");
        }
      });
    });
  }).catch(()=>{});
  let hadController=!!navigator.serviceWorker.controller,reloaded=false;
  navigator.serviceWorker.addEventListener("controllerchange",()=>{
    if(!hadController){hadController=true;return;}
    if(reloaded)return;
    reloaded=true;
    location.reload();
  });
}
render();
["txnSearch","txnScope","txnFilterType","txnFilterCategory","txnFilterPayment","txnSort"].forEach(id=>{const el=$("#"+id);if(el)el.addEventListener(id==="txnSearch"?"input":"change",()=>render())});
$("#v6ExportFiltered").onclick=()=>v6ExportCurrentFilter();






// ===== V8 Wealth & Backtest =====
const V8_KEY = scopedKey("butcem_v8_wealth");
const V8_PRICE_KEY = scopedKey("butcem_v8_prices");
function v8Defaults(){return {assets:[],rates:{usdtry:null,gramGold:null},measure:"TRY",snapshots:[],profile:{age:null,mode:"personal",adults:1,country:"TR"},market:{lastRefresh:null,usdtryPrev:null,xauusd:null,xauusdPrev:null,gramGoldPrev:null,fxUpdatedAt:null,serverCache:null},btRows:[{symbol:"QQQ",weight:60},{symbol:"BTC",weight:20},{symbol:"GLD",weight:20}],compare:[{name:"Hepsi QQQ",symbol:"QQQ"},{name:"Hepsi BTC",symbol:"BTC"},{name:"Hepsi Altın",symbol:"GLD"}],cloudUpdatedAt:null}}
function v8Load(){try{const x=JSON.parse(localStorage.getItem(V8_KEY)||"{}");return {...v8Defaults(),...x,assets:Array.isArray(x.assets)?x.assets:[],rates:{...v8Defaults().rates,...(x.rates||{})},profile:{...v8Defaults().profile,...(x.profile||{})},market:{...v8Defaults().market,...(x.market||{})},snapshots:Array.isArray(x.snapshots)?x.snapshots:[],btRows:Array.isArray(x.btRows)&&x.btRows.length?x.btRows:v8Defaults().btRows,compare:Array.isArray(x.compare)?x.compare:v8Defaults().compare}}catch(e){return v8Defaults()}}
function v8LoadPrices(){try{return JSON.parse(localStorage.getItem(V8_PRICE_KEY)||"{}")}catch(e){return {}}}
let v8=v8Load(),v8Prices=v8LoadPrices(),v8LastBacktest=null;
function v8Save(show=true,queueSync=true){if(queueSync)v8.cloudUpdatedAt=new Date().toISOString();localStorage.setItem(V8_KEY,JSON.stringify(v8));v8Render();if(queueSync)queueCloudSync();if(show)v6Toast("Kaydedildi")}
function v8TypeName(t){return ({stock:"Hisse",etf:"ETF",fund:"TEFAS Fonu",crypto:"Kripto",gold:"Altın",cash:"Nakit / Döviz",realestate:"Gayrimenkul",vehicle:"Araç",deposit:"Vadeli mevduat",other:"Diğer"})[t]||t}
function v8Fx(a){return a.currency==="USD"?Number(v8.rates.usdtry||0):a.currency==="EUR"?Number(a.eurRate||0):1}
function v8AssetValueTry(a){return (a.type==="deposit"&&a.deposit?InvestmentAssets.estimate(a.deposit,today(),a.currency).value:Number(a.qty||0)*Number(a.price||0))*v8Fx(a)}
function v8AssetCostTry(a){return Number(a.qty||0)*Number(a.cost||0)*v8Fx(a)}
function v83AssetTotalPL(a){
 const depositValue=a.type==="deposit"&&a.deposit?InvestmentAssets.estimate(a.deposit,today(),a.currency):null;
 const price=depositValue?depositValue.value+depositValue.paid:Number(a.price||0),cost=Number(a.cost||0),qty=Number(a.qty||0),fx=v8Fx(a);
 if(!(price>0&&cost>0&&qty>0))return {pct:null,plTry:null,costTry:null};
 const costTry=qty*cost*fx,valueTry=qty*price*fx,plTry=valueTry-costTry;
 return {pct:(price/cost-1)*100,plTry,costTry};
}

function v8TotalTry(){return v8.assets.reduce((s,a)=>s+v8AssetValueTry(a),0)}
function v8FormatTryValue(val,measure=v8.measure){
 if(measure==="USD"&&!(v8.rates.usdtry>0)||measure==="GOLD"&&!(v8.rates.gramGold>0))return "Veri yok";
 if(measure==="USD")return "$"+new Intl.NumberFormat("en-US",{maximumFractionDigits:0}).format(val/Math.max(.0001,Number(v8.rates.usdtry||1)));
 if(measure==="GOLD")return new Intl.NumberFormat("tr-TR",{maximumFractionDigits:1}).format(val/Math.max(.0001,Number(v8.rates.gramGold||1)))+" gr";
 return money(val);
}
function v8OpenTab(tab){const allowed=v86AllowedTabs();if(!allowed.includes(tab))tab=allowed[0];if(!tab)return;document.querySelectorAll("[data-v8tab]").forEach(b=>b.classList.toggle("active",b.dataset.v8tab===tab));document.querySelectorAll(".v8-panel").forEach(p=>p.classList.remove("active"));$("#v8"+tab.charAt(0).toUpperCase()+tab.slice(1)+"Panel")?.classList.add("active");if(tab==="backtest"||tab==="compare")$("#"+(tab==="compare"?"investmentCompareDepositSettings":"investmentBacktestSettings")).append($("#investmentDepositSettings"));if(tab==="simulation")FinanceUI.simulation();if(tab==="health")FinanceInsights.health();if(tab==="analysis")FinanceInsights.analysis();}
function v8OpenAsset(id=""){v81PickedMarket=null;if($("#v81AssetSearch"))$("#v81AssetSearch").value="";if($("#v81SearchResults"))$("#v81SearchResults").style.display="none";if($("#v81AssetQuoteStatus"))$("#v81AssetQuoteStatus").textContent="";const a=v8.assets.find(x=>x.id===id);$("#v8AssetId").value=a?.id||"";$("#v8AssetTitle").textContent=a?"Varlığı düzenle":"Varlık ekle";$("#v8AssetName").value=a?.name||"";$("#v8AssetType").value=a?.type||"stock";$("#v8AssetSymbol").value=a?.symbol||"";$("#v8AssetQty").value=a?.qty??1;$("#v8AssetPrice").value=a?.price??"";$("#v8AssetCurrency").value=a?.currency||"TRY";$("#v8AssetCost").value=a?.cost??"";$("#v8AssetPrev").value=a?.prev??"";$("#v8AssetNote").value=a?.note||"";$("#v8DeleteAsset").style.display=a?"inline-block":"none";InvestmentAssets.open(a);$("#v8AssetDialog").showModal()}
function v8Color(i){return `hsl(${(210+i*53)%360} 65% 55%)`}

const V81_QUOTE_TTL=10*60*1000, V81_SEARCH_TTL=24*60*60*1000, V81_HISTORY_TTL=24*60*60*1000;
const V81_CACHE_KEY = scopedKey("butcem_v81_market_cache");
function v81CacheLoad(){try{return JSON.parse(localStorage.getItem(V81_CACHE_KEY)||"{}")}catch(e){return {}}}
let v81Cache=v81CacheLoad(),v81SearchTimer=null,v81PickedMarket=null;
function v81CacheSave(){try{localStorage.setItem(V81_CACHE_KEY,JSON.stringify(v81Cache))}catch(e){}}
async function v81Market(action,params={},ttl=0){
 const q=new URLSearchParams({action,...params}),key=action+":"+[...q.entries()].sort().map(x=>x.join("=")).join("&"),hit=v81Cache[key];
 if(hit&&Date.now()-hit.at<ttl&&!hit.data?.cache?.stale)return hit.data;
 const cfg=window.BUTCEM_SUPABASE||window.SUPABASE_CONFIG||{};
 const client=(typeof sb!=="undefined"&&sb)||window.supabaseClient||window.sb||null;
 if(!client)throw new Error("Supabase bağlantısı hazır değil");
 const {data:{session}}=await client.auth.getSession();if(!session)throw new Error("Piyasa verisi için hesaba giriş yap");
 const base=String(cfg.url||window.SUPABASE_URL||"").replace(/\/$/,"");
 const anon=cfg.anonKey||cfg.publishableKey||cfg.key||window.SUPABASE_ANON_KEY||"";
 if(!base)throw new Error("Supabase URL bulunamadı");
 const res=await fetch(`${base}/functions/v1/market-data?${q.toString()}`,{headers:{Authorization:`Bearer ${session.access_token}`,apikey:anon}});
 let out;try{out=await res.json()}catch(e){throw new Error(`Piyasa sunucusu HTTP ${res.status}: geçersiz yanıt`)}if(!res.ok||!out.ok)throw new Error(out?.error||out?.message||`Piyasa verisi alınamadı (HTTP ${res.status})`);if(out.cache?.stale)throw new Error("Piyasa kaynağı eski veri döndürdü; mevcut fiyat korundu");
 v81Cache[key]={at:Date.now(),data:out};v81CacheSave();return out;
}
function v81QuoteToAsset(a,q){
 const d=q?.data||{},px=Number(d.close||d.price||0),prev=Number(d.previous_close||0);
 if(!Number.isFinite(px)||px<=0||q.cache?.stale)throw Error("Geçerli güncel fiyat alınamadı.");
 const expected=v83MarketParamsForAsset(a);
 if(d.symbol&&InvestmentData.normalize(d.symbol)!==InvestmentData.normalize(expected.symbol))throw Error("Sembol eşleşmedi.");
 if(expected.mic_code&&String(d.mic_code||"").toUpperCase()!==expected.mic_code)throw Error("Borsa eşleşmesi doğrulanamadı.");
 if(!["TRY","USD","EUR"].includes(d.currency)||a.currency&&a.currency!==d.currency)throw Error("Fiyat para birimi doğrulanamadı.");
 a.price=px;if(prev>0)a.prev=prev;
 a.marketUpdatedAt=q.fetchedAt||new Date().toISOString();a.marketPriceDate=InvestmentEngine.date(d.datetime);
 a.marketSource=q.provider||"Twelve Data";a.marketName=d.name||a.marketName;a.exchange=d.exchange||a.exchange;a.currency=d.currency;
 a.marketError="";return a;
}

function v82NumQuote(out){const d=out?.data||{};return {price:Number(d.close||d.price||d.rate||0),prev:Number(d.previous_close||0),data:d,cache:out?.cache||null,fetchedAt:out?.fetchedAt||null}}
function v82Pct(cur,prev){return prev?((cur-prev)/prev*100):0}
function v82ApplyGoldAssets(){const g=Number(v8.rates.gramGold||0),gp=Number(v8.market?.gramGoldPrev||0);if(!(g>0))return;for(const a of v8.assets){if(a.type!=="gold"||a.valuationMode==="manual")continue;const sym=String(a.symbol||"").toUpperCase();if(sym && !["XAU","GRAM","XAU/TRY","GAU"].includes(sym))continue;a.price=g;if(gp>0)a.prev=gp;a.currency="TRY";a.symbol=sym||"GRAM";a.marketUpdatedAt=v8.market.fxUpdatedAt||new Date().toISOString();a.exchange="Türetilmiş XAU/TRY"}}
async function v82RefreshCoreRates(force=false){
 let usd=null,xau=null,errors=[];
 try{usd=v82NumQuote(await v81Market("quote",{symbol:"USD/TRY"},force?0:V81_QUOTE_TTL))}catch(e){errors.push("USD/TRY");console.warn("USD/TRY güncellenemedi",e.message)}
 try{xau=v82NumQuote(await v81Market("quote",{symbol:"XAU/USD"},force?0:V81_QUOTE_TTL))}catch(e){errors.push("XAU/USD");console.warn("XAU/USD güncellenemedi",e.message)}
 if(usd?.price>0){v8.rates.usdtry=usd.price;if(usd.prev>0)v8.market.usdtryPrev=usd.prev}
 if(xau?.price>0){v8.market.xauusd=xau.price;if(xau.prev>0)v8.market.xauusdPrev=xau.prev}
 const u=Number(v8.rates.usdtry||0),xp=Number(v8.market.xauusd||0),up=Number(v8.market.usdtryPrev||u),xpp=Number(v8.market.xauusdPrev||xp);
 if(u>0&&xp>0){v8.rates.gramGold=xp*u/31.1034768;v8.market.gramGoldPrev=xpp*up/31.1034768}
 if(usd?.price>0&&xau?.price>0)v8.market.fxUpdatedAt=new Date().toISOString();v8.market.serverCache={usd:usd?.cache||null,xau:xau?.cache||null,errors};v82ApplyGoldAssets();v8Save(false,false);return {usd,xau,errors}
}
function v82PrevFx(a){return a.currency==="USD"?Number(v8.market?.usdtryPrev||v8.rates.usdtry||1):1}
function v82DayAttribution(){let market=0,fx=0;const curFx=Number(v8.rates.usdtry||1),prevFx=Number(v8.market?.usdtryPrev||curFx),x=Number(v8.market?.xauusd||0),xp=Number(v8.market?.xauusdPrev||x);for(const a of v8.assets){const q=Number(a.qty||0),p=Number(a.price||0),pp=Number(a.prev||p);if(a.type==="gold"&&a.currency==="TRY"&&x>0&&xp>0){market+=q/31.1034768*(x-xp)*prevFx;fx+=q/31.1034768*x*(curFx-prevFx);continue}if(a.currency==="USD"){market+=q*(p-pp)*prevFx;fx+=q*p*(curFx-prevFx)}else market+=q*(p-pp)}return {market,fx,total:market+fx}}
function v834UsdAmount(n){if(!Number.isFinite(n))return "—";const x=new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",minimumFractionDigits:2,maximumFractionDigits:2}).format(n);return n>0?"+"+x:x}
function v834AssetDayMove(a){
 const q=Number(a.qty||0),p=Number(a.price||0),pp=Number(a.prev||0);
 if(!(q>0&&p>0&&pp>0))return null;
 const curFx=a.currency==="USD"?Number(v8.rates.usdtry||0):1,prevFx=a.currency==="USD"?Number(v8.market?.usdtryPrev||curFx):1;
 if(!(curFx>0&&prevFx>0))return null;
 const current=q*p*curFx,previous=q*pp*prevFx,delta=current-previous,pct=previous?delta/previous*100:0;
 return {asset:a,current,previous,delta,pct};
}
function v834RenderDailyMovers(){
 const box=$("#v834DailyMovers");if(!box)return;
 const moves=v8.assets.map(v834AssetDayMove).filter(Boolean).filter(x=>Math.abs(x.delta)>=0.01);
 const winners=moves.filter(x=>x.delta>0).sort((a,b)=>b.delta-a.delta),losers=moves.filter(x=>x.delta<0).sort((a,b)=>a.delta-b.delta);
 const row=x=>{const a=x.asset,meta=a.symbol?String(a.symbol).toUpperCase():v8TypeName(a.type);return `<div class="v834-mover"><div class="v834-mover-name"><strong>${v51Esc(a.name||meta)}</strong><small>${v51Esc(meta)}${a.currency==="USD"?" · kur dahil":""}</small></div><div class="v834-mover-value"><strong class="${x.delta>=0?"good":"bad"}">${x.delta>=0?"+":""}${money(x.delta)}</strong><span class="${x.pct>=0?"good":"bad"}">${x.pct>=0?"+":""}${x.pct.toFixed(2)}%</span></div></div>`};
 const col=(title,items,kind)=>`<div class="v834-movercol"><div class="v834-mover-title"><strong>${title}</strong><span>${items.length} varlık</span></div>${items.length?items.map(row).join(""):`<div class="v834-mover-empty">Bugün ${kind} varlık yok.</div>`}</div>`;
 if(!moves.length){box.innerHTML='<div class="v834-movercol" style="grid-column:1/-1"><div class="v834-mover-empty">Günlük hareket için dünkü fiyat verisi gereken varlıklar henüz hazır değil. Fiyatları yenilediğinde burada otomatik görünür.</div></div>';return}
 box.innerHTML=col("Kazandıranlar",winners,"kazandıran")+col("Kaybettirenler",losers,"kaybettiren");
}
function v82RenderRates(){
 const u=Number(v8.rates.usdtry||0),up=Number(v8.market?.usdtryPrev||0),x=Number(v8.market?.xauusd||0),xp=Number(v8.market?.xauusdPrev||0),g=Number(v8.rates.gramGold||0),gp=Number(v8.market?.gramGoldPrev||0);
 const set=(id,val,pct,digits=2,prefix="")=>{const el=$(id);if(el)el.textContent=val>0?prefix+new Intl.NumberFormat("tr-TR",{minimumFractionDigits:digits,maximumFractionDigits:digits}).format(val):"—";const ch=$(id+"Change");if(ch){ch.textContent=(pct>=0?"+":"")+pct.toFixed(2)+"% günlük";ch.className=pct>=0?"good":"bad"}};
 set("#v82UsdTryLive",u,v82Pct(u,up),4,"₺");set("#v82XauUsdLive",x,v82Pct(x,xp),2,"$");set("#v82GramGoldLive",g,v82Pct(g,gp),2,"₺");
 const c=v8.market?.serverCache,el=$("#v82ServerCache");if(el){const hits=[c?.usd?.hit,c?.xau?.hit].filter(v=>v!==undefined);const hitText=hits.length?hits.every(Boolean)?"ortak sunucu cache'inden":"sunucu cache/API karışık":"cache durumu bekleniyor";el.innerHTML=`<b>${hitText}</b>${v8.market?.fxUpdatedAt?` · ${new Date(v8.market.fxUpdatedAt).toLocaleTimeString("tr-TR",{hour:"2-digit",minute:"2-digit"})}`:""}${c?.errors?.length?` · fallback: ${c.errors.join(", ")}`:""}`}}

function v83IsBistAsset(a){
 const ex=String(a.exchange||"").toUpperCase(),sym=String(a.symbol||"").toUpperCase();
 return a.currency==="TRY"&&["stock","etf"].includes(a.type)&&(ex.includes("BIST")||ex.includes("XIST")||/^[A-Z0-9]{2,8}$/.test(sym));
}
function v83MarketParamsForAsset(a){
 const input=String(a.symbol||"").trim().toUpperCase();const p={symbol:a.type==="crypto"&&["BTC","ETH"].includes(input)?input+"/USD":input};
 if(a.mic_code)p.mic_code=String(a.mic_code).toUpperCase();else if(v83IsBistAsset(a)){p.mic_code="XIST";}if(a.exchange)p.exchange=a.exchange;
 return p;
}
async function v81RefreshAsset(a,force=false){
 if(a.type==="gold"||a.valuationMode==="manual"||a.type==="deposit")return a;
 if(!a.symbol||!["stock","etf","crypto"].includes(a.type))return a;
 const q=await v81Market("quote",v83MarketParamsForAsset(a),force?0:V81_QUOTE_TTL);
 return v81QuoteToAsset(a,q)
}
async function v81RefreshAll(force=false){
 const btn=$("#v81RefreshAll");if(btn?.disabled)return;if(btn)btn.disabled=true;
 let ok=0,fail=0;
 try{
  try{const rates=await v82RefreshCoreRates(force);fail+=rates.errors.length;if(!(rates.usd?.price>0)&&!rates.errors.includes("USD/TRY"))fail++;if(!(rates.xau?.price>0)&&!rates.errors.includes("XAU/USD"))fail++;}catch(e){fail++;console.warn("Kur güncellemesi başarısız",e.message)}
  for(const a of v8.assets){
   if(a.valuationMode==="manual"||!a.symbol||!["stock","etf","crypto"].includes(a.type))continue;
   try{await v81RefreshAsset(a,force);ok++}catch(e){a.marketError=String(e.message||"Fiyat alınamadı");fail++;console.warn("Varlık fiyatı güncellenemedi",e.message)}
  }
  v82ApplyGoldAssets();if(!fail)v8.market.lastRefresh=new Date().toISOString();
  v8Save(false,false);if(!fail)v83AutoSnapshot();
  if(force)v6Toast(fail?`${ok} varlık güncellendi · ${fail} veri alınamadı`:"Kur, altın ve piyasa fiyatları güncellendi");
 }finally{if(btn)btn.disabled=false}
}
async function v81Search(q){q=q.trim();if(q.length<2)return [];if(/^(?:tl\s+)?mevduat|^vadeli/i.test(q))return [32,46,92,181,365,null].map(days=>({instrument_name:days?days+" günlük TL mevduat":"TL mevduat · özel vade",instrument_type:"Vadeli mevduat",currency:"TRY",depositDays:days}));const out=await v81Market("search",{symbol:q},V81_SEARCH_TTL);return out?.data?.data||out?.data||[]}
function v81RenderSearch(items){const box=$("#v81SearchResults");if(!box)return;if(!items.length){box.style.display="none";return}box.innerHTML=items.slice(0,8).map((x,i)=>`<div class="v81-result" data-v81pick="${i}"><strong>${v51Esc(x.instrument_name||x.name||x.symbol||"")}</strong><span>${v51Esc(x.symbol||"")} · ${v51Esc(x.exchange||"")} · ${v51Esc(x.instrument_type||x.type||"")}</span></div>`).join("");box.style.display="block";box.querySelectorAll("[data-v81pick]").forEach(el=>el.onclick=async()=>{
const x=items[+el.dataset.v81pick];
 if(Object.hasOwn(x,"depositDays")){
  v81PickedMarket=null;$("#v8AssetName").value=x.instrument_name;$("#v8AssetSymbol").value="";
  $("#v8AssetCurrency").value="TRY";$("#v8AssetType").value="deposit";
  $("#depositDays").value=x.depositDays??"";
  box.style.display="none";$("#v8AssetType").dispatchEvent(new Event("change"));return;
 }
 v81PickedMarket={exchange:x.exchange||"",mic_code:x.mic_code||"",currency:x.currency||""};$("#v8AssetName").value=x.instrument_name||x.name||x.symbol||"";$("#v8AssetSymbol").value=(x.symbol||"").toUpperCase();if(["TRY","USD","EUR"].includes(x.currency))$("#v8AssetCurrency").value=x.currency;const typ=String(x.instrument_type||x.type||"").toLowerCase();$("#v8AssetType").value=typ.includes("etf")?"etf":typ.includes("crypto")?"crypto":"stock";box.style.display="none";$("#v81AssetQuoteStatus").textContent="Fiyat alınıyor…";try{const q=await v81Market("quote",{symbol:$("#v8AssetSymbol").value,...(x.mic_code?{mic_code:x.mic_code}:{}),...(x.exchange?{exchange:x.exchange}:{})},0),d=q.data||{};const checked=v81QuoteToAsset({symbol:x.symbol,currency:x.currency,mic_code:x.mic_code,exchange:x.exchange,type:$("#v8AssetType").value},q);
 $("#v8AssetPrice").value=checked.price;$("#v8AssetPrev").value=Number(d.previous_close||0)||"";$("#v81AssetQuoteStatus").textContent=`${d.exchange||""} · ${d.currency||"USD"} · fiyat otomatik alındı`}catch(e){$("#v81AssetQuoteStatus").textContent="Otomatik fiyat alınamadı; manuel girebilirsin."}})}
async function v81EnsureHistory(symbol,start,end){
 symbol=String(symbol||"").toUpperCase();if(!symbol)throw new Error("Sembol boş");
 const existing=v8Prices[symbol]||[];if(existing.length&&(!start||existing[0][0]<=start)&&(!end||existing.at(-1)[0]>=end))return existing;
 let days=365; if(start){days=Math.ceil((new Date(end||today())-new Date(start))/86400000)+20}const outputsize=Math.max(30,Math.min(5000,days));
 const out=await v81Market("history",{symbol,interval:"1day",outputsize:String(outputsize)},V81_HISTORY_TTL),d=out.data||{},vals=d.values||[];
 const arr=vals.map(x=>[x.datetime,Number(x.close)]).filter(x=>x[0]&&x[1]>0).sort((a,b)=>a[0].localeCompare(b[0]));if(arr.length<2)throw new Error(`${symbol} geçmiş verisi alınamadı`);
 v8Prices[symbol]=arr;localStorage.setItem(V8_PRICE_KEY,JSON.stringify(v8Prices));v8PriceInfo();return arr;
}
async function v81PrepareHistories(symbols,start,end){$("#v81HistoryStatus").textContent="Geçmiş veriler hazırlanıyor…";for(const s of [...new Set(symbols.filter(Boolean).map(x=>x.toUpperCase()))])await v81EnsureHistory(s,start,end);$("#v81HistoryStatus").textContent="Geçmiş veriler hazır · cache kullanılıyor"}

function v8Render(){
 if(!$("#v8NetWorth"))return;
 if($("#v81LastRefresh"))$("#v81LastRefresh").textContent=v8.market?.lastRefresh?`Son yenileme ${new Date(v8.market.lastRefresh).toLocaleTimeString("tr-TR",{hour:"2-digit",minute:"2-digit"})}`:"";

 const total=v8TotalTry(),usd=total/Math.max(.0001,Number(v8.rates.usdtry||1)),cost=v8.assets.reduce((s,a)=>s+v8AssetCostTry(a),0),pl=total-cost;
 const prev=v8.assets.reduce((s,a)=>s+Number(a.qty||0)*Number(a.prev||a.price||0)*v82PrevFx(a),0),day=total-prev,dayPct=prev?day/prev*100:0;
 $("#v8NetWorth").textContent=v8.assets.some(a=>!v8Fx(a))?"Eksik kur · "+v8FormatTryValue(total):v8FormatTryValue(total);$("#v8NetMeta").textContent=`${v8.assets.length} varlık · Maliyet bazlı ${pl>=0?"+":""}${v8FormatTryValue(pl,"TRY")}`;
 $("#v8Metrics").innerHTML=`<div class="v8-metric"><span>Bugün</span><strong class="${day>=0?"good":"bad"}">${day>=0?"+":""}${money(day)}</strong></div><div class="v8-metric"><span>Günlük %</span><strong class="${dayPct>=0?"good":"bad"}">${dayPct>=0?"+":""}${dayPct.toFixed(2)}%</strong></div><div class="v8-metric"><span>Toplam P/L</span><strong class="${pl>=0?"good":"bad"}">${pl>=0?"+":""}${money(pl)}</strong></div>`;const attr=v82DayAttribution(),liveUsdTry=Number(v8.rates.usdtry||0),usdEquivalent=liveUsdTry>0?day/liveUsdTry:NaN;if($("#v82Attribution"))$("#v82Attribution").innerHTML=`<span>Piyasa etkisi <b class="${attr.market>=0?"good":"bad"}">${attr.market>=0?"+":""}${money(attr.market)}</b></span><span>Kur etkisi <b class="${attr.fx>=0?"good":"bad"}">${attr.fx>=0?"+":""}${money(attr.fx)}</b></span><span title="Günlük TL değişimin canlı USD/TRY ile karşılığı">USD karşılığı <b class="${day>=0?"good":"bad"}">${v834UsdAmount(usdEquivalent)}</b></span>`;v82RenderRates();v834RenderDailyMovers();
 document.querySelectorAll("[data-measure]").forEach(b=>b.classList.toggle("active",b.dataset.measure===v8.measure));$("#v8AssetCount").textContent=`${v8.assets.length} varlık`;
 const byCategory=new Map();
 for(const asset of v8.assets){
  const name=InvestmentAssets.displayName(asset),row=byCategory.get(name)||{value:0,asset};
  row.value+=v8AssetValueTry(asset);byCategory.set(name,row);
 }
 const alloc=[...byCategory].sort((a,b)=>b[1].value-a[1].value);
 $("#v8Allocation").innerHTML=alloc.map(([name,row],i)=>'<span style="width:'+(total?row.value/total*100:0)+'%;background:'+InvestmentAssets.displayColor(row.asset,v8Color(i))+'"></span>').join("");
 $("#v8AllocationLegend").innerHTML=alloc.length?alloc.map(([name,row],i)=>'<div class="v8-legendrow"><span><i class="v8-dot" style="background:'+InvestmentAssets.displayColor(row.asset,v8Color(i))+'"></i>'+v51Esc(name)+'</span><strong>%'+(total?(row.value/total*100).toFixed(1):0)+'</strong></div>').join(""):'<div class="v7-empty">Henüz varlık eklenmedi.</div>';
 $("#v8Snapshots").innerHTML=v8.snapshots.length?[...v8.snapshots].sort((a,b)=>b.date.localeCompare(a.date)).map(s=>`<div class="v8-snap"><span>${v51RecentDate(s.date)}${s.auto?" · otomatik":""}</span><strong>${v8FormatTryValue(s.total,"TRY")}<br><small>${s.usdtry>0?new Intl.NumberFormat("tr-TR",{style:"currency",currency:"USD"}).format(s.total/s.usdtry):"USD: veri yok"} · ${s.gramGold>0?(s.total/s.gramGold).toLocaleString("tr-TR",{maximumFractionDigits:2})+" gr":"Altın: veri yok"}</small></strong><div class="v8-snap-actions"><button class="ghost" type="button" data-v8snapedit="${v51Esc(s.date)}">Düzenle</button><button class="ghost" type="button" data-v8snapdel="${v51Esc(s.date)}">Sil</button></div></div>`).join(""):`<div class="v7-empty">Henüz anlık görüntü yok.</div>`;
 $("#v8Snapshots").querySelectorAll("[data-v8snapedit]").forEach(b=>b.onclick=()=>{const d=b.dataset.v8snapedit,s=v8.snapshots.find(x=>x.date===d);if(!s)return;const raw=prompt(`${d} servet değeri (TL)`,String(Number(s.total||0)));if(raw===null)return;const n=Number(String(raw).replace(/\s/g,"").replace(/\./g,"").replace(",", "."));if(!(n>0)){v6Toast("Geçerli bir tutar gir");return}s.total=n;s.auto=false;s.updatedAt=new Date().toISOString();v8Save();});
 $("#v8Snapshots").querySelectorAll("[data-v8snapdel]").forEach(b=>b.onclick=()=>{const d=b.dataset.v8snapdel;if(!confirm(`${d} tarihli servet görüntüsü silinsin mi?`))return;v8.snapshots=v8.snapshots.filter(x=>x.date!==d);v8Save();});

 const filter=$("#assetCategoryFilter"),previousFilter=filter.value;
 filter.replaceChildren(new Option("Tüm portföy kategorileri",""));
 for(const [name] of byCategory)filter.add(new Option(name,name));
 if([...filter.options].some(o=>o.value===previousFilter))filter.value=previousFilter;
 const visibleAssets=v8.assets.filter(a=>!filter.value||InvestmentAssets.displayName(a)===filter.value);
 $("#v8AssetsList").innerHTML=visibleAssets.length?[...visibleAssets].sort((a,b)=>v8AssetValueTry(b)-v8AssetValueTry(a)).map(a=>{const val=v8AssetValueTry(a),plx=v83AssetTotalPL(a),p=plx.pct;return `<div class="v8-asset"><div><div class="v8-assetname">${v51Esc(a.name)}</div><div class="v8-assetmeta">${v51Esc(InvestmentAssets.displayName(a))}${a.symbol?` · ${v51Esc(a.symbol.toUpperCase())}`:""}${a.exchange?` · ${v51Esc(a.exchange)}`:""} · ${v51Esc(InvestmentAssets.priceStatus(a))} · ${a.qty}${a.type==="gold"?" gr":""} × ${a.currency} ${a.price}${a.marketUpdatedAt?` · ${new Date(a.marketUpdatedAt).toLocaleTimeString("tr-TR",{hour:"2-digit",minute:"2-digit"})}`:""}</div></div><div class="v8-assetval"><span>Değer</span><strong>${v8Fx(a)?money(val):"Kur yok"}</strong></div><div class="v8-assetval v8-hide-mobile"><span>Toplam P/L</span><strong class="${p==null?"":(p>=0?"good":"bad")}">${p==null?"Maliyet yok":`${p>=0?"+":""}${p.toFixed(1)}% · ${plx.plTry>=0?"+":""}${money(plx.plTry)}`}</strong></div><div class="v8-assetval v8-hide-mobile"><span>Ağırlık</span><strong>%${total?(val/total*100).toFixed(1):0}</strong></div><div class="v8-asset-actions"><button class="ghost" data-v8edit="${v51Esc(a.id)}">Düzenle</button></div></div>`}).join(""):`<div class="v7-empty">Altın, hisse, ETF, kripto, nakit, ev, araç veya başka bir varlık ekleyebilirsin.</div>`;
 $("#v8AssetsList").querySelectorAll("[data-v8edit]").forEach(b=>b.onclick=()=>v8OpenAsset(b.dataset.v8edit));
 $("#v8UsdTry").value=v8.rates.usdtry;$("#v8GramGold").value=v8.rates.gramGold;


 const profile=v8.profile||v8Defaults().profile;
 $("#v81Age").value=profile.age||"";
 $("#v81WealthMode").value=profile.mode||"personal";
 $("#v81Adults").value=profile.adults||1;
 $("#v81AdultsWrap").style.display=profile.mode==="household"?"block":"none";
 const debts=(FinanceRecords.list("debt").reduce((sum,row)=>sum+row.value.principal,0)+
  FinanceRecords.list("card").reduce((sum,row)=>sum+(row.value.totalBalance||row.value.balance),0))/100;
 const netWorth=total-debts,adults=profile.mode==="household"?Math.max(1,Number(profile.adults)||1):1;
 const rate=Number(v8.rates.usdtry),normalized=rate>0?netWorth/rate/adults:null;
 const range=FinanceFinal.wealthBand(normalized);
 $("#v81AgeRank").textContent=profile.mode==="household"?
  "Hane net serveti "+money(netWorth)+" · Dünya karşılaştırması için "+adults+" yetişkine kişi başı bölündü.":
  "Kişisel kayıtlı net servet "+money(netWorth)+" · Yaş grubuna özel eşikler eksik.";
 $("#v8WealthRanks").replaceChildren(FinanceUI.metrics([
  ["Kayıtlı varlıklar",money(total)],["Kayıtlı plan borçları",money(debts)],["Kayıtlı net servet",money(netWorth)],
  ["Dünya · Tahmini yetişkin dilimi",range?range.label:"USD kuru veya yeterli veri yok"],
  ["Türkiye", "Doğrulanmış net servet dilim eşikleri eksik"]
 ]));
 $("#v8WealthLadder").textContent=range&&range.next?
  "Dünya örnekleminde bir sonraki bandın alt sınırına fark "+money((range.next-normalized)*rate*adults):"";

 FinanceFinalUI.wealthHistory(v8.snapshots);
 v8RenderBtRows();v8RenderCompareRows();v8PriceInfo();
}
function v8RenderBtRows(){
 $("#v8BtRows").innerHTML=v8.btRows.map((r,i)=>`<div class="v8-hyporow"><input data-btsym="${i}" value="${v51Esc(r.symbol||"")}" placeholder="Sembol"><input data-btweight="${i}" type="number" min="0" max="100" step="1" value="${Number(r.weight||0)}"><button class="ghost" data-btdel="${i}" type="button">Sil</button></div>`).join("");
 $("#v8BtRows").querySelectorAll("[data-btsym]").forEach(e=>e.onchange=()=>{v8.btRows[+e.dataset.btsym].symbol=e.value.trim().toUpperCase();v8Save(false)});
 $("#v8BtRows").querySelectorAll("[data-btweight]").forEach(e=>e.onchange=()=>{v8.btRows[+e.dataset.btweight].weight=Math.max(0,Number(e.value)||0);v8Save(false)});
 $("#v8BtRows").querySelectorAll("[data-btdel]").forEach(e=>e.onclick=()=>{v8.btRows.splice(+e.dataset.btdel,1);v8Save(false)});
}
function v8RenderCompareRows(){
 $("#v8CompareRows").innerHTML=v8.compare.map((r,i)=>`<div class="v8-benchmark"><input data-cname="${i}" value="${v51Esc(r.name||"")}" placeholder="Senaryo adı"><input data-csym="${i}" value="${v51Esc(r.symbol||"")}" placeholder="Sembol"><span class="v8-bench-cost"></span><button class="ghost" data-cdel="${i}" type="button">Sil</button></div>`).join("");
 $("#v8CompareRows").querySelectorAll("[data-cname]").forEach(e=>e.onchange=()=>{v8.compare[+e.dataset.cname].name=e.value;v8Save(false)});
 $("#v8CompareRows").querySelectorAll("[data-csym]").forEach(e=>e.onchange=()=>{v8.compare[+e.dataset.csym].symbol=e.value.trim().toUpperCase();v8Save(false)});
 $("#v8CompareRows").querySelectorAll("[data-cdel]").forEach(e=>e.onclick=()=>{v8.compare.splice(+e.dataset.cdel,1);v8Save(false)});
}
function v8ParseCsv(text){
 const lines=text.replace(/\r/g,"").split("\n").filter(Boolean),head=lines.shift().split(",").map(x=>x.trim().toLowerCase()),di=head.indexOf("date"),si=head.indexOf("symbol"),ci=head.indexOf("close");if(di<0||si<0||ci<0)throw new Error("columns");
 const out={};for(const line of lines){const p=line.split(","),d=p[di]?.trim(),s=p[si]?.trim().toUpperCase(),c=Number(p[ci]);if(!d||!s||!(c>0))continue;(out[s]??=[]).push([d,c])}Object.values(out).forEach(a=>a.sort((x,y)=>x[0].localeCompare(y[0])));return out;
}
function v8PriceInfo(){const syms=Object.keys(v8Prices),n=syms.reduce((s,k)=>s+v8Prices[k].length,0);if($("#v8PriceInfo"))$("#v8PriceInfo").textContent=syms.length?`${syms.length} sembol · ${n} fiyat noktası · ${syms.join(", ")}`:"Henüz fiyat geçmişi yok."}
function v8Series(symbol,start,end){return (v8Prices[String(symbol).toUpperCase()]||[]).filter(x=>(!start||x[0]>=start)&&(!end||x[0]<=end))}
function v8MonthlyKey(d){return d.slice(0,7)}
function v8Backtest(rows,start,end,capital,contrib,frequency,rebalance,options={}){
 return InvestmentEngine.run({rows,start,end,capital,contribution:contrib,frequency,rebalance,history:v8Prices,requireDaily:false,...options});
}
function v8DrawChart(result){
 InvestmentChart.render($("#v8BtChart"),result?[{name:"Backtest portföyü",result}]:[]);
}
function v8ShowBacktest(r){
 v8LastBacktest=r;$("#v8BtRange").textContent=r.start+" → "+r.end+(r.hypothetical?" · Varsayımsal mevduat":"");
 $("#v8BtStats").innerHTML=[["Son değer",money(r.final)],["Yatırılan",money(r.invested)],["Net kazanç",money(r.final-r.invested)],
 ["Anaparaya göre",investmentPercent(r.totalReturn)],["Zaman ağırlıklı",investmentPercent(r.twr)],
 ["Yıllıklandırılmış ZAG",investmentPercent(r.cagr)],["ZAG azami düşüşü",investmentPercent(r.mdd)],
 ["Komisyon",money(r.fees)],["Reel zaman ağırlıklı getiri",investmentPercent(r.metrics?.real.twr)]].map(([label,value])=>
 '<div class="v8-stat"><span>'+label+'</span><strong>'+value+'</strong></div>').join("");
 v8DrawChart(r);
 v8ShowInvestmentMetrics($("#investmentBacktestMetrics"),[{name:"Backtest portföyü",result:r}]);
 v8ShowDepositPeriods($("#investmentBacktestPeriods"),[{name:"Mevduat",result:r}]);
}
const investmentPercent=n=>Number.isFinite(n)?new Intl.NumberFormat("tr-TR",{style:"percent",maximumFractionDigits:2}).format(n):"—";

function v8ShowDepositPeriods(container,scenarios){
 container.replaceChildren();
 for(const {name,result:r} of scenarios){
  if(!r?.periods?.length)continue;
  const panel=document.createElement("details"),label=document.createElement("summary");
  label.textContent=name+" · "+r.periods.length+" vade";
  const note=document.createElement("p");
  note.textContent=(r.rateMode==="evds"?"TCMB EVDS · Son gözlem "+(r.market?.latest||"—")+
   " · Veri alınma "+new Date(r.market.fetchedAt).toLocaleString("tr-TR",{timeZone:"Europe/Istanbul"})+
   (r.market.cache?.hit?" · Önbellek":"")+
   (r.market.modeledCalendar?" · Bazı eski yayım günleri TCMB yayımlama kuralından hesaplandı.":"")+
   " · Sektör ortalaması. Banka garantili teklif değildir. ":"Manuel faiz senaryosu. ")+
   "Tamamlanan net faiz "+money(r.realizedInterest)+" · Vadesi açık tahmini net faiz "+money(r.estimatedInterest)+
   " · Tahmin hariç değer "+money(r.settledValue);
  const wrap=document.createElement("div");wrap.className="v8-tablewrap";
  const table=document.createElement("table");table.className="v8-table";
  const header=table.createTHead().insertRow(),body=table.createTBody();
  for(const name of ["Katkı","Başlangıç","Bitiş","Gözlem / yayım","Yıllık faiz","Brüt faiz","Stopaj","Net faiz","Yeni anapara","Durum"]){
   const cell=document.createElement("th");cell.scope="col";cell.textContent=name;header.append(cell);
  }

  const pageStatus=document.createElement("span"),previous=document.createElement("button"),next=document.createElement("button");
  pageStatus.setAttribute("role","status");
  previous.type=next.type="button";previous.textContent="Önceki vadeler";next.textContent="Sonraki vadeler";
  let page=0;
  function showPage(){
   body.replaceChildren();
   const from=page*100,to=Math.min(from+100,r.periods.length);
   for(const p of r.periods.slice(from,to)){
    const row=body.insertRow(),source=p.series?p.series+" · "+p.reference+" / "+p.publishedAt.slice(0,10):"Manuel";
    for(const value of [p.id,p.start,p.end,source,investmentPercent(p.rate),money(p.gross),
     money(p.tax)+" ("+investmentPercent(p.taxRate)+")",money(p.net),money(p.balance),p.estimate?"Tahmini · "+p.asOf:"Tamamlandı"]){
     row.insertCell().textContent=value;
    }
   }
   previous.disabled=page===0;next.disabled=to===r.periods.length;
   pageStatus.textContent=" "+(from+1)+"–"+to+" / "+r.periods.length+" ";
  }
  previous.onclick=()=>{page--;showPage();};next.onclick=()=>{page++;showPage();};
  panel.addEventListener("toggle",()=>{if(panel.open&&!body.rows.length)showPage();});
  wrap.append(table);panel.append(label,note,wrap);
  if(r.periods.length>100)panel.append(previous,pageStatus,next);
  container.append(panel);
 }
}
function v8DepositChanges(value){
 return value.trim().split(/\r?\n/).filter(line=>line.trim()).map(line=>{
  const m=/^(\d{4}-\d{2}-\d{2})\s*=\s*(\d+(?:[,.]\d+)?)\s*$/.exec(line.trim());
  return m?{date:m[1],rate:Number(m[2].replace(",","."))/100}:{date:null,rate:NaN};
 });
}

function v8CashFlows(text){
 return text.trim().split(/\r?\n/).filter(line=>line.trim()).map(line=>{
  const match=/^(\d{4}-\d{2}-\d{2})\s*=\s*([+-]?\d+(?:[,.]\d{1,2})?)$/.exec(line.trim());
  return match?{date:match[1],amount:Number(match[2].replace(",","."))}:{date:null,amount:NaN};
 });
}
function v8InvestmentOptions(){
 const value=id=>$("#"+id).value;
 return {start:value("v8BtStart"),end:value("v8BtEnd"),capital:Number(value("v8BtCapital")),
  contribution:Number(value("v8BtContribution")),cashFlows:v8CashFlows(value("investmentCashFlows")),frequency:value("v8BtFrequency"),rebalance:value("v8BtRebalance"),
  fee:Number(value("investmentFee"))/100,
  allowLegacy:$("#investmentManualTry").checked,
  manualInflation:value("investmentManualInflation")===""?null:Number(value("investmentManualInflation")),
  depositScenario:{
   rateMode:value("investmentDepositRateMode"),taxMode:value("investmentDepositTaxMode"),
   contributionDays:Number(value("investmentDepositContributionDays")||value("investmentDepositDays")),
   rateChanges:v8DepositChanges(value("investmentDepositChanges")),
   annual:value("investmentDepositAnnual")===""?NaN:Number(value("investmentDepositAnnual"))/100,
   tax:value("investmentDepositTax")===""?NaN:Number(value("investmentDepositTax"))/100,
   days:Number(value("investmentDepositDays")),
   renewal:value("investmentDepositRenewal")===""?undefined:Number(value("investmentDepositRenewal"))/100,
   compound:$("#investmentDepositCompound").checked
  }};
}
async function v8InvestmentCore(rows,options){
 const symbols=rows.filter(row=>Number(row.weight)>0).map(row=>InvestmentData.normalize(row.symbol));
 if(symbols.includes("MEVDUAT")){
  if(symbols.some(s=>s!=="MEVDUAT"))throw Error("Vadeli mevduat varsayımını ayrı senaryo olarak çalıştır.");

  if(options.depositScenario.rateMode==="evds"&&options.end>today())throw Error("Otomatik TCMB faizi geçmiş tarihler için kullanılabilir.");
  const market=options.depositScenario.rateMode==="evds"?await InvestmentData.depositHistory(options.start,options.end):null;
  const r=InvestmentEngine.simulateDeposit({...options,...options.depositScenario,history:market?.rates});
  return {...r,market};
 }
 const history=options.preparedHistory||await InvestmentData.prepare(symbols,options.start,options.end,{manual:v8Prices,allowLegacy:options.allowLegacy});
 const allManual=options.allowLegacy&&symbols.every(symbol=>Object.hasOwn(v8Prices,symbol));
 return InvestmentEngine.run({...options,rows,history,requireDaily:!allManual});
}


async function v8InvestmentRun(rows,options){
 const result=await v8InvestmentCore(rows,options);
 const benchmark=await (options.benchmark||InvestmentData.benchmarks(result.start,result.end));
 return InvestmentEngine.measure(result,InvestmentData.withManualInflation(benchmark,options.start,options.end,options.manualInflation??null));
}
function v8ShowInvestmentMetrics(host,scenarios){
 host.replaceChildren();
 const number=new Intl.NumberFormat("tr-TR",{maximumFractionDigits:4});
 const create=(tag,text)=>{
  const element=document.createElement(tag);
  if(text!==undefined)element.textContent=text;
  return element;
 };
 const names={nominal:"TL",real:"TL",usd:"USD",gold:"g"};
 const format=(value,unit)=>Number.isFinite(value)?(unit==="TL"?money(value):number.format(value)+" "+unit):"—";
 for(const {name,result} of scenarios){
  if(!result?.metrics)continue;
  const heading=create("h3",name+" · "+result.start+" → "+result.end);
  const wrap=create("div");wrap.className="v8-tablewrap";
  const table=create("table");table.className="v8-table";
  const header=table.createTHead().insertRow();
  for(const title of ["Ölçü","Başlangıç değeri","Bitiş değeri","Yatırılan anapara","Çekilen para","Kâr / zarar","Basit anapara getirisi","Zaman ağırlıklı getiri"]){
   const cell=create("th",title);cell.scope="col";header.append(cell);
  }
  const body=table.createTBody();
  for(const [key,metric] of Object.entries(result.metrics)){
   const row=body.insertRow(),unit=names[key];
   for(const value of [metric.name,format(metric.start,unit),format(metric.end,unit),format(metric.contributed,unit),format(metric.withdrawn,unit),
    format(metric.gain,unit),investmentPercent(metric.simple),investmentPercent(metric.twr)])row.insertCell().textContent=value;
  }
  wrap.append(table);
  const sources=create("ul");
  for(const [key,label] of [["usd","USD/TRY değişimi"],["gold","Gram altın fiyat değişimi"],["cpi","Kümülatif TÜFE"]]){
   const trend=result.changes[key],source=result.benchmarkSource[key];
   const date=day=>key==="cpi"?day?.slice(0,7):day;
   sources.append(create("li",label+" "+investmentPercent(trend.change)+
    (source?" · "+source.label+(source.code?" ("+source.code+")":""):"")+
    " · Gözlem "+(date(trend.start)||"—")+" → "+(date(trend.end)||"—")+
    (result.benchmarkErrors[key]?" · "+result.benchmarkErrors[key]:trend.change===null?" · Dönem uçlarında gözlem eksik.":
     trend.partial?" · Son yayımlanmış aya kadar.":"")));
  }
  const note=create("p","Her katkı için işlem günündeki kur ve gram altın fiyatı ile ilgili ayın TÜFE endeksi veya etiketli manuel enflasyon varsayımı kullanılır. "+
   "Günlük ölçütlerde en fazla 7 gün geriye gidilir ve gözlem tarihi gösterilir. Reel TL başlangıç ayının alım gücüyle ifade edilir. "+
   "Getiri grafiği nominal TL zaman ağırlıklı getirisini gösterir. "+
   (result.benchmarkFetchedAt?"EVDS verisi "+new Date(result.benchmarkFetchedAt).toLocaleString("tr-TR",{timeZone:"Europe/Istanbul"})+" tarihinde alındı.":""));
  for(const [id,title] of [["real","Reel TL"],["usd","USD"],["gold","Gram altın"]]){
   const m=result.metrics[id];
   if(m.end===null||m.invested===null||m.twr===null){
    note.append(document.createTextNode(" "+title+" ölçüsünde eksik tarihsel veri olan sonuçlar boş bırakıldı."));
   }
  }
  note.className="small";
  const interim=result.provisionalReal;
  if(interim)host.append(heading,wrap,sources,note,create("p","Geçici reel değer "+money(interim.value)+
   " · Reel kâr / zarar "+money(interim.gain)+" · "+investmentPercent(interim.return)+" basit anapara getirisi"+
   " · Son kapsanan değerleme "+v51RecentDate(interim.date)+" ("+interim.date+")"));
  else host.append(heading,wrap,sources,note);
 }
}
function v8DepositFields(){
 const manual=$("#investmentDepositRateMode").value==="manual";
 for(const field of document.querySelectorAll("[data-manual-rate]"))field.hidden=!manual;
 $("#investmentDepositManualTax").hidden=$("#investmentDepositTaxMode").value!=="manual";
}
for(const id of ["investmentDepositRateMode","investmentDepositTaxMode"])$("#"+id).addEventListener("change",v8DepositFields);
v8DepositFields();
async function v8RunInvestmentComparison(){

 const options=v8InvestmentOptions();
 const requested=v8.compare.map(item=>({name:!item.name||/^yeni senaryo$/i.test(item.name)?item.symbol||"Sembol gir":item.name,symbol:InvestmentData.normalize(item.symbol)}));
 const history=Object.create(null),errors=new Map();
 for(const symbol of new Set(requested.map(item=>item.symbol))){
  if(symbol==="MEVDUAT")continue;
  try{Object.assign(history,await InvestmentData.prepare([symbol],options.start,options.end,{manual:v8Prices,allowLegacy:options.allowLegacy}));}
  catch(error){errors.set(symbol,error.message);}
 }
 if(Object.keys(history).length){
  try{
   const allManual=options.allowLegacy&&Object.keys(history).every(symbol=>Object.hasOwn(v8Prices,symbol));
   const dates=InvestmentEngine.calendar(Object.values(history),options.start,options.end,!allManual);
   options.start=dates[0];options.end=dates.at(-1);options.valuationDates=dates;
   options.flowDates=dates.filter((day,i)=>i>0&&day.slice(0,7)!==dates[i-1].slice(0,7));
   options.preparedHistory=history;
  }catch(error){for(const item of requested)errors.set(item.symbol,error.message);}
 }
 if(requested.some(item=>!errors.has(item.symbol))&&InvestmentEngine.date(options.start)&&InvestmentEngine.date(options.end)){
  options.benchmark=InvestmentData.benchmarks(options.start,options.end);
 }
 const rows=[];
 for(const item of requested){
  try{
   if(errors.has(item.symbol))throw Error(errors.get(item.symbol));
   rows.push({name:item.name,result:await v8InvestmentRun([{symbol:item.symbol,weight:100}],options)});
  }catch(error){rows.push({name:item.name,error:error.message});}
 }
 v8ShowDepositPeriods($("#investmentComparePeriods"),rows);
 v8ShowInvestmentMetrics($("#investmentCompareMetrics"),rows);
 $("#v8CompareTable").innerHTML='<table class="v8-table"><thead><tr><th>Senaryo</th><th>Fiyat tarihleri</th><th>Son değer</th><th>Anaparaya göre</th><th>Zaman ağırlıklı</th><th>Reel ZAG</th><th>Azami düşüş</th></tr></thead><tbody>'+
 rows.map(x=>x.error?'<tr><td>'+v51Esc(x.name)+'</td><td colspan="6">'+v51Esc(x.error)+'</td></tr>':
 '<tr><td>'+v51Esc(x.name)+'</td><td>'+x.result.start+' – '+x.result.end+(x.result.hypothetical?' · Varsayımsal':'')+'</td><td>'+money(x.result.final)+'</td><td>'+
 investmentPercent(x.result.totalReturn)+'</td><td>'+investmentPercent(x.result.twr)+'</td><td>'+investmentPercent(x.result.metrics?.real.twr)+'</td><td>'+
 investmentPercent(x.result.mdd)+'</td></tr>').join("")+'</tbody></table>';
 InvestmentChart.render($("#v8CompareChart"),rows.filter(x=>x.result));
}

// ===== V7 Personal Finance data =====
// V7 yapılandırma verileri ayrı tutulur; mevcut butcem_v1 işlem verisini ve Supabase şemasını bozmaz.
const V7_KEY = scopedKey("butcem_v7_finance");
function v7Defaults(){return {accounts:[],transfers:[],recurring:[],categoryBudgets:{},monthlyBudgets:{},categoryBudgetMonths:{},goals:[],cloudUpdatedAt:null}}
function v7Load(){try{const x=JSON.parse(localStorage.getItem(V7_KEY)||"{}");return {...v7Defaults(),...x,accounts:Array.isArray(x.accounts)?x.accounts:[],transfers:Array.isArray(x.transfers)?x.transfers:[],recurring:Array.isArray(x.recurring)?x.recurring:[],categoryBudgets:x.categoryBudgets&&typeof x.categoryBudgets==="object"?x.categoryBudgets:{},goals:Array.isArray(x.goals)?x.goals:[]}}catch(e){return v7Defaults()}}
var v7=v7Load();
function v7Save(show=true){if(!accountMatches())throw Error("Yerel veriler başka hesaba bağlı.");v7.cloudUpdatedAt=new Date().toISOString();localStorage.setItem(V7_KEY,JSON.stringify(v7));v7Render();updateAccountSuggestions();queueCloudSync();if(show)v6Toast("Kaydedildi")}
function v7Id(){return crypto.randomUUID?crypto.randomUUID():Date.now()+""+Math.random()}
function v7AccountName(id){return v7.accounts.find(a=>a.id===id)?.name||""}
function v7AccountBalance(a){return FinanceFinal.balance(a,state.transactions,v7.transfers.filter(t=>!t.cancelledAt));}
function v7DaysLabel(day){return `Her ayın ${day}. günü`}
function v7OpenTab(tab){
 document.querySelectorAll("[data-v7tab]").forEach(b=>b.classList.toggle("active",b.dataset.v7tab===tab));
 document.querySelectorAll(".v7-panel").forEach(p=>p.classList.remove("active"));
 $("#v7"+tab.charAt(0).toUpperCase()+tab.slice(1)+"Panel")?.classList.add("active");
}
function v7AccountOptions(selected="",includeArchived=""){
 return '<option value="">Seç</option>'+v7.accounts.filter(a=>!a.archived||a.id===includeArchived).map(a=>`<option value="${v51Esc(a.id)}" ${a.id===selected?"selected":""}>${v51Esc(a.name)}</option>`).join("");
}
function v7Render(){
 if(!$("#v7AccountsList"))return;
 FinanceFinalUI.renderAccounts();

 const subscriptions=v7.recurring.filter(r=>r.type==="expense"&&/abonelik/i.test(r.category||"")).reduce((s,r)=>s+Number(r.amount||0),0);$("#v86Subscriptions").textContent="Abonelikler: "+money(subscriptions)+" / ay · "+money(subscriptions*12)+" / yıl (aylık düzenli abonelik kayıtları)";
 $("#v7RecurringList").innerHTML=v7.recurring.length?v7.recurring.map(r=>`<div class="v7-row"><div class="v7-rowmain"><div class="v7-rowtitle">${v51Esc(r.description)}</div><div class="v7-rowmeta">${r.type==="income"?"Gelir":"Harcama"} · ${money(r.amount)} · ${v51Esc(r.category||"Diğer")} · ${v51Esc(r.account||"Hesap yok")}</div><span class="v7-recurring-badge">${v7RecurringStatus(r)}</span></div><div class="v7-rowactions"><button class="ghost" data-rec-edit="${v51Esc(r.id)}">Düzenle</button><button class="primary" data-rec-add="${v51Esc(r.id)}">Bu aya ekle</button></div></div>`).join(""):`<div class="v7-empty">Kira, abonelik, maaş, burs gibi her ay tekrarlanan işlemleri burada saklayabilirsin.</div>`;
 $("#v7RecurringList").querySelectorAll("[data-rec-edit]").forEach(b=>b.onclick=()=>v7OpenRecurring(b.dataset.recEdit));
 $("#v7RecurringList").querySelectorAll("[data-rec-add]").forEach(b=>b.onclick=()=>v7ApplyRecurring(b.dataset.recAdd));

 FinanceFinalUI.renderCategories();
 FinanceFinalUI.goalRender();
}
function v7OpenAccount(id=""){
 const a=v7.accounts.find(x=>x.id===id);$("#v7AccountId").value=a?.id||"";$("#v7AccountTitle").textContent=a?"Hesabı düzenle":"Hesap ekle";$("#v7AccountName").value=a?.name||"";$("#v7AccountType").value=a?.type||"Banka Hesabı";$("#v7AccountOpening").value=a?.opening??0;$("#v7DeleteAccount").textContent=a?.archived?"Arşivden çıkar":"Arşivle";$("#v7DeleteAccount").style.display=a?"inline-block":"none";$("#v7AccountDialog").showModal();
}
function v7OpenRecurring(id=""){CategoryCatalog.fillLists();
 const r=v7.recurring.find(x=>x.id===id);$("#v7RecurringId").value=r?.id||"";$("#v7RecurringTitle").textContent=r?"Düzenli işlemi düzenle":"Düzenli işlem ekle";$("#v7RecurringType").value=r?.type||"expense";$("#v7RecurringAmount").value=r?.amount||"";$("#v7RecurringDesc").value=r?.description||"";$("#v7RecurringCategory").value=r?.category||"";$("#v7RecurringCategory").setAttribute("list","customCategories-"+$("#v7RecurringType").value);$("#v7RecurringAccount").value=r?.account||"";$("#v7RecurringDay").value=r?.day||1;$("#v7RecurringStart").value=r?.start||today();$("#v7RecurringFrequency").value=r?.frequency||"monthly";$("#v7RecurringInterval").value=r?.interval||"";$("#v7RecurringEnd").value=r?.end||"";$("#v7DeleteRecurring").style.display=r?"inline-block":"none";$("#v7RecurringDialog").showModal();
}
function v7OpenGoal(id=""){
 const g=v7.goals.find(x=>x.id===id);$("#v7GoalId").value=g?.id||"";$("#v7GoalTitle").textContent=g?"Hedefi düzenle":"Hedef ekle";$("#v7GoalName").value=g?.name||"";$("#v7GoalTarget").value=g?.target||"";$("#v7GoalCurrent").value=g?.current??0;$("#v7GoalDate").value=g?.date||"";$("#v7GoalCurrency").value=g?.currency||"TRY";$("#v7GoalMonthly").value=g?.monthly??"";$("#v7GoalAnnual").value=g?.annual?g.annual*100:"";$("#v7GoalInflation").value=g?.inflation?g.inflation*100:"";$("#v7GoalSource").replaceChildren();FinanceFinalUI.goalSources(g);$("#v7DeleteGoal").style.display=g?"inline-block":"none";$("#v7GoalDialog").showModal();
}

function v7PendingRecurring(rule,month){
 const prefix="recurring:"+rule.id+":";
 if(state.transactions.some(t=>t.note===prefix+month))return [];
 return FinanceFinal.recurringDates(rule,month).filter(date=>
  !state.transactions.some(t=>t.note===prefix+date));
}
function v7RecurringStatus(rule){
 const due=FinanceFinal.recurringDates(rule,selectedMonth),pending=v7PendingRecurring(rule,selectedMonth);
 let next=pending[0];
 for(let i=1;!next&&i<=12;i++)next=v7PendingRecurring(rule,shift(selectedMonth,i))[0];
 const status=pending.length?(pending[0]<today()?"Gecikti":"Bekliyor"):due.length?"Bu ay eklendi":"Bu ay plan yok";
 return status+(next?" · Sıradaki "+v51RecentDate(next):"");
}
async function v7ApplyRecurring(id){
 const r=v7.recurring.find(x=>x.id===id);if(!r)return;
 const date=v7PendingRecurring(r,selectedMonth)[0];
 if(!date){v6Toast("Bu ay bekleyen düzenli işlem yok.");return;}
 if(date>today()){v6Toast("Planlanan tarih henüz gelmedi: "+v51RecentDate(date));return;}
 const marker="recurring:"+r.id+":"+date;
 const owner=currentUser?.id||null;
 const bytes=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(marker)));
 bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
 const hex=Array.from(bytes.slice(0,16),b=>b.toString(16).padStart(2,"0")).join("");
 const transactionId=[hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join("-");
 if(!accountMatches()||(currentUser?.id||null)!==owner||deletedIds().has(transactionId)||state.transactions.some(t=>t.note===marker||t.id===transactionId))return;
 state.transactions.push({id:transactionId,type:r.type,amount:Number(r.amount),category:r.category||(r.type==="income"?"Diğer Gelir":"Diğer"),
  payment:"Havale / EFT",cardName:r.account||"",description:r.description,note:marker,date,updatedAt:new Date().toISOString()});
 save();v7Render();v5Refresh();v6Toast(r.description+" · "+v51RecentDate(date)+" eklendi");
}

// ===== V6 yardımcıları =====
let v6ToastTimer=null;
function v6Toast(text,actionText="",actionFn=null){
 const el=$("#v6Toast"),btn=$("#v6ToastAction");if(!el)return;
 $("#v6ToastText").textContent=text;btn.style.display=actionFn?"inline-block":"none";btn.textContent=actionText||"Geri al";btn.onclick=()=>{clearTimeout(v6ToastTimer);el.classList.remove("show");actionFn?.()};
 el.classList.add("show");clearTimeout(v6ToastTimer);v6ToastTimer=setTimeout(()=>el.classList.remove("show"),2600);
}
function safeCsvValue(value){
 const cell=String(value??"");
 return typeof value==="string"&&/^\s*[=+@-]|^[\t\r\n]/.test(cell)?"'"+cell:cell;
}
function v6CsvCell(v){const s=safeCsvValue(v);return /[",\n]/.test(s)?`"${s.replace(/"/g,'""')}"`:s}
function v6CurrentFiltered(){
 const scope=$("#txnScope")?.value||"month",search=($("#txnSearch")?.value||"").trim().toLocaleLowerCase("tr-TR"),ft=$("#txnFilterType")?.value||"all",fc=$("#txnFilterCategory")?.value||"all",fp=$("#txnFilterPayment")?.value||"all",sort=$("#txnSort")?.value||"date_desc";
 let arr=(scope==="all"?state.transactions:state.transactions.filter(t=>t.date&&t.date.startsWith(selectedMonth))).filter(t=>(ft==="all"||budgetType(t)===ft)&&(fc==="all"||t.category===fc)&&(fp==="all"||(t.cardName||t.payment)===fp)&&(!search||[t.description,t.category,t.payment,t.cardName,t.note,String(t.amount)].join(" ").toLocaleLowerCase("tr-TR").includes(search)));
 const sorters={date_desc:(a,b)=>String(b.date).localeCompare(String(a.date)),date_asc:(a,b)=>String(a.date).localeCompare(String(b.date)),amount_desc:(a,b)=>Number(b.amount)-Number(a.amount),amount_asc:(a,b)=>Number(a.amount)-Number(b.amount)};
 return arr.sort(sorters[sort]||sorters.date_desc);
}
function v85DeleteFiltered(){
 const rows=v6CurrentFiltered();if(!rows.length){v6Toast("Silinecek işlem yok");return}
 if(!confirm(rows.length+" filtrelenmiş işlem silinecek. Önce bütçe verilerinin JSON yedeği indirilecek. Devam?"))return;
 download("butcem-toplu-silme-oncesi-"+today()+".json",JSON.stringify(backupObject(),null,2),"application/json;charset=utf-8");
 if(!confirm("Yedeğin indiğini kontrol et. "+rows.length+" işlemi cihazdan ve senkronize hesabından silmek istediğine emin misin?"))return;
 const ids=new Set(rows.map(t=>String(t.id)));ids.forEach(queueDeletedId);state.transactions=state.transactions.filter(t=>!ids.has(String(t.id)));save();v5Refresh();v6Toast(ids.size+" işlem silindi");
}
function v6ExportCurrentFilter(){
 const arr=v6CurrentFiltered();if(!arr.length){v6Toast("Dışa aktarılacak işlem yok");return}
 const rows=[["Tarih","Tür","Tutar","Kategori","Ödeme","Hesap/Kart","Açıklama","Not"],...arr.map(t=>[t.date,t.type,t.amount,t.category,t.payment,t.cardName||"",t.description||"",t.note||""])];
 download(`butcem-filtre-${today()}.csv`,"\ufeff"+rows.map(r=>r.map(v6CsvCell).join(",")).join("\n"),"text/csv;charset=utf-8");v6Toast(`${arr.length} işlem CSV olarak indirildi`);
}
function v6DaysInMonth(key){const [y,m]=key.split("-").map(Number);return new Date(y,m,0).getDate()}
function v6ElapsedDays(key){if(key!==currentMonth())return v6DaysInMonth(key);return Math.max(1,new Date().getDate())}

// ===== V5.1 kişiselleştirme / Financial Dashboard =====
const V5_PREF_KEY = scopedKey("butcem_v5_preferences");
function v5GetPrefs(){try{return JSON.parse(localStorage.getItem(V5_PREF_KEY))}catch(e){return null}}
function v5SetPrefs(p){localStorage.setItem(V5_PREF_KEY,JSON.stringify(p))}
function v5Theme(t){document.documentElement.dataset.theme=t;let p=v5GetPrefs()||{modules:["budget"],startView:"summary"};p.theme=t;v5SetPrefs(p);for(const id of ["v5Theme","v6ThemeTop","v6AssetsTheme","v7Theme"]){
 const button=document.getElementById(id);
 button.querySelector("use")?.setAttribute("href",t==="dark"?"#icon-sun":"#icon-theme");
 button.setAttribute("aria-label",t==="dark"?"Açık temaya geç":"Koyu temaya geç");
 }
 $("#v6ThemeSelect").value=t;
}
function v51MonthKey(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`}
function v51MonthLabel(key){let [y,m]=key.split("-").map(Number);return new Date(y,m-1,1).toLocaleDateString("tr-TR",{month:"long",year:"numeric"})}
function v51Esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function v51RecentDate(s){if(!s)return "";let [y,m,d]=s.split("-").map(Number);return new Date(y,m-1,d).toLocaleDateString("tr-TR",{day:"numeric",month:"short"})}

function v5Refresh(){
 const key=selectedMonth, tx=state.transactions.filter(t=>t.date&&t.date.startsWith(key));
 const inc=tx.filter(t=>budgetType(t)==="income").reduce((a,t)=>a+Number(t.amount||0),0);
 const ex=tx.filter(t=>budgetType(t)==="expense").reduce((a,t)=>a+Number(t.amount||0),0);
 const net=inc-ex, budget=FinanceFinalUI.monthly(key),budgetStatus=FinanceFinal.budget(budget,ex),remaining=budgetStatus.remaining;
 const q=s=>document.querySelector(s);
 const prevTx=state.transactions.filter(t=>t.date?.startsWith(shift(key,-1))),prevEx=prevTx.filter(t=>budgetType(t)==="expense").reduce((s,t)=>s+Number(t.amount||0),0),prevInc=prevTx.filter(t=>budgetType(t)==="income").reduce((s,t)=>s+Number(t.amount||0),0);
 q("#v85MonthlyCompare").textContent=prevTx.length?"Önceki ay (tam ay): Gelir "+money(prevInc)+" · Harcama "+money(prevEx)+" · Gelir farkı "+money(inc-prevInc)+" · Harcama farkı "+money(ex-prevEx):"Önceki ay için kayıt yok.";
 const warning=q("#v85BudgetWarning");warning.textContent=budgetStatus.over>0?"Bütçe aşımı "+money(budgetStatus.over)+(budgetStatus.overRate===null?"":" · "+investmentPercent(budgetStatus.overRate)):budgetStatus.usage>=.8?budgetStatus.status:"";warning.hidden=!warning.textContent;
 q("#v5Income").textContent=money(inc);q("#v5Expense").textContent=money(ex);q("#v5Net").textContent=money(net);
 q("#v5Net").className=net>=0?"good":"bad";q("#v5Saving").textContent=inc>0?`%${Math.round(net/inc*100)}`:"—";
 document.querySelectorAll(".v51-stat-delta").forEach((el,i)=>{if(i<2)el.textContent=key===currentMonth()?"Bu ay":"Seçili ay"});
 q("#v51Month").textContent=v51MonthLabel(key);
 const isCurrent=key===currentMonth();
 q("#v53HeroKicker").textContent=isCurrent?"BU AY KALAN":"SEÇİLİ AY KALAN";
 q("#v53PeriodTag").textContent=isCurrent?"Güncel ay özeti":"Geçmiş ay özeti";
 q("#v53NextMonth").disabled=key>=currentMonth();
 q("#v6ThisMonth").style.display=isCurrent?"none":"inline-block";
 q("#v6MonthPicker").max=currentMonth();q("#v6MonthPicker").value=key;
 if(budget!==null){
   q("#v5MainValue").textContent=money(remaining);
   q("#v5MainValue").className="v5-hero-value "+(remaining<0?"bad":"");
   q("#v5MainSub").textContent=remaining>=0?`${money(budget)} bütçenin ${budgetStatus.usage===null?0:new Intl.NumberFormat("tr-TR",{maximumFractionDigits:2}).format(budgetStatus.usage*100)}%'i kullanıldı`:`Bütçe ${money(Math.abs(remaining))} aşıldı`;
   q("#v51BudgetBar").style.width=budgetStatus.width+"%";
 }else{
   q("#v5MainValue").textContent=money(net);
   q("#v5MainValue").className="v5-hero-value "+(net<0?"bad":"");
   q("#v5MainSub").textContent="Aylık bütçe belirlenmedi · Net durum gösteriliyor";
   q("#v51BudgetBar").style.width="0%";
 }

 // Donut
 const cats=Object.create(null);tx.filter(t=>budgetType(t)==="expense").forEach(t=>cats[t.category||"Diğer"]=(cats[t.category||"Diğer"]||0)+Number(t.amount||0));
 const rows=Object.entries(cats).sort((a,b)=>b[1]-a[1]);
 const palette=["#2d977b","#bc694e","#587f9e","#ad8760","#8276a5","#647b70"];
 const donut=q("#v51Donut"),total=q("#v51DonutTotal"),label=total.nextElementSibling;
 donut.style.background="none";
 donut.querySelector("svg")?.remove();
 const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");
 svg.setAttribute("viewBox","0 0 150 150");svg.setAttribute("class","v51-donut-svg");
 const ring=document.createElementNS(ns,"circle");ring.setAttribute("cx","75");ring.setAttribute("cy","75");ring.setAttribute("r","61");ring.setAttribute("fill","none");ring.setAttribute("stroke","var(--line)");ring.setAttribute("stroke-width","25");svg.append(ring);
 const point=a=>[75+61*Math.cos(a),75+61*Math.sin(a)].join(" ");
 let angle=-Math.PI/2;
 const reset=()=>{total.textContent=money(ex);label.textContent="harcama"};
 for(const [i,[name,v]] of rows.entries()){
   if(!(v>0&&ex>0))continue;
   const sweep=Math.min(2*Math.PI,v/ex*2*Math.PI),end=angle+sweep,mid=angle+sweep/2;
   const path=document.createElementNS(ns,"path");
   const d=sweep>=2*Math.PI-1e-8?`M ${point(angle)} A 61 61 0 1 1 ${point(angle+Math.PI)} A 61 61 0 1 1 ${point(angle+2*Math.PI)}`:`M ${point(angle)} A 61 61 0 ${sweep>Math.PI?1:0} 1 ${point(end)}`;
   path.setAttribute("d",d);path.setAttribute("fill","none");path.setAttribute("stroke",CategoryCatalog.categoryColor("expense",name,palette[i%palette.length]));path.setAttribute("stroke-width","25");path.setAttribute("class","v51-donut-slice");
   path.style.setProperty("--dx",Math.cos(mid)*7+"px");path.style.setProperty("--dy",Math.sin(mid)*7+"px");
   const activate=()=>{path.classList.add("is-active");total.textContent=money(v);label.textContent=name+" · "+Math.round(v/ex*100)+"%"};
   const deactivate=()=>{path.classList.remove("is-active");reset()};
   const hit=path.cloneNode(false);hit.setAttribute("class","v51-donut-hit");hit.setAttribute("stroke","transparent");hit.setAttribute("tabindex","0");hit.setAttribute("aria-label",name+" "+money(v));hit.addEventListener("pointerenter",activate);hit.addEventListener("pointerleave",deactivate);hit.addEventListener("focus",activate);hit.addEventListener("blur",deactivate);
   svg.append(path,hit);angle=end;
 }
 donut.prepend(svg);reset();
 q("#v51Legend").innerHTML=rows.length?rows.map(([name,v],i)=>`<div class="v51-legend-row"><span class="v51-dot" style="background:${CategoryCatalog.categoryColor("expense",name,palette[i%palette.length])}"></span><span class="v51-legend-name">${v51Esc(name)}</span><strong>${Math.round(v/ex*100)}%</strong></div>`).join(""):`<div class="v51-empty">Henüz harcama yok.</div>`;

 // Six-month chart — seçili ayda biter
 const [sy,sm]=key.split("-").map(Number), anchorDate=new Date(sy,sm-1,1), months=[];
 for(let i=5;i>=0;i--){
   let d=new Date(anchorDate.getFullYear(),anchorDate.getMonth()-i,1),k=v51MonthKey(d);
   let mts=state.transactions.filter(t=>t.date&&t.date.startsWith(k));
   months.push({
     k,
     label:d.toLocaleDateString("tr-TR",{month:"short"}),
     full:d.toLocaleDateString("tr-TR",{month:"long",year:"numeric"}),
     inc:mts.filter(t=>budgetType(t)==="income").reduce((a,t)=>a+Number(t.amount||0),0),
     ex:mts.filter(t=>budgetType(t)==="expense").reduce((a,t)=>a+Number(t.amount||0),0)
   });
 }
 const max=Math.max(1,...months.flatMap(x=>[x.inc,x.ex]));
 const compact=n=>new Intl.NumberFormat("tr-TR",{notation:"compact",maximumFractionDigits:1}).format(n||0);
 q("#v51Chart").innerHTML=months.map(x=>`
   <div class="v51-monthcol" data-month="${x.k}" tabindex="0" role="button" aria-pressed="false">
     <div class="v53-tooltip">
       <strong>${v51Esc(x.full)}</strong>
       <div class="v53-tooltip-row"><span>Gelir</span><b class="good">${money(x.inc)}</b></div>
       <div class="v53-tooltip-row"><span>Harcama</span><b class="bad">${money(x.ex)}</b></div>
       <div class="v53-tooltip-row"><span>Net</span><b class="${x.inc-x.ex>=0?"good":"bad"}">${money(x.inc-x.ex)}</b></div>
     </div>
     <div class="v51-bars">
       <div class="v53-barwrap"><span class="v53-barvalue">${x.inc?compact(x.inc):""}</span><span class="v51-bar income" title="Gelir ${money(x.inc)}" style="height:${Math.max(x.inc?3:0,x.inc/max*100)}%"></span></div>
       <div class="v53-barwrap"><span class="v53-barvalue">${x.ex?compact(x.ex):""}</span><span class="v51-bar expense" title="Harcama ${money(x.ex)}" style="height:${Math.max(x.ex?3:0,x.ex/max*100)}%"></span></div>
     </div>
     <div class="v51-monthname">${v51Esc(x.label)}</div>
   </div>`).join("");
 q("#v51Chart").querySelectorAll(".v51-monthcol").forEach(col=>{
   const tip=col.querySelector(".v53-tooltip");
   const show=()=>{q("#v51Chart").querySelectorAll(".v51-monthcol").forEach(c=>{if(c!==col){c.classList.remove("active");c.setAttribute("aria-pressed","false");c.querySelector(".v53-tooltip")?.classList.remove("show")}});col.classList.add("active");col.setAttribute("aria-pressed","true");tip.classList.add("show")};
   const hide=()=>{col.classList.remove("active");col.setAttribute("aria-pressed","false");tip.classList.remove("show")};
   col.addEventListener("mouseenter",show);col.addEventListener("mouseleave",hide);
   col.addEventListener("focus",show);col.addEventListener("blur",hide);
   col.addEventListener("click",e=>{e.stopPropagation();show()});
   col.addEventListener("keydown",event=>{
    if(event.key==="Escape"){hide();return;}
    if(event.key==="Enter"||event.key===" "){event.preventDefault();show();}
   });
 });

 // Smart insights
 const elapsed=v6ElapsedDays(key),daysTotal=v6DaysInMonth(key),daily=ex/elapsed,projection=isCurrent?daily*daysTotal:ex;
 q("#v6DailyAvg").textContent=money(daily);q("#v6Projection").textContent=money(projection);
 q("#v6ProjectionMeta").textContent=isCurrent?"Mevcut tempoya göre":(ex?"Gerçekleşen ay toplamı":"Bu ay veri yok");
 const expTx=tx.filter(t=>budgetType(t)==="expense").sort((a,b)=>Number(b.amount)-Number(a.amount)),largest=expTx[0];
 q("#v6Largest").textContent=largest?money(largest.amount):"—";q("#v6LargestMeta").textContent=largest?(largest.description||largest.category):"Henüz harcama yok";
 const spendingDays=new Set(expTx.map(t=>t.date)).size;q("#v6NoSpend").textContent=Math.max(0,elapsed-spendingDays)+" gün";
 const alertBox=q("#v6BudgetAlert");
 if(!budget){alertBox.className="v6-alert";alertBox.textContent="Aylık bütçe belirleyerek harcama temposu ve ay sonu uyarılarını daha anlamlı hale getirebilirsin."}
 else if(ex>budget){alertBox.className="v6-alert warn";alertBox.textContent=`Bütçe ${money(ex-budget)} aşıldı. Toplam kullanım %${Math.round(ex/budget*100)}.`}
 else if(isCurrent&&projection>budget){alertBox.className="v6-alert warn";alertBox.textContent=`Bu tempoyla ay sonu harcaması yaklaşık ${money(projection)} olabilir; bütçenin ${money(projection-budget)} üzerine çıkabilir.`}
 else{alertBox.className="v6-alert";alertBox.textContent=`Bütçenin %${Math.round(ex/budget*100)}'i kullanıldı. Kalan ${money(Math.max(0,budget-ex))}.`}

 const pay={};expTx.forEach(t=>{const k=t.cardName||t.payment||"Belirtilmedi";pay[k]=(pay[k]||0)+Number(t.amount||0)});
 const payRows=Object.entries(pay).sort((a,b)=>b[1]-a[1]).slice(0,6);
 q("#v6Payments").innerHTML=payRows.length?payRows.map(([name,val])=>`<div class="v6-payment-row"><div><div class="v6-payment-name">${v51Esc(name)}</div><div class="v6-payment-meta">%${ex?Math.round(val/ex*100):0} · seçili ay</div></div><strong>${money(val)}</strong></div>`).join(""):`<div class="v51-empty">Bu ay ödeme hareketi yok.</div>`;

 // Recent transactions
 const recent=[...tx].sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,5);
 q("#v51Recent").innerHTML=recent.length?recent.map(t=>`<div class="v51-recent-row" data-id="${v51Esc(t.id)}"><div class="v51-recent-main"><div class="v51-recent-title">${v51Esc(t.description||t.category||"İşlem")}</div><div class="v51-recent-meta">${v51Esc(t.category||"")} · ${v51Esc(t.cardName||t.payment||"")} · ${v51RecentDate(t.date)}</div></div><div class="v51-recent-amt ${budgetType(t)==="transfer"?"":t.type==="income"?"good":"bad"}">${t.type==="income"?"+":"−"}${money(t.amount)}</div></div>`).join(""):`<div class="v51-empty">Henüz işlem yok. Sağ alttaki + ile ilk kaydını ekleyebilirsin.</div>`;
 q("#v51Recent").querySelectorAll("[data-id]").forEach(row=>row.onclick=()=>{const t=findTxn(row.dataset.id);if(t)openTxn(t.type,t)});
}
function v5Show(view){
 if(view==="assets"&&!v86AllowedTabs().length)view="summary";
 let sum=$("#v5Summary"),app=document.querySelector(".app"),assets=$("#v6Assets"),finance=$("#v7Finance");
 document.body.dataset.view=view;
 sum.classList.toggle("v5-hide",view!=="summary");
 app.classList.toggle("v5-hide",!(view==="budget"||view==="transactions"));
 assets.classList.toggle("v5-hide",view!=="assets");
 if(view==="assets"){v86Apply();v8Render();if(v86Modules().includes("investments")||v86Modules().includes("networth"))v81RefreshAll(false).catch(()=>{})}
 finance.classList.toggle("v5-hide",view!=="finance");
 if(view==="summary")v5Refresh();
 if(view==="finance")v7Render();
 if(view==="budget"||view==="transactions"){render();window.scrollTo({top:0,behavior:"smooth"})}
 document.querySelectorAll("#v5Nav [data-view]").forEach(button=>{
  const active=button.dataset.view===view;
  button.classList.toggle("active",active);
  if(active)button.setAttribute("aria-current","page");else button.removeAttribute("aria-current");
 });
 let p=v5GetPrefs()||{modules:["budget"]};p.lastView=view;v5SetPrefs(p);
}
function v6SummaryPulse(){const el=$("#v5Summary");el.classList.remove("v6-summary-motion");void el.offsetWidth;el.classList.add("v6-summary-motion")}


// ===== V8.3 Portfolio Intelligence =====
const V83_KEY = scopedKey("butcem_v83_intelligence");
function v83Load(){try{return {...{period:"1m",customStart:"",customEnd:"",cloudUpdatedAt:null},...JSON.parse(localStorage.getItem(V83_KEY)||"{}")}}catch(e){return {period:"1m",customStart:"",customEnd:"",cloudUpdatedAt:null}}}
let v83=v83Load();
function v83Save(){v83.cloudUpdatedAt=new Date().toISOString();localStorage.setItem(V83_KEY,JSON.stringify(v83));queueCloudSync()}
async function v84FillRates(){
 const missing=v8.snapshots.filter(s=>!(s.usdtry>0&&s.gramGold>0));if(!missing.length){v6Toast("Eksik geçmiş kur yok");return}
 const btn=$("#v84FillRates"),original=v8,owner=currentUser?.id;btn.disabled=true;
 try{const dates=missing.map(s=>s.date).sort(),d=new Date(dates[0]+"T12:00:00Z");d.setUTCDate(d.getUTCDate()-7);
 const [u,x]=await Promise.all([v83History("USD/TRY",d.toISOString().slice(0,10),dates.at(-1)),v83History("XAU/USD",d.toISOString().slice(0,10),dates.at(-1))]);
 if(v8!==original||currentUser?.id!==owner)return;
 let count=0;for(const s of missing){if(!v8.snapshots.includes(s))continue;const uu=u.filter(z=>z.date<=s.date).at(-1),xx=x.filter(z=>z.date<=s.date).at(-1);if(!uu||!xx||Date.parse(s.date)-Date.parse(uu.date)>7*86400000||Date.parse(s.date)-Date.parse(xx.date)>7*86400000)continue;s.usdtry=uu.close;s.gramGold=uu.close*xx.close/31.1034768;s.rateDates=[uu.date,xx.date];count++}if(count)v8Save();v6Toast(count+" geçmiş kayıt güncellendi")
 }catch(e){v6Toast("Geçmiş kur alınamadı: "+e.message)}finally{btn.disabled=false}
}
function v83SnapshotBreakdown(){
 return v8.assets.map(a=>({id:a.id,name:a.name,symbol:a.symbol||"",type:a.type,qty:Number(a.qty||0),price:Number(a.price||0),currency:a.currency||"TRY",categoryId:a.categoryId||"",categoryLabel:InvestmentAssets.displayName(a),valueTry:v8AssetValueTry(a)}));
}
function v83SnapshotReasonable(total,date=today()){
 if(!(Number.isFinite(total)&&total>0))return false;
 const prev=[...v8.snapshots].filter(s=>s.date<date&&Number(s.total)>0).sort((a,b)=>a.date.localeCompare(b.date)).at(-1);
 if(!prev)return true;
 const ratio=total/Number(prev.total);
 // Otomatik kayıt, bir günde 4 kat artış veya %75'ten fazla düşüş görürse şüpheli kabul edilir.
 // Gerçekten böyle bir sermaye girişi olduysa kullanıcı "Bugünü kaydet" ile manuel olarak onaylayabilir.
 return ratio>=0.25&&ratio<=4;
}
function v83UpsertSnapshot(date,total,{auto=false,force=false}={}){
 total=Number(total);
 if(!(Number.isFinite(total)&&total>0))throw new Error("Geçerli bir servet değeri gerekli");
 if(auto&&!force&&!v83SnapshotReasonable(total,date))return false;
 const i=v8.snapshots.findIndex(x=>x.date===date);
 const snap={date,total,auto:!!auto,updatedAt:new Date().toISOString(),breakdown:v83SnapshotBreakdown(),usdtry:v8.market?.fxUpdatedAt?Number(v8.rates.usdtry)||null:null,gramGold:v8.market?.fxUpdatedAt?Number(v8.rates.gramGold)||null:null};
 if(i>=0)v8.snapshots[i]={...v8.snapshots[i],...snap};else v8.snapshots.push(snap);
 v8.snapshots.sort((a,b)=>a.date.localeCompare(b.date));
 return true;
}
function v83AutoSnapshot(){try{
 if(!v8.assets.length)return;
 const d=today(),total=v8TotalTry();
 if(!v83UpsertSnapshot(d,total,{auto:true}))console.warn("Şüpheli snapshot otomatik kaydedilmedi",total);
 else{v8.cloudUpdatedAt=new Date().toISOString();localStorage.setItem(V8_KEY,JSON.stringify(v8));queueCloudSync()}
}catch(e){console.warn("Otomatik portföy snapshot alınamadı",e)}}
function v83PeriodStart(period,end=new Date()){
 const d=new Date(end); if(period==="1d")d.setDate(d.getDate()-1); else if(period==="1w")d.setDate(d.getDate()-7); else if(period==="1m")d.setMonth(d.getMonth()-1); else if(period==="3m")d.setMonth(d.getMonth()-3); else if(period==="6m")d.setMonth(d.getMonth()-6); else if(period==="1y")d.setFullYear(d.getFullYear()-1); else d.setFullYear(d.getFullYear()-(period==="3y"?3:5)); return d.toISOString().slice(0,10)
}
function v83Pct(a,b){return b>0?(a/b-1)*100:null}
function v83FmtPct(x){return x==null||!isFinite(x)?"—":`${x>=0?"+":""}${x.toFixed(2)}%`}
function v83Class(x){return x==null?"":x>=0?"good":"bad"}
function v83Series(out){const vals=out?.data?.values||out?.values||[];return vals.map(r=>({date:String(r.datetime||r.date||"").slice(0,10),close:Number(r.close||r.value||r.price)})).filter(x=>x.date&&x.close>0).sort((a,b)=>a.date.localeCompare(b.date))}
function v83Closest(series,date,side="after"){if(!series.length)return null; if(side==="after")return series.find(x=>x.date>=date)||series.at(-1); let a=[...series].reverse().find(x=>x.date<=date);return a||series[0]}
async function v83History(symbol,start,end,extra={}){
 const s=String(symbol||"").trim().toUpperCase(); if(!s)throw new Error("Sembol yok");
 if(s==="GRAM"){const [x,u]=await Promise.all([v83History("XAU/USD",start,end),v83History("USD/TRY",start,end)]);const dates=[...new Set([...x.map(z=>z.date),...u.map(z=>z.date)])].sort();return dates.map(d=>{const xx=v83Closest(x,d,"before"),uu=v83Closest(u,d,"before");return xx&&uu?{date:d,close:xx.close*uu.close/31.1034768}:null}).filter(Boolean)}
 const params={symbol:s,interval:"1day",start_date:start,end_date:end,outputsize:"5000",...extra};
 const out=await v81Market("history",params,V81_HISTORY_TTL);return v83Series(out)
}
async function v83Return(symbol,start,end,extra={}){const s=await v83History(symbol,start,end,extra),a=v83Closest(s,start,"after"),b=v83Closest(s,end,"before");if(!a||!b)throw new Error(`${symbol} geçmişi bulunamadı`);return {pct:v83Pct(b.close,a.close),start:a,end:b,series:s}}
async function v83ReturnAsset(asset,start,end){const r=await v83Return(v83Symbol(asset),start,end,v83MarketParamsForAsset(asset));if(asset.currency==="TRY"||asset.type==="gold")return r;if(asset.currency!=="USD")throw Error("Para birimi desteklenmiyor");const fx=await v83History("USD/TRY",start,end),f1=fx.filter(z=>z.date<=r.start.date).at(-1),f2=fx.filter(z=>z.date<=r.end.date).at(-1);if(!f1||!f2)throw Error("Dönem kuru yok");return {...r,pct:v83Pct(r.end.close*f2.close,r.start.close*f1.close),start:{...r.start,close:r.start.close*f1.close},end:{...r.end,close:r.end.close*f2.close}}}
async function v83Inflation(start,end){try{const out=await v81Market("inflation",{start_date:start,end_date:end},24*60*60*1000);const d=out?.data||{};return {pct:d.percent_change!=null&&d.percent_change!==""&&Number.isFinite(Number(d.percent_change))&&Number(d.percent_change)>-100?Number(d.percent_change):null,start:d.start_date,end:d.end_date,latest:d.latest_date,ok:d.percent_change!=null&&d.percent_change!==""&&Number.isFinite(Number(d.percent_change))&&Number(d.percent_change)>-100}}catch(e){return {pct:null,ok:false,error:e.message}}}
function v83Symbol(a){if(a.type==="gold")return "GRAM";return String(a.symbol||"").toUpperCase()}
function v83AssetLabel(a){return `${a.name}${a.symbol?` · ${a.symbol}`:""}`}
function v83Populate(){const sel=$("#v83AssetSelect");if(!sel)return;const old=sel.value;sel.innerHTML=v8.assets.map(a=>`<option value="${v51Esc(a.id)}">${v51Esc(v83AssetLabel(a))}</option>`).join("")||'<option value="">Önce portföye varlık ekle</option>';if(v8.assets.some(a=>a.id===old))sel.value=old;$("#v83CustomEnd").value=v83.customEnd||today();$("#v83CustomStart").value=v83.customStart||v83PeriodStart("1y");document.querySelectorAll("[data-v83p]").forEach(b=>b.classList.toggle("active",b.dataset.v83p===v83.period))}

let v83AnalysisRequest=0;
async function v83Analyze(start,end){
 const request=++v83AnalysisRequest,selected=v8.assets.find(x=>x.id===$("#v83AssetSelect").value);
 const search=InvestmentData.normalize($("#v83MarketSymbol").value),symbol=search||(selected?v83Symbol(selected):"");
 const status=$("#v83MainResult"),metrics=$("#v83InvestmentMetrics"),chart=$("#v83InvestmentChart");
 for(const output of [metrics,chart,$("#v83Benchmarks"),$("#v83InflationNote"),$("#v83AssetTable")])output.replaceChildren();
 $("#v83Range").textContent="—";
 if(!symbol&&!(selected?.type==="deposit"&&selected.deposit)){
  status.textContent="Portföyünden bir varlık seç veya bir piyasa sembolü gir.";return;
 }
 status.textContent="Tarihsel değerler hesaplanıyor…";
 try{
  if(!InvestmentEngine.date(start)||!InvestmentEngine.date(end)||start>=end||end>today())throw Error("Geçerli bir geçmiş tarih aralığı seç.");
  let result;
  const name=search||(selected?.name||symbol);
  if(!search&&selected?.type==="deposit"&&selected.deposit){
   const d=selected.deposit;
   if(selected.currency!=="TRY")throw Error("Bu tarihsel mevduat görünümü TL sözleşmeleri içindir.");
   const first=start<d.start?d.start:start;
   if(first>=end)throw Error("Mevduat başlangıcından sonra bir bitiş tarihi seç.");
   const dates=(Date.parse(end)-Date.parse(first))/86400000;
   if(dates>7306)throw Error("Performans aralığı en fazla 20 yıl olabilir.");
   const points=[];
   for(let i=0;i<=dates;i++){
    const date=InvestmentEngine.addDays(first,i),snapshot=InvestmentAssets.estimate(d,date);
    if(snapshot.unavailable)throw Error("Mevduat geçmişi hesaplama sınırını aşıyor.");
    const value=snapshot.value+snapshot.paid,initial=points[0]?.value??value;
    points.push({date,value,flow:i===0?value:0,invested:initial,gain:value-initial,return:value/initial-1,quotes:[]});
   }
   result=InvestmentEngine.measure({start:first,end,points},await InvestmentData.benchmarks(first,end));
  }else result=await v8InvestmentRun([{symbol,weight:100}],{...v8InvestmentOptions(),start,end,capital:100000,
   contribution:0,cashFlows:[],frequency:"none",rebalance:"none",fee:0,allowLegacy:false});
  if(request!==v83AnalysisRequest)return;
  $("#v83Range").textContent=result.start+" → "+result.end;
  status.textContent=selected?.type==="deposit"&&!search?"Sözleşme verisiyle hesaplanan performans. Açık vade faizi tahminidir.":
   "100.000 TL başlangıçlı fiyat senaryosu · Temettü ayrıca eklenmez.";
  const scenarios=[{name,result}];v8ShowInvestmentMetrics(metrics,scenarios);InvestmentChart.render(chart,scenarios);
 }catch(error){if(request===v83AnalysisRequest)status.textContent=error.message;}
}
async function v83Run(){const end=today(),start=v83.period==="all"?(v8.snapshots[0]?.date||v83PeriodStart("all")):v83PeriodStart(v83.period);await v83Analyze(start,end)}

function v5Init(){
 v86Init();
 $("#v85DeleteFiltered").onclick=v85DeleteFiltered;
 $("#v85QuickExpense").onclick=()=>openTxn("expense");$("#v87Templates").onclick=v87Templates;$("#v87SaveTemplate").onclick=v87SaveTemplate;$("#v85QuickIncome").onclick=()=>openTxn("income");
 let p=v5GetPrefs();
 if(!p){document.querySelector("#v5Onboarding").classList.remove("v5-hide")}
 else{v5Theme(p.theme||"light");v5Show(p.startView||"summary")}
 document.querySelector("#v5Done").onclick=()=>{let modules=[...document.querySelectorAll("#v5Onboarding input:checked")].map(x=>x.value),startView=document.querySelector("#v5Start").value;p={modules:modules.length?modules:["budget"],startView,theme:"light"};v5SetPrefs(p);document.querySelector("#v5Onboarding").classList.add("v5-hide");v5Show(startView);v86Apply();v86Guide()};
 document.querySelectorAll("#v5Nav [data-view]").forEach(b=>b.onclick=()=>v5Show(b.dataset.view));
 $("#desktopReceipt").onclick=()=>$("#receiptScanShortcut").click();
 $("#desktopModules").onclick=()=>$("#v86Open").click();
 $("#desktopAccount").onclick=openAuth;
 document.querySelector("#v5Theme").onclick=()=>v5Theme(document.documentElement.dataset.theme==="dark"?"light":"dark");
 document.querySelector("#v6ThemeTop").onclick=()=>v5Theme(document.documentElement.dataset.theme==="dark"?"light":"dark");
 document.querySelector("#v6AssetsTheme").onclick=()=>v5Theme(document.documentElement.dataset.theme==="dark"?"light":"dark");
 document.querySelector("#v6SummaryCloud").onclick=openAuth;
 document.querySelector("#v6AssetsCloud").onclick=openAuth;
 document.querySelector("#v6SummarySettings").onclick=()=>$("#settingsBtn").click();
 document.querySelector("#v6AssetsSettings").onclick=()=>$("#settingsBtn").click();
 document.querySelectorAll("[data-v8tab]").forEach(b=>b.onclick=()=>{v8OpenTab(b.dataset.v8tab);if(b.dataset.v8tab==="performance"){v83Populate();v83Run().catch(e=>v6Toast(e.message))}});
 document.querySelectorAll("[data-v83p]").forEach(b=>b.onclick=()=>{v83.period=b.dataset.v83p;v83Save();v83Populate();v83Run().catch(e=>v6Toast(e.message))});
 $("#v83MarketSymbol").addEventListener("change",()=>v83Run());$("#v83AssetSelect").onchange=()=>{$("#v83MarketSymbol").value="";v83Run().catch(e=>v6Toast(e.message));};
 $("#v83Refresh").onclick=()=>{v81Cache={};v81CacheSave();v83Run().catch(e=>v6Toast(e.message))};
 $("#v83RunCustom").onclick=()=>{v83.customStart=$("#v83CustomStart").value;v83.customEnd=$("#v83CustomEnd").value;v83Save();if(!v83.customStart||!v83.customEnd||v83.customStart>=v83.customEnd){v6Toast("Tarih aralığını kontrol et");return}v83Analyze(v83.customStart,v83.customEnd).catch(e=>v6Toast(e.message))};
 document.querySelectorAll("[data-measure]").forEach(b=>b.onclick=()=>{v8.measure=b.dataset.measure;v8Save(false)});
 $("#v8AddAsset").onclick=()=>v8OpenAsset();
 $("#v81RefreshAll").onclick=()=>v81RefreshAll(true);
 $("#v81AssetSearch").oninput=e=>{clearTimeout(v81SearchTimer);const q=e.target.value;v81SearchTimer=setTimeout(async()=>{try{v81RenderSearch(await v81Search(q))}catch(err){$("#v81SearchResults").style.display="none"}},450)};
 $("#v81WealthMode").onchange=e=>$("#v81AdultsWrap").style.display=e.target.value==="household"?"block":"none";
 $("#v8AssetType").onchange=e=>{if(e.target.value==="gold"){if(!$("#v8AssetSymbol").value)$("#v8AssetSymbol").value="GRAM";$("#v8AssetCurrency").value="TRY";if(Number(v8.rates.gramGold)>0)$("#v8AssetPrice").value=v8.rates.gramGold;if(Number(v8.market?.gramGoldPrev)>0)$("#v8AssetPrev").value=v8.market.gramGoldPrev;$("#v81AssetQuoteStatus").textContent="Altın miktarı gram kabul edilir; fiyat XAU/USD + USD/TRY ile otomatik hesaplanır."}};
 $("#v81SaveWealthProfile").onclick=()=>{v8.profile={age:$("#v81Age").value?Number($("#v81Age").value):null,mode:$("#v81WealthMode").value,adults:Math.max(1,Number($("#v81Adults").value)||1),country:$("#v81Country").value};v8Save()};

 $("#v8AssetForm").onsubmit=e=>{e.preventDefault();const id=$("#v8AssetId").value,existing=v8.assets.find(x=>x.id===id)||{},a={...existing,id:id||v7Id(),name:$("#v8AssetName").value.trim(),type:$("#v8AssetType").value,symbol:$("#v8AssetSymbol").value.trim().toUpperCase(),qty:Number($("#v8AssetQty").value)||0,price:Number($("#v8AssetPrice").value)||0,currency:$("#v8AssetCurrency").value,cost:Number($("#v8AssetCost").value)||0,prev:Number($("#v8AssetPrev").value)||0,note:$("#v8AssetNote").value.trim(),exchange:v81PickedMarket?.exchange||existing.exchange||"",mic_code:v81PickedMarket?.mic_code||existing.mic_code||""};try{InvestmentAssets.enrich(a,existing);}catch(error){v6Toast(error.message);return;}if(a.type==="gold"&&a.valuationMode!=="manual"){a.symbol=a.symbol||"GRAM";a.currency="TRY";if(Number(v8.rates.gramGold)>0)a.price=Number(v8.rates.gramGold);if(Number(v8.market?.gramGoldPrev)>0)a.prev=Number(v8.market.gramGoldPrev)}const i=v8.assets.findIndex(x=>x.id===id);if(i>=0)v8.assets[i]=a;else v8.assets.push(a);$("#v8AssetDialog").close();v8Save()};
 $("#v8DeleteAsset").onclick=()=>{const id=$("#v8AssetId").value;if(!id||!confirm("Bu varlık silinsin mi?"))return;v8.assets=v8.assets.filter(a=>a.id!==id);$("#v8AssetDialog").close();v8Save()};
 $("#v8SaveRates").onclick=()=>{const usd=Number($("#v8UsdTry").value),gold=Number($("#v8GramGold").value);if(!(usd>0&&gold>0)){v6Toast("İki ölçüt için de pozitif fiyat gir.");return;}v8.rates.usdtry=usd;v8.rates.gramGold=gold;v8Save()};
 $("#v84FillRates").onclick=v84FillRates;
 $("#v8TakeSnapshot").onclick=()=>{try{v83UpsertSnapshot(today(),v8TotalTry(),{auto:false,force:true});v8Save()}catch(e){v6Toast(e.message)}};
 $("#v8PriceCsv").onchange=async e=>{const f=e.target.files?.[0];if(!f)return;try{const parsed=v8ParseCsv(await f.text());v8Prices={...v8Prices,...parsed};localStorage.setItem(V8_PRICE_KEY,JSON.stringify(v8Prices));v8PriceInfo();v6Toast("Fiyat geçmişi yüklendi")}catch(err){alert("CSV okunamadı. date,symbol,close başlıklarını kontrol et.")}finally{e.target.value=""}};
 $("#v8ClearPrices").onclick=()=>{if(confirm("Yüklenen backtest fiyat geçmişi silinsin mi?")){v8Prices={};localStorage.removeItem(V8_PRICE_KEY);v8PriceInfo();v8DrawChart(null)}};
 $("#v8AddBtRow").onclick=()=>{v8.btRows.push({symbol:"",weight:0});v8Save(false)};
 $("#v8RunBacktest").onclick=async()=>{
  const button=$("#v8RunBacktest"),status=$("#v81HistoryStatus");button.disabled=true;status.textContent="Tarihli fiyatlar hazırlanıyor…";
  try{v8ShowBacktest(await v8InvestmentRun(v8.btRows,v8InvestmentOptions()));status.textContent=$("#investmentManualTry").checked?"Tarihli fiyatlarla hesaplandı · manuel CSV girdisi etkin.":"Tarihli piyasa fiyatlarıyla hesaplandı.";}
  catch(error){status.textContent=error.message;for(const id of ["v8BtStats","investmentBacktestMetrics","investmentBacktestPeriods"])$("#"+id).replaceChildren();$("#v8BtRange").textContent="—";v8DrawChart(null);}
  finally{button.disabled=false;}
 };
 $("#v8AddCompare").onclick=()=>{v8.compare.push({name:"",symbol:""});v8Save(false)};
 $("#v8RunCompare").onclick=async()=>{
  const button=$("#v8RunCompare");button.disabled=true;
  try{await v8RunInvestmentComparison();}finally{button.disabled=false;}
 };
 $("#investmentCompareSettings").onclick=()=>{v8OpenTab("backtest");$("#v8BtStart").focus();};
 if($("#v8Backup"))$("#v8Backup").onclick=()=>download(`butcem-v8-${today()}.json`,JSON.stringify({app:"Bütçem",version:8,exportedAt:new Date().toISOString(),wealth:v8,prices:v8Prices},null,2),"application/json");
 if($("#v8Restore"))$("#v8Restore").onchange=async e=>{const f=e.target.files?.[0];if(!f)return;try{const x=JSON.parse(await f.text()),data=x.wealth||x;if(!data||!Array.isArray(data.assets))throw new Error();if(!confirm("V8 yatırım verisi bu yedekle değiştirilsin mi?"))return;v8={...v8Defaults(),...data};v8Prices=x.prices||v8Prices;localStorage.setItem(V8_PRICE_KEY,JSON.stringify(v8Prices));v8Save()}catch(err){alert("V8 yedeği okunamadı.")}finally{e.target.value=""}};
 v8Render();
 document.querySelector("#v7Theme").onclick=()=>v5Theme(document.documentElement.dataset.theme==="dark"?"light":"dark");
 document.querySelector("#v7Cloud").onclick=openAuth;document.querySelector("#v7Settings").onclick=()=>$("#settingsBtn").click();
 document.querySelectorAll("[data-v7tab]").forEach(b=>b.onclick=()=>v7OpenTab(b.dataset.v7tab));
 $("#v7AddAccount").onclick=()=>v7OpenAccount();$("#v7AddRecurring").onclick=()=>v7OpenRecurring();$("#v7AddGoal").onclick=()=>v7OpenGoal();
 $("#v7TransferDate").value=today();

 FinanceFinalUI.setup();
 $("#v7AccountForm").onsubmit=e=>{
  e.preventDefault();
  const id=$("#v7AccountId").value,old=v7.accounts.find(a=>a.id===id),name=$("#v7AccountName").value.trim();
  const key=name.normalize("NFC").toLocaleLowerCase("tr-TR");
  if(!name||v7.accounts.some(a=>a.id!==id&&[a.name,...(a.aliases||[])].some(x=>x.normalize("NFC").toLocaleLowerCase("tr-TR")===key))){
   v6Toast("Bu ad başka bir hesapta kullanılıyor.");return;
  }
  const account={...old,id:id||v7Id(),name,type:$("#v7AccountType").value,opening:Number($("#v7AccountOpening").value)||0};
  if(old){
   if(old.name!==name)account.aliases=[...new Set([...(old.aliases||[]),old.name])];
   Object.assign(old,account);
  }else v7.accounts.push(account);
  $("#v7AccountDialog").close();v7Save();
 };
 $("#v7DeleteAccount").onclick=()=>{
  const account=v7.accounts.find(a=>a.id===$("#v7AccountId").value);
  if(!account)return;
  account.archived=!account.archived;
  $("#v7AccountDialog").close();v7Save();
 };
  $("#v7RecurringType").onchange=()=>$("#v7RecurringCategory").setAttribute("list","customCategories-"+$("#v7RecurringType").value);
 $("#v7RecurringForm").onsubmit=e=>{e.preventDefault();const id=$("#v7RecurringId").value,r={id:id||v7Id(),type:$("#v7RecurringType").value,amount:Number($("#v7RecurringAmount").value),description:$("#v7RecurringDesc").value.trim(),category:$("#v7RecurringCategory").value.trim(),account:$("#v7RecurringAccount").value.trim(),day:Math.min(31,Math.max(1,Number($("#v7RecurringDay").value)||1)),start:$("#v7RecurringStart").value||today(),end:$("#v7RecurringEnd").value,frequency:$("#v7RecurringFrequency").value,interval:Number($("#v7RecurringInterval").value)};if(r.end&&r.end<r.start||r.frequency==="days"&&!(r.interval>0)){v6Toast("Tekrar aralığını ve bitiş tarihini kontrol et.");return;}const i=v7.recurring.findIndex(x=>x.id===id);if(i>=0)v7.recurring[i]=r;else v7.recurring.push(r);$("#v7RecurringDialog").close();v7Save()};
 $("#v7DeleteRecurring").onclick=()=>{const id=$("#v7RecurringId").value;if(!id||!confirm("Bu düzenli işlem silinsin mi? Daha önce oluşturulan işlemler kalır."))return;v7.recurring=v7.recurring.filter(x=>x.id!==id);$("#v7RecurringDialog").close();v7Save()};

 $("#v7GoalForm").onsubmit=e=>{
  e.preventDefault();
  const id=$("#v7GoalId").value,old=v7.goals.find(g=>g.id===id),currency=$("#v7GoalCurrency").value;
  if(old&&old.current>0&&(old.currency||"TRY")!==currency){
   v6Toast("Ölçü birimini değiştirmek için yeni hedef oluştur.");return;
  }
  const goal={...old,id:id||v7Id(),name:$("#v7GoalName").value.trim(),target:Number($("#v7GoalTarget").value),
   current:Number($("#v7GoalCurrent").value)||0,date:$("#v7GoalDate").value,currency,
   source:$("#v7GoalSource").value,monthly:Number($("#v7GoalMonthly").value)||0,annual:Number($("#v7GoalAnnual").value)/100,
   inflation:Number($("#v7GoalInflation").value)/100};
  if(!goal.name||!FinanceFinal.goal(goal,today()))return;
  if(old)Object.assign(old,goal);else v7.goals.push(goal);
  $("#v7GoalDialog").close();v7Save();
 };
 $("#v7DeleteGoal").onclick=()=>{const id=$("#v7GoalId").value;if(!id||!confirm("Bu hedef silinsin mi?"))return;v7.goals=v7.goals.filter(x=>x.id!==id);$("#v7GoalDialog").close();v7Save()};

 $("#v7GoalAddForm").onsubmit=e=>{
  e.preventDefault();const g=v7.goals.find(x=>x.id===$("#v7GoalAddId").value),amt=Number($("#v7GoalAddAmount").value);
  const sign=$("#v7GoalMovementSign").value==="-1"?-1:1;
  if(!g||g.archived||g.source||!(amt>0)||Number(g.current||0)+amt*sign<0){v6Toast("Tutar hedef bakiyesini aşmamalı.");return;}
  const movement=FinanceMath.cents(amt);
  try{FinanceRecords.put("goalContribution",{goalId:g.id,date:today(),amount:movement,direction:sign===-1?"withdrawal":"deposit"});}
  catch{v6Toast("Birikim hareketi kaydedilemedi.");return;}
  g.current=(FinanceMath.cents(g.current||0)+movement*sign)/100;
  $("#v7GoalAddDialog").close();v7Save();
 };
 v7Render();
 if($("#v7FinanceBackup"))$("#v7FinanceBackup").onclick=()=>download(`butcem-finans-v7-${today()}.json`,JSON.stringify({app:"Bütçem",version:7,exportedAt:new Date().toISOString(),finance:v7},null,2),"application/json");
 if($("#v7FinanceRestore"))$("#v7FinanceRestore").onchange=async e=>{const f=e.target.files?.[0];if(!f)return;try{const x=JSON.parse(await f.text()),data=x.finance||x;if(!data||!Array.isArray(data.accounts))throw new Error();if(!confirm("V7 finans verisi bu yedekle değiştirilsin mi? Ana işlemler etkilenmez."))return;v7={...v7Defaults(),...data};v7Save()}catch(err){alert("Finans yedeği okunamadı.")}finally{e.target.value=""}};
 document.querySelector("#v51AllTx").onclick=()=>v5Show("transactions");
 document.querySelector("#v53NextMonth").onclick=()=>{const n=shift(selectedMonth,1);if(n<=currentMonth()){selectedMonth=n;v5Refresh();v6SummaryPulse()}};
 document.querySelector("#v53PrevMonth").onclick=()=>{selectedMonth=shift(selectedMonth,-1);v5Refresh();v6SummaryPulse()};
 document.querySelector("#v6ThisMonth").onclick=()=>{selectedMonth=currentMonth();v5Refresh();v6SummaryPulse()};
 document.querySelector("#v51Month").onclick=()=>{const p=$("#v6MonthPicker");if(p.showPicker)p.showPicker();else p.click()};
 document.querySelector("#v6MonthPicker").onchange=e=>{if(e.target.value&&e.target.value<=currentMonth()){selectedMonth=e.target.value;v5Refresh();v6SummaryPulse()}};
 let sx=0,sy=0;const summary=$("#v5Summary");
 summary.addEventListener("touchstart",e=>{if(e.touches.length===1){sx=e.touches[0].clientX;sy=e.touches[0].clientY}},{passive:true});
 summary.addEventListener("touchend",e=>{if(!sx)return;const dx=e.changedTouches[0].clientX-sx,dy=e.changedTouches[0].clientY-sy;sx=0;if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.4&&!e.target.closest("button,input,select,textarea,dialog")){if(dx>0){selectedMonth=shift(selectedMonth,-1);v5Refresh();v6SummaryPulse()}else{const n=shift(selectedMonth,1);if(n<=currentMonth()){selectedMonth=n;v5Refresh();v6SummaryPulse()}}}},{passive:true});
 document.addEventListener("click",e=>{if(!e.target.closest(".v51-monthcol"))document.querySelectorAll(".v51-monthcol.active").forEach(c=>{c.classList.remove("active");c.setAttribute("aria-pressed","false");c.querySelector(".v53-tooltip")?.classList.remove("show")})});
}
setTimeout(v5Init,0);

function v86Modules(){const p=v5GetPrefs()||{};return p.modules||["budget"]}
function v86AllowedTabs(){const m=v86Modules(),p=v5GetPrefs()||{},tabs=[];if(m.includes("networth"))tabs.push("overview");if(m.includes("investments"))tabs.push("portfolio");if(m.includes("compare"))tabs.push("performance","backtest","compare");if(m.includes("simulation"))tabs.push("simulation");if(m.includes("health"))tabs.push("health");if(m.includes("analysis"))tabs.push("analysis");if(p.wealthOptIn&&m.includes("networth"))tabs.push("wealth");return tabs}
function v86Apply(){FinanceInsights.badge(FinanceRecords.list("health").find(row=>row.id==="health:"+currentMonth())?.value.score??null);const m=v86Modules(),p=v5GetPrefs()||{},tabs=v86AllowedTabs();document.querySelectorAll('#v5Nav [data-view="assets"]').forEach(e=>e.hidden=!tabs.length);document.querySelectorAll("[data-v8tab]").forEach(e=>e.hidden=!tabs.includes(e.dataset.v8tab));document.querySelectorAll('#v86Menu input[data-module]').forEach(e=>e.checked=m.includes(e.dataset.module));$("#v86Wealth").checked=!!p.wealthOptIn;$("#v86Wealth").disabled=!m.includes("networth");$("#v86Finance").textContent=m.includes("goals")?"Finans ve hedefler":"Finans";const goal=$("#v7GoalsList")?.closest(".v7-card");if(goal)goal.hidden=!m.includes("goals");if(!tabs.length&&document.body.dataset.view==="assets")v5Show("summary");const active=document.querySelector("[data-v8tab].active")?.dataset.v8tab;if(tabs.length&&!tabs.includes(active))v8OpenTab(tabs[0]);}
function v86Guide(){
 const modules=v86Modules(), dialog=$("#v86Guide"), list=$("#v86GuideTopics");
 const finance=tab=>{v5Show("finance");v7OpenTab(tab);};
 const asset=tab=>{v5Show("assets");document.querySelector('[data-v8tab="'+tab+'"]').click();};
 const steps=[
  ["İlk gelir veya gider","Özette Gelir ya da Harcama düğmesine bas. Tarih, tutar, kategori ve hesabı girip kaydet.","Yeni işlem",()=>$("#fab").click()],
  ["Banka ve nakit hesapları","Hesaplar sekmesinde hesap ekle. Hesap türünü ve varsa başlangıç bakiyesini gir.","Hesapları aç",()=>finance("accounts")],
  ["Aylık bütçe ve harcama limitleri","Ayarlar’dan aylık bütçeyi belirle. Kategori limitleri için Hesaplar’daki kategori bütçelerini kullan.","Aylık bütçeyi aç",()=>$("#settingsBtn").click()],
  ["Banka ekstresi aktarımı","PDF, Excel veya CSV dosyanı seç. Önizlemede yönü, kategoriyi ve olası tekrarları kontrol edip aktar.","Ekstreyi içe aktar",()=>$("#stmtOpen").click()],
  ["Fiş fotoğrafından harcama","Fişi seç ve okut. Ürünleri, hesabı ve fişte yazan toplamı doğrulayıp kaydet.","Fiş tarayıcıyı aç",()=>$("#receiptScanShortcut").click()],
  ["İndirimler ve tasarruf","Önizlemede normal fiyatı, indirimi ve net tutarı karşılaştır. Belirsiz indirimleri eşleştir. Bütçeye net tutar yazılır, fiş tasarrufu işlem notunda görünür.","Fiş tarayıcıyı aç",()=>$("#receiptScanShortcut").click()],
  ["Finansal hedef","Hesaplar’daki Hedefler sekmesinde hedef tutarını ve tarihi gir. Birikim yaptıkça ilerlemeyi güncelle.","Hedefleri aç",()=>finance("goals"),"goals"],
  ["Yatırım ve portföy","Portföy sekmesinde varlık, adet ve maliyet bilgilerini gir. Fiyatları güncelleyerek dağılımı izle.","Portföyü aç",()=>asset("portfolio"),"investments"],
  ["Altın ve dolar bazında servet","Varlıklar’ın genel bakışında TL, USD veya gram altın görünümünü seç.","Servet görünümünü aç",()=>asset("overview"),"networth"],
  ["Backtest ve reel getiri","Backtest’te tarih aralığı, varlıklar ve ağırlıklarla geçmiş senaryoyu hesapla. Performans sekmesinde TÜFE’ye göre reel getiriyi incele.","Backtest’i aç",()=>asset("backtest"),"compare"],
  ["Bulut hesabı ve eşitleme","E-posta adresinle hesap oluştur. Diğer cihazda aynı hesapla giriş yap ve eşitleme durumunu kontrol et.","Bulut hesabını aç",openAuth],
  ["Servet ve hedef simülasyonları","Getiri, enflasyon ve katkı varsayımlarıyla serveti, hedefi veya finansal özgürlüğü hesapla.","Simülasyonu aç",()=>asset("simulation"),"simulation"],
  ["Finansal sağlık","Borç ve likit fon tutarlarını gir. Hesaplama için gerekli geçmiş ve portföy kapsamını kontrol et.","Finansal sağlığı aç",()=>asset("health"),"health"],
  ["Bütçem Finansal Zekâ","Portföy yoğunlaşmasını, tarihli servet değişimini, harcamaları ve hedefleri incele.","Analizi aç",()=>asset("analysis"),"analysis"],
  ["Alışveriş analizi","Onaylanan fişlerden market ve ürün fiyat geçmişini aç. Aynı marka ve birime göre fiyatları karşılaştır.","Alışveriş analizini aç",openShoppingAnalysis],
  ["Borç ve pasif gelir planları","Kredi, kart yükümlülüğü ve pasif gelir planı ekle. Planlar bütçe işlemi oluşturmaz.","Planları aç",FinancePlanningUI.open],
  ["Aylık PDF raporu","Ayı ve bölümleri seç. Yazdır ekranından PDF olarak kaydet.","Raporu aç",openFinanceReport],
  ["İnteraktif yatırım grafikleri","Grafikte fare, dokunma veya ok tuşlarıyla gün seç. Zaman aralığı ve yakınlaştırma yalnızca grafiği değiştirir.","Backtest’i aç",()=>asset("backtest"),"compare"],
  ["Özel varlık ve vadeli mevduat","Varlık eklerken ekonomik türü, portföy kategorisini ve fiyatlandırma yöntemini ayrı seç. Mevduatta oran, stopaj ve vade bilgilerini gir.","Portföyü aç",()=>asset("portfolio"),"investments"],
  ["Özel kategoriler","İşlem eklerken yeni kategori oluştur. Ayarlar’dan renk, simge ve arşiv durumunu düzenle.","Kategori Yönetimini aç",()=>{ $("#settingsBtn").click(); $("#categoryManagerOpen").click(); }],
  ["Yedekleme ve dışa aktarma","Ayarlar’dan JSON yedeği indir. Tablo olarak incelemek için CSV veya Excel dışa aktarmayı kullan.","Yedekleme ayarlarını aç",()=>$("#settingsBtn").click()]
 ];
 list.replaceChildren();
 for(const [title,description,label,action,module] of steps){
  const item=document.createElement("section"),heading=document.createElement("h3");
  const text=document.createElement("p"),button=document.createElement("button");
  const enabled=!module||modules.includes(module);
  heading.textContent=title;text.textContent=description;
  button.type="button";button.className="ghost";
  button.textContent=enabled?label:"Modül ayarlarını aç";
  if(!enabled)text.append(" Bu modül şu anda kapalı.");
  button.onclick=()=>{dialog.close();if(enabled)action();else $("#v86Open").click();};
  item.append(heading,text,button);list.append(item);
 }
 dialog.showModal();
}
function v86Init(){ $("#assetCategoryFilter").onchange=v8Render;CategoryCatalog.setup(); CategoryCatalog.fillLists(); InvestmentAssets.setup(); $("#category").onchange=()=>{if($("#category").value==="__new_category__"){const type=$("#txnType").value;fillCategoryOptions(type);CategoryCatalog.create(type,$("#category"));}}; $("#financePlanOpen").onclick=FinancePlanningUI.open; $("#financeReportOpen").onclick=openFinanceReport; $("#financeShoppingOpen").onclick=openShoppingAnalysis; $("#financeHealthBadge").onclick=()=>{v5Show("assets");v8OpenTab("health");}; $("#summaryGuide").onclick=v86Guide; $("#v86GuideClose").onclick=()=>$("#v86Guide").close(); $("#v86Open").onclick=()=>$("#v86Menu").showModal();$("#v86Close").onclick=()=>$("#v86Menu").close();$("#v86Help").onclick=()=>{$("#v86Menu").close();v86Guide()};$("#v86Finance").onclick=()=>{$("#v86Menu").close();v5Show("finance")};$("#v86Settings").onclick=()=>{$("#v86Menu").close();$("#settingsBtn").click()};$("#v86Menu").querySelectorAll("input").forEach(e=>e.onchange=()=>{const p=v5GetPrefs()||{};p.modules=["budget",...Array.from($("#v86Menu").querySelectorAll("input[data-module]:checked"),x=>x.dataset.module)];p.wealthOptIn=$("#v86Wealth").checked;v5SetPrefs(p);v86Apply()});v86Apply();}

function v87TemplateKey(){return "butcem_templates_"+(bootOwner||(legacyOwner?"guest":"local"))}
function v87MergeRecords(...lists){const m=new Map();for(const list of lists)for(const t of Array.isArray(list)?list:[]){if(!t||typeof t.id!=="string")continue;const old=m.get(t.id);if(!old||String(t.updatedAt||"")>String(old.updatedAt||"")||(String(t.updatedAt||"")===String(old.updatedAt||"")&&t.deleted))m.set(t.id,t)}return [...m.values()]}
function v87Records(){try{return v87MergeRecords(JSON.parse(localStorage.getItem(v87TemplateKey())||"[]"))}catch(e){return []}}
function v87WriteRecords(records){if(!accountMatches())throw Error("Hesap kilitli");localStorage.setItem(v87TemplateKey(),JSON.stringify(records));queueCloudSync()}
function v87ReadTemplates(){return v87Records().filter(t=>!t.deleted).sort((a,b)=>String(b.updatedAt||"").localeCompare(String(a.updatedAt||""))).slice(0,30)}

function v87SaveTemplate(){if($("#txnType").value!=="expense"||$("#category").value===TRANSFER_CAT)return v6Toast("Yalnızca harcama şablonu oluşturulabilir");const amount=Number($("#amount").value),description=$("#description").value.trim();if(!(amount>0)||!description)return v6Toast("Tutar ve açıklama gir");const t={id:crypto.randomUUID(),amount,description,category:$("#category").value,payment:$("#payment").value,cardName:$("#cardName").value.trim()};try{if(v87ReadTemplates().length>=30)return v6Toast("En fazla 30 şablon oluşturabilirsin");t.updatedAt=new Date().toISOString();v87WriteRecords(v87MergeRecords(v87Records(),[t]));v6Toast("Şablon kaydedildi; bağlı hesapta eşitleme bekliyor")}catch(e){v6Toast("Şablon kaydedilemedi")}}
function v87Templates(){const recent=state.transactions.filter(t=>budgetType(t)==="expense"&&t.description&&t.amount>0).sort((a,b)=>String(b.updatedAt||b.date).localeCompare(String(a.updatedAt||a.date)));const seen=new Set(),list=$("#v87TemplateList");list.replaceChildren();const add=(t,saved)=>{const row=document.createElement("div"),b=document.createElement("button");row.className="row";b.type="button";b.className="ghost";b.textContent=t.description+" · "+money(t.amount);b.onclick=()=>{$("#v87TemplateDialog").close();openTxn("expense",{...t,id:"",date:today(),note:""});$("#txnEditId").value="";$("#txnTitle").textContent="Harcama ekle";$("#deleteTxnBtn").style.display="none";$("#duplicateTxnBtn").style.display="none"};row.appendChild(b);if(saved){const del=document.createElement("button");del.type="button";del.className="ghost";del.textContent="Sil";del.onclick=()=>{if(confirm("Şablon silinsin mi? Harcamaların silinmez.")){v87WriteRecords(v87MergeRecords(v87Records(),[{id:t.id,deleted:true,updatedAt:new Date().toISOString()}]));$("#v87TemplateDialog").close();v87Templates()}};row.appendChild(del)}list.appendChild(row)};for(const t of v87ReadTemplates())add(t,true);for(const t of recent){const key=JSON.stringify([t.description,t.category,t.amount,t.cardName]);if(seen.has(key))continue;seen.add(key);add(t,false);if(seen.size>=8)break}if(!list.children.length)list.textContent="Henüz şablon yok.";$("#v87TemplateDialog").showModal()}
