"use strict";

const receiptFold = value => String(value).toLocaleUpperCase("tr-TR").normalize("NFD")
 .replace(/\p{Diacritic}/gu,"").replace(/ı/g,"I").replace(/[^\p{L}\p{N}]+/gu," ").trim();
const receiptMoney = /(?<![\d.,])[-+−]?\s*(?:\d{1,3}(?:[. ]\d{3})+|\d{1,8})[,.]\s*\d{2}(?!\d)\s*-?/g;

function receiptCents(value) {
 const text=String(value).trim().replace(/[−–]/g,"-").replace(/\s/g,"");
 const sign=text.startsWith("-")||text.endsWith("-")?-1:1;
 const clean=text.replace(/^[+-]|-$/g,"");
 const parts=/^(\d{1,8}|\d{1,3}(?:\.\d{3})+)(?:[,.](\d{1,2}))?$/.exec(clean);
 if(!parts)return null;
 const cents=Number(parts[1].replaceAll(".",""))*100+Number((parts[2]||"").padEnd(2,"0"));
 return Number.isSafeInteger(cents)?sign*cents:null;
}

const receiptStores=[
 [/^(?:\d+\s+)?(?:MMM? )?MIGROS(?: JET)?\b/,"Migros"],[/^B I M\b|^BIM\b/,"BİM"],
 [/^A\s*101\b/,"A101"],[/^SOK\b/,"ŞOK"],[/^CARREFOUR\s*SA\b/,"CarrefourSA"],
 [/^FILE\b/,"FİLE"],[/^TARIM KREDI\b/,"Tarım Kredi"],[/^HAKMAR\b/,"Hakmar"],
 [/^METRO\b/,"Metro"],[/^ONUR\b/,"Onur"]
];
const receiptDiscount=/\b(?:INDIRIM\w*|ISKONTO\w*|KUPON\w*|KAMPANYA\w*|MONEY|BONUS|CLUB|SADAKAT|PROMOSYON\w*|COKLU|BEDAVA|AL \d+ ODE|TASARRUF\w*)\b/;
const receiptMeta=/^(?:TOP\s*KDV|KDV|ARA\s+TOP(?:LAM)?|NAKIT|KREDI|BANKA|BANKKART|KART(?:LA)?(?: ODEME)?|PARA USTU|POS|VISA|MASTERCARD|TEMASSIZ|ODEME|TARIH|SAAT|FIS|FATURA|BELGE|MERSIS|VKN|VERGI DAIRESI|TEL|ADRES|Z NO|EKU|TESEKKUR|SUBE|BARKOD)\b/;
const receiptSavings=/^(?:(?:GENEL|TOP|TOPLAM|KAMPANYA) )?(?:INDIRIM|ISKONTO|TASARRUF)(?:LER|INIZ|INIZI)?(?: TOPLAMI| TOPLAM| TUTARI)?$/;

function parseReceipt(text, category=()=>"Market") {
 const products=[], discounts=[], totals=[], savings=[], issues=[];
 let store="", date="", pendingName="", quantityLine=null, finished=false, columnHeader=false, repaired=false;
 const product=(name,gross,quantity=1,unit="adet",unitPrice=null,discount=0,code="")=>{
  const cleaned=name.replace(/^\s*(\d{6,14})\s+/,"").trim();
  products.push({id:products.length+1,name:cleaned,category:category(cleaned),quantity,unit,unitPrice,
   gross,discount,repaired,code:code||(/^\s*(\d{6,14})\s+/.exec(name)?.[1]||"")});
 };
 function applyQuantity(nextGross){
  if(!quantityLine)return null;
  const detail=quantityLine;
  quantityLine=null;
  const previous=products.at(-1);
  const matchesGross = amount => amount === detail.gross || (detail.multiplier && amount === detail.unitPrice);
  const previousMatches=previous&&previous.quantity===1&&(matchesGross(previous.gross)||(detail.gross===null&&nextGross===undefined));
  const nextMatches=matchesGross(nextGross)||(detail.gross===null&&Number.isSafeInteger(nextGross)&&!previousMatches);
  if(previousMatches&&!nextMatches){
   const {quantity,unit,unitPrice}=detail;
   Object.assign(previous,{quantity,unit,unitPrice:unitPrice??previous.gross/quantity,gross:detail.gross??previous.gross,repaired:previous.repaired||detail.repaired});
   if(detail.grossOptions)previous.grossOptions=detail.grossOptions;
   return null;
  }
  if(nextMatches&&!previousMatches)return detail;
  issues.push("Bir miktar satırının hangi ürüne ait olduğunu kontrol et.");
  return null;
 }
 const quantityPattern=/(?:^|\s)(\d+(?:[,.]\d{1,3})?)\s*(kg|gr|g|litre|lt|l|ad(?:et)?)?\s*(?:([x×*])\s*|(?<=\b(?:kg|gr|g|litre|lt|l|ad|adet))(?=\s|$))/i;
  for(const [index, raw] of text.split(/\r?\n/).entries()){
  const original=raw.trim().replace(/[−–]/g,"-");
  const line=original.replace(/(?<![\p{L}\d])[0-9OoIl]+(?:\s*[,.]\s*[0-9OoIl]{2,3})+(?![\p{L}\d])/gu,
   token=>token.replace(/[Oo]/g,"0").replace(/[Il]/g,"1"));
  repaired=line!==original;
  const label=receiptFold(line);
  if(repaired)issues.push("OCR rakam düzeltmesini kontrol et: "+original);
  if(!line)continue;
  const foundStore=receiptStores.find(([pattern])=>pattern.test(label));
  if(!store&&foundStore&&index<12){store=foundStore[1];continue;}
  const dm=/^(?:TAR[İI]H\s*[:.]?\s*)?(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?=\s|$)/i.exec(line);
  if(dm){
   const iso=[dm[3],dm[2].padStart(2,"0"),dm[1].padStart(2,"0")].join("-");
   const stamp=Date.parse(iso);
   if(Number.isFinite(stamp)&&new Date(stamp).toISOString().slice(0,10)===iso)date||=iso;
   pendingName="";continue;
  }
  if(/NORMAL FIYAT.*INDIRIM.*NET FIYAT/.test(label)){columnHeader=true;continue;}
  if(columnHeader){
   const columns=line.replace(/^\|\s*|\s*\|$/g,"").split(/\s*\|\s*|\t+/);
   if(columns.length===4&&/\p{L}/u.test(columns[0])){
    const [name,...amounts]=columns;
    const [gross,discount,net]=amounts.map(value=>receiptCents(value.replace(/\s*(?:TL|TRY|₺)\s*$/i,"")));
    if([gross,discount,net].every(Number.isSafeInteger)&&gross>=0&&discount>=0&&net>=0&&gross-discount===net){
     if(/^(?:GENEL )?TOPLAM$/.test(receiptFold(name))){totals.push({rank:2,cents:net});savings.push(discount);finished=true;}
     else if(!finished&&gross>0)product(name,gross,1,"adet",gross,discount);
    }else issues.push("Normal fiyat, indirim ve net fiyat sütunları uyuşmuyor.");
    pendingName="";continue;
   }
  }
  const values=[...line.matchAll(receiptMoney)];
  if(!values.length){
   const whole=/(?<=\s|\*)\d{1,8}(?=\s*(?:TL|TRY|₺)$)/i.exec(line);
   if(whole)values.push(whole);
  }
  const last=values.at(-1);
  const suffix=last?line.slice(last.index+last[0].length).trim():"";
  const hasAmount=!!last&&/^(?:TL|TRY|₺|[ABCD]|[%]\d{1,2}|(?:TL\s*)?\/\s*(?:AD|ADET|KG|LT|L))?$/i.test(suffix);
  const cents=hasAmount?receiptCents(last[0]):null;
  const prefix=hasAmount?line.slice(0,last.index).replace(/[\s:₺*|]+$/,"").replace(/\s*%\s*\d{1,2}\s*$/,"").trim():line;
  const head=receiptFold(prefix);
  const rank=/^(?:ODENECEK(?: TUTAR)?|GENEL TOPLAM|TOPLAM TUTAR|NET TOPLAM)$/.test(head)?2:/^(?:TOPLAM|TOP|TUTAR)$/.test(head)?1:0;
  if(rank){
   applyQuantity();
   if(cents!==null&&cents>=0){totals.push({rank,cents});finished=true;}
   pendingName="";continue;
  }
  const isSavings=(receiptSavings.test(head)||/^TOPLAM SEPET INDIRIMI$/.test(head))&&(finished||/^(?:TOPLAM|GENEL|TOP)\b|\bTOPLAMI\b|\bTASARRUF/.test(head));
  if(isSavings&&cents!==null){savings.push(Math.abs(cents));continue;}
  if((receiptMeta.test(head)&&!(receiptDiscount.test(head)&&/^(?:KART|KREDI KARTI|BANKA KARTI)\s/.test(head)))||/^(?:TOPLAM|TOP) KDV\b/.test(head)){
   pendingName="";continue;
  }
  if(cents!==null&&(cents<0||receiptDiscount.test(head))&&(!finished||receiptDiscount.test(head))){
   if(quantityLine&&products.at(-1)?.gross===quantityLine.gross)applyQuantity();
   if(cents!==0){
    const basket=/\b(?:SEPET|FIS GENELI|FIS GENELINDE|ALISVERIS INDIRIMI)\b/.test(head);
    const perUnit=/\b(?:BIRIM|(?:ADET|KG|LITRE) BASI(?:NA)?)\b/.test(head)||/\/\s*(?:AD|ADET|KG|LT|L)\b/i.test(line);
    discounts.push({id:"d"+index,label:prefix||"Fişteki eksi satır",cents:Math.abs(cents),
     position:products.length,...(basket?{target:"receipt",basket:true}:{}),perUnit});
   }
   pendingName="";continue;
  }
  if(finished)continue;
  const quantity=quantityPattern.exec(line);
  if(quantity){
   let count=Number(quantity[1].replace(",","."));
   let unit=(quantity[2]||"adet").toLowerCase().replace(/^ad$/,"adet").replace(/^litre$/,"l");
   const multiplier=Boolean(quantity[3]);
   const tail=line.slice(quantity.index+quantity[0].length).trim();
   const rates=[...tail.matchAll(receiptMoney)].map(value=>receiptCents(value[0]));
   const whole=/^\d{1,8}(?=\s*(?:TL|TRY|₺)?\s*$)/i.exec(tail);
   if(!rates.length&&whole)rates.push(receiptCents(whole[0]));
   const headName=line.slice(0,quantity.index).trim();
   const tailName=tail.replace(receiptMoney,"").replace(/(?:\b(?:TL|TRY|KG|LT|L|ADET)\b|₺|[%*=:|\/]|\d+)/gi," ").trim();
   const name=[pendingName,headName||tailName].filter(Boolean).join(" ");
   if(/^(?:g|gr)$/.test(unit)&&/\/\s*kg\b/i.test(tail)){count/=1000;unit="kg";}
   if(multiplier&&rates.length){
    const [unitPrice,extended]=rates;
    const gross=Math.round(count*unitPrice);
    if(name){
     applyQuantity();
     product(name,extended??gross,count,unit,unitPrice);
     if(extended!==undefined&&extended!==gross){
      products.at(-1).grossOptions=[gross];
      issues.push("Miktar × birim fiyat, satır tutarından farklı: "+name);
     }
     pendingName="";
    }else{
     applyQuantity();
     quantityLine={quantity:count,unit,unitPrice,gross:extended??gross,multiplier,repaired};
     if(extended!==undefined&&extended!==gross)quantityLine.grossOptions=[gross];
    }
    continue;
   }
   if(!multiplier&&name&&rates.length){
    applyQuantity();
    const [price,extended]=rates;
    product(name,extended??price,count,unit,extended===undefined?price/count:price);
    const candidate=Math.round(count*price);
    if(candidate!==(extended??price)){
     products.at(-1).grossOptions=[candidate];
     issues.push("Birim fiyat ile satır tutarını kontrol et: "+name);
    }
    pendingName="";continue;
   }
   if(!multiplier&&!name&&!rates.length){
    applyQuantity();
    quantityLine={quantity:count,unit,unitPrice:null,gross:null,multiplier:false,repaired};
    continue;
   }
  }
   if(columnHeader&&values.length===3&&hasAmount){
   const [gross,discount,net]=values.map(v=>Math.abs(receiptCents(v[0])));
   const name=line.slice(0,values[0].index).replace(/[\s|]+$/,"");
   if(name&&gross-discount===net){product(name,gross,1,"adet",gross,discount);pendingName="";continue;}
   issues.push("Normal fiyat, indirim ve net fiyat sütunları uyuşmuyor.");
  }
  if(cents!==null&&cents>0&&(prefix||pendingName)){
   const name=[pendingName,prefix].filter(Boolean).join(" ");
   if(/\p{L}/u.test(name)){
    const detail=applyQuantity(cents);
    product(name,detail?.gross??cents,detail?.quantity,detail?.unit,detail?.unitPrice??(detail?cents/detail.quantity:cents));
    if(detail?.grossOptions)products.at(-1).grossOptions=detail.grossOptions;
    if(detail?.repaired)products.at(-1).repaired=true;
    pendingName="";continue;
   }
  }
  if(cents===null&&!receiptDiscount.test(head)&&/\p{L}/u.test(line)&&line.length<75)pendingName=[pendingName,line].filter(Boolean).slice(-2).join(" ");
 }
 for(const discount of discounts){
  if(discount.basket)continue;
  const label=receiptFold(discount.label);
  const explicit=products.filter(p=>receiptFold(p.name).length>=2&&(" "+label+" ").includes(" "+receiptFold(p.name)+" ")
   || p.code&&label.split(" ").includes(p.code));
  const target=explicit.length===1?explicit[0]:explicit.length===0&&/^(?:URUN |BIRIM |ADET BASI |ADET BASINA )?(?:INDIRIM|ISKONTO)(?: |$)/.test(label)?products[discount.position-1]:null;
  if(target&&target.id<=discount.position){
   const amount=Math.round(discount.cents*(discount.perUnit?target.quantity:1));
   if(Math.max(target.gross,...(target.grossOptions||[]))-target.discount>=amount){
    target.discount+=amount;discount.productId=target.id;
    if(discount.perUnit)target.perUnitDiscount=(target.perUnitDiscount||0)+discount.cents;
   }
  }
 }
 const highest=totals.reduce((rank,total)=>Math.max(rank,total.rank),0);
 const payable=[...new Set(totals.filter(t=>t.rank===highest).map(t=>t.cents))];
 if(payable.length>1)issues.push("Fişte farklı ödenecek tutarlar okundu.");
 applyQuantity();
 const total=payable.length===1?payable[0]:null;
 const printedDiscount=savings.length&&new Set(savings).size===1?savings[0]:null;
 const suggestions=receiptSuggestions(products,discounts,total,printedDiscount);
 return {store,date,products,discounts,total,printedDiscount,issues:[...new Set(issues)],suggestions};
}

function receiptSuggestions(products,discounts,total,printedDiscount){
 if(!Number.isSafeInteger(total)||!products.length)return [];
 const basket=discounts.filter(d=>d.basket);
 const scenarios=[discounts];
 if(basket.length){
  const unique=new Set();
  scenarios.push(discounts.map(d=>{
   if(!d.basket)return d;
   const key=receiptFold(d.label)+":"+d.cents;
   if(unique.has(key))return {...d,target:"ignore"};
   unique.add(key);return d;
  }));
  scenarios.push(discounts.map(d=>d.basket?{...d,target:"ignore"}:d));
 }
 let states=new Map([[0,[[]]]]);
 for(const product of products){
  const options=[product,...(product.grossOptions||[]).filter(gross=>gross!==product.gross).map(gross=>({...product,gross,
   unitPrice:Number.isFinite(product.unitPrice)&&Math.round(product.unitPrice*product.quantity)===gross?product.unitPrice:gross/product.quantity}))];
  const next=new Map();
  for(const [subtotal,lists] of states)for(const row of options){
   if(row.gross<row.discount)continue;
   const key=subtotal+row.gross-row.discount;
   const paths=next.get(key)||[];
   for(const list of lists)if(paths.length<6)paths.push([...list,row]);
   next.set(key,paths);
   if(next.size>2500)return [];
  }
  states=next;
 }
 const matches=new Map();
 for(const adjustments of scenarios){
  const expected=total+adjustments.filter(d=>d.target==="receipt").reduce((sum,d)=>sum+d.cents,0);
  for(const rows of states.get(expected)||[]){
   const summary=receiptSummary(rows,adjustments,total);
   if(!summary.valid||(printedDiscount!==null&&summary.discount!==printedDiscount))continue;
   const key=JSON.stringify([rows.map(row=>row.gross),adjustments.map(d=>d.target)]);
   matches.set(key,{products:rows,discounts:adjustments});
  }
 }
 const baseline=JSON.stringify([products.map(row=>row.gross),discounts.map(d=>d.target)]);
 return matches.size===1&&matches.has(baseline)?[]:[...matches.values()];
}

function receiptSummary(products, discounts, total) {
 const rows=products.map(p=>({...p,net:p.gross-p.discount}));
 const unresolved=[];
 for(const discount of discounts){
  if(discount.productId||discount.target==="ignore")continue;
  const selected=rows.find(p=>String(p.id)===discount.target);
  const selectedAmount=selected&&Math.round(discount.cents*(discount.perUnit?selected.quantity:1));
  if(selected&&selected.net>=selectedAmount){selected.discount+=selectedAmount;selected.net-=selectedAmount;continue;}
  if(discount.target==="receipt"){
   const available=rows.reduce((sum,p)=>sum+Math.max(0,p.net),0);
   if(available>=discount.cents&&available>0){
    // Cumulative rounding keeps the final cent and preserves each product's available basis.
    let base=0, allocated=0;
    for(const row of rows){
     base+=Math.max(0,row.net);
     const share=Number(BigInt(base)*BigInt(discount.cents)/BigInt(available))-allocated;
     row.net-=share;row.discount+=share;allocated+=share;
    }
    continue;
   }
  }
  unresolved.push(discount);
 }
 const gross=rows.reduce((sum,p)=>sum+p.gross,0),net=rows.reduce((sum,p)=>sum+p.net,0);
 const valid=rows.length>0&&rows.every(p=>p.name.trim()&&Number.isSafeInteger(p.gross)&&Number.isSafeInteger(p.discount)&&
  p.gross>0&&p.discount>=0&&p.net>=0&&Number.isFinite(p.quantity)&&p.quantity>0)&&!unresolved.length&&
  Number.isSafeInteger(total)&&total>0&&net===total;
 return {rows,gross,net,discount:gross-net,percent:gross?100*(gross-net)/gross:0,unresolved,valid};
}

if(typeof module!=="undefined")module.exports={receiptCents,parseReceipt,receiptSummary};
