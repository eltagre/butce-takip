"use strict";
const CategoryCatalog=(()=>{
 const kinds=["income","expense","asset"],icons=["budget","wallet","chart","grid","swap","scan"];
 const clean=value=>String(value||"").trim().replace(/\s+/g," ").normalize("NFC");
 const key=value=>clean(value).toLocaleLowerCase("tr-TR");
 const color=value=>/^#[0-9a-f]{6}$/i.test(value||"")?value:"#008b72";
 function merge(...lists){
  const found=new Map();
  for(const row of lists.flat()){
   if(!row||typeof row.id!=="string"||!kinds.includes(row.kind)||!clean(row.name)||!Number.isFinite(Date.parse(row.updatedAt)))continue;
   const prior=found.get(row.id),order=prior?Date.parse(row.updatedAt)-Date.parse(prior.updatedAt):1;
   const latest=order>0||order===0&&(row.archived&&!prior.archived||row.archived===prior.archived&&JSON.stringify(row)>JSON.stringify(prior))?row:prior;
   const aliases=[...new Set([...(Array.isArray(prior?.aliases)?prior.aliases:[]),...(Array.isArray(row.aliases)?row.aliases:[]),prior?.name,row.name]
    .filter(name=>typeof name==="string"&&name!==latest.name))].sort();
   const previousArchive=Date.parse(prior?.archiveAt)||0, incomingArchive=Date.parse(row.archiveAt)||0;
   const archive=previousArchive>incomingArchive?prior:incomingArchive>previousArchive?row:null;
   found.set(row.id,{...latest,aliases,...(archive?{archived:archive.archived,archiveAt:archive.archiveAt}:{})});
  }
  return [...found.values()].sort((a,b)=>a.id.localeCompare(b.id));
 }
 const records=()=>merge(Array.isArray(v7.categoryCatalog)?v7.categoryCatalog:[]);
 function optionsFor(kind){
  const base=kind==="income"?INCOME_CATS:kind==="expense"?state.categories:[];
  const byName=new Map(base.map(name=>[key(name),name]));
  for(const row of records().filter(row=>row.kind===kind)){
   for(const alias of row.aliases)byName.delete(key(alias));
   byName.delete(key(row.name));if(!row.archived)byName.set(key(row.name),row.name);
  }
  return [...byName.values()];
 }
 function resolve(kind,name){
  const token=key(name),rows=records().filter(row=>row.kind===kind);
  return rows.find(row=>key(row.name)===token)||rows.find(row=>row.aliases.some(alias=>key(alias)===token));
 }
 function canonical(kind,name){return resolve(kind,name)?.name||name;}
 function categoryColor(kind,name,fallback){const record=resolve(kind,name);return record?color(record.color):fallback;}
 function applyAliases(){
  for(const tx of state.transactions){
   const next=canonical(tx.type,tx.category);
   if(next!==tx.category){tx.category=next;tx.updatedAt=new Date(Math.max(Date.now(),(Date.parse(tx.updatedAt)||0)+1)).toISOString();}
  }
  for(const item of v7.recurring)item.category=canonical(item.type,item.category);
  const budgets=Object.create(null);
  for(const [name,value] of Object.entries(v7.categoryBudgets||{})){
   const label=canonical("expense",name);
   budgets[label]=Object.hasOwn(budgets,label)?Math.max(budgets[label],Number(value)):Number(value);
  }
  v7.categoryBudgets=budgets;
  const templates=v87Records();let changed=false;
  for(const item of templates){
   const next=canonical("expense",item.category);
   if(next!==item.category){item.category=next;item.updatedAt=new Date(Math.max(Date.now(),(Date.parse(item.updatedAt)||0)+1)).toISOString();changed=true;}
  }
  if(changed)v87WriteRecords(templates);
 }
 function write(kind,name,options={}){
  if(typeof accountMatches==="function"&&!accountMatches()||typeof accountMatches==="undefined"&&bootOwner&&bootOwner!==currentUser?.id)throw Error("Hesap doğrulanmadı.");
  if(document.body.classList.contains("v865-account-locked")||document.body.classList.contains("v870-session-pending"))throw Error("Hesap doğrulanmadı.");
  name=clean(name);
  if(!kinds.includes(kind)||!name||name.length>60||key(name)===key("Hesaplar Arası Transfer"))throw Error("Geçerli bir kategori adı gir.");
  const prior=records().find(row=>row.id===options.id);
  if(records().some(row=>row.kind===kind&&row.id!==prior?.id&&[row.name,...row.aliases].some(label=>key(label)===key(name))))throw Error("Bu kategori adı zaten var.");
  const builtin=kind==="income"?INCOME_CATS:kind==="expense"?state.categories:[];
  if(builtin.some(label=>key(label)===key(name))&&key(prior?.name)!==key(name)&&key(options.adopt)!==key(name))throw Error("Bu kategori adı zaten var.");
  const row={id:prior?.id||crypto.randomUUID(),kind,name,color:color(options.color||prior?.color),
   icon:icons.includes(options.icon)?options.icon:prior?.icon||"budget",archived:options.archived??prior?.archived??false,
   aliases:prior?.aliases||[],updatedAt:new Date(Math.max(Date.now(),(Date.parse(prior?.updatedAt)||0)+1)).toISOString()};
  if(options.archived!==undefined)row.archiveAt=row.updatedAt;
  else if(prior?.archiveAt)row.archiveAt=prior.archiveAt;
  v7.categoryCatalog=merge(records(),[row]);applyAliases();fillLists();v7Save(false);save();v5Refresh();return row;
 }
 function create(kind,select){
  const label=prompt("Yeni kategori adı");if(label===null)return;
  try{const row=write(kind,label);if(kind==="asset")fillAssets(select,row.id);else fillCategoryOptions(kind,row.name);}
  catch(error){v6Toast(error.message);}
 }
 function fillAssets(select,id=""){
  select.replaceChildren(new Option("Varsayılan ekonomik sınıf",""));
  for(const row of records().filter(r=>r.kind==="asset"&&(!r.archived||r.id===id)))select.add(new Option(row.name,row.id));
  select.value=id;
 }
 function fillLists(){
  for(const kind of ["income","expense"]){
   const target=document.querySelector("#customCategories-"+kind);
   if(target)target.replaceChildren(...[...optionsFor(kind),"Hesaplar Arası Transfer"].map(name=>new Option(name,name)));
  }
 }
 function setup(){
  const q=id=>document.getElementById(id),group=q("categoryManagerType"),list=q("categoryManagerList"),name=q("categoryManagerName"),status=q("categoryManagerStatus");
  const c=q("categoryManagerColor"),icon=q("categoryManagerIcon");
  let edit=null;
  function draw(){
   list.replaceChildren();
   const type=group.value;
   for(const row of [...records().filter(r=>r.kind===type),...optionsFor(type).filter(label=>!resolve(type,label)).map(name=>({name}))]){
    const b=document.createElement("button");b.type="button";b.className="ghost";b.textContent=row.name+(row.archived?" · Arşivde":"");
    if(row.color)b.style.borderLeft="4px solid "+color(row.color);
    if(icons.includes(row.icon)){
     const ns="http://www.w3.org/2000/svg",picture=document.createElementNS(ns,"svg"),ref=document.createElementNS(ns,"use");
     picture.setAttribute("aria-hidden","true");ref.setAttribute("href","#icon-"+row.icon);picture.append(ref);b.prepend(picture," ");
    }
    b.onclick=()=>{edit=row;name.value=row.name;c.value=color(row.color);icon.value=row.icon||"budget";name.focus();};
    list.append(b);
   }
  }
  const reset=()=>{edit=null;name.value="";status.textContent="";draw();};
  q("categoryManagerOpen").onclick=()=>{reset();q("categoryManagerDialog").showModal();};
  group.onchange=reset;q("categoryManagerNew").onclick=reset;
  q("categoryManagerSave").onclick=()=>{
   try{if(edit&&!edit.id)edit=write(group.value,edit.name,{adopt:edit.name});write(group.value,name.value,{id:edit?.id,color:c.value,icon:icon.value});reset();status.textContent="Kategori kaydedildi.";}
   catch(error){status.textContent=error.message;}
  };
  q("categoryManagerArchive").onclick=()=>{
   if(!edit){status.textContent="Bir kategori seç.";return;}
   try{write(group.value,edit.name,{id:edit.id,adopt:edit.name,archived:!edit.archived});reset();}
   catch(error){status.textContent=error.message;}
  };
 }
 return {key,color,merge,fillLists,resolve,canonical,categoryColor,applyAliases,create,fillAssets,optionsFor,records,setup};
})();
if(typeof module!=="undefined")module.exports=CategoryCatalog;
