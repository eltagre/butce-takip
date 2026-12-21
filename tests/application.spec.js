const {test,expect}=require("@playwright/test");
const prefs={modules:["budget","investments","networth","compare","goals"],startView:"summary",theme:"light"};
const nav=view=>'#v5Nav [data-view="'+view+'"]';

test.beforeEach(async({page})=>{
 await page.addInitScript(value=>{
  if(!localStorage.getItem("butcem_v5_preferences"))localStorage.setItem("butcem_v5_preferences",JSON.stringify(value));
 },prefs);
});

test("receipt validates discounts and saves exactly 173.50 TL",async({page})=>{
 const errors=[];
 page.on("pageerror",error=>errors.push(error.message));
 await page.goto("./");
 await page.locator("#receiptScanShortcut").click();
 await page.locator("#receiptTextPanel summary").click();
 const date=await page.evaluate(()=>today().split("-").reverse().join("."));
 await page.locator("#receiptText").fill("MİGROS\n"+date+"\nFinish Quantum 259,00\nFinish Quantum Kart İndirimi 149,00\nArko 104,50\nKUPON 54,50\nOzmo 13,50\nTOPLAM 173,50");
 await page.locator("#receiptParse").click();
 await page.locator("#receiptAccount").fill("Nakit");
 await expect(page.locator("#receiptCommit")).toBeDisabled();
 await page.locator("#receiptDiscounts select").selectOption("2");
 await expect(page.locator("#receiptGross")).toContainText("377,00");
 await expect(page.locator("#receiptSaved")).toContainText("203,50");
 await expect(page.locator("#receiptNet")).toContainText("173,50");
 await expect(page.locator("#receiptPercent")).toContainText("54");
 await expect(page.locator("#receiptRows .receipt-original").first()).toHaveCSS("text-decoration-line","line-through");
 await page.locator("#receiptTotal").fill("173.51");
 await expect(page.locator("#receiptCommit")).toBeDisabled();
 await page.locator("#receiptTotal").fill("173.50");
 await expect(page.locator("#receiptCommit")).toBeEnabled();
 page.once("dialog",dialog=>dialog.accept());
 await page.locator("#receiptCommit").click();
 await page.reload();
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("butcem_v1")).transactions);
 expect(saved.map(tx=>tx.amount)).toEqual([110,50,13.5]);
 expect(saved[0].note).toContain("203,50");
 await page.locator(nav("transactions")).click();
 await expect(page.locator("#transactions")).toContainText("Finish Quantum");
 expect(errors).toEqual([]);
});

test("image preview rotates, rectifies and sends selected treatment to OCR",async({page})=>{
 await page.addInitScript(()=>{
  window.Tesseract={
   PSM:{SINGLE_BLOCK:"6"},
   createWorker:async()=>{
    return {
     setParameters:async params=>{window.testOcrParams??=params;},
     recognize:async canvas=>{
      window.testOcrSize??=[canvas.width,canvas.height];
      return {data:{text:"A101\n26.11.2026\nSÜT 20,00\nTOPLAM 20,00",confidence:62}};
     },
     terminate:async()=>{}
    };
   }
  };
 });
 await page.goto("./");
 await page.locator("#receiptScanShortcut").click();
 const png=await page.evaluate(()=>{
  const canvas=document.createElement("canvas");canvas.width=300;canvas.height=150;
  const ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,300,150);
  ctx.fillStyle="#333";ctx.font="24px sans-serif";ctx.fillText("A101 20,00",60,80);
  return canvas.toDataURL().split(",")[1];
 });
 await page.locator("#receiptFile").setInputFiles({name:"fis.png",mimeType:"image/png",buffer:Buffer.from(png,"base64")});
 const preview=page.locator("#receiptPreview");
 await expect(preview).toBeVisible();
 await page.locator("#receiptRotate").click();
 await expect(preview).toHaveJSProperty("width",150);
 await page.locator("#receiptPerspective").click();
 const box=await preview.boundingBox();
 for(const [x,y] of [[.1,.1],[.9,.12],[.85,.95],[.15,.9]])await preview.click({position:{x:box.width*x,y:box.height*y}});
 await page.locator("#receiptMode").selectOption("shadow");
 await page.locator("#receiptScan").click();
 await expect(page.locator("#receiptStore")).toHaveValue("A101");
 expect(await page.evaluate(()=>window.testOcrSize[0])).toBeLessThan(150);
 expect(await page.evaluate(()=>window.testOcrParams.tessedit_pageseg_mode)).toBe("6");
 await page.locator("#receiptAccount").fill("Nakit");
 await expect(page.locator("#receiptReviewText")).toContainText("düşük güvenle");
 await expect(page.locator("#receiptCommit")).toBeDisabled();
 await page.locator("#receiptReviewConfirm").check();
 await expect(page.locator("#receiptCommit")).toBeEnabled();
});

test("navigation, accessible charts, themes and module preferences",async({page})=>{
 await page.goto("./");
 await expect(page.locator(nav("summary"))).toHaveAttribute("aria-current","page");
 const month=page.locator("#v51Chart .v51-monthcol").first();
 await month.focus();
 await expect(month).toHaveAttribute("aria-pressed","true");
 await month.press("Escape");
 await expect(month).toHaveAttribute("aria-pressed","false");
 await page.locator("#v5Theme").click();
 await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
 const wide=await page.evaluate(()=>innerWidth>=980);
 await expect(page.locator("#v5Nav")).toHaveCSS(wide?"top":"bottom","0px");
 await page.locator(nav("budget")).click();
 await expect(page.locator(nav("budget"))).toHaveAttribute("aria-current","page");
 await page.locator(nav("finance")).click();
 await expect(page.locator("#v7Finance")).toBeVisible();
 await page.locator(nav("assets")).click();
 await expect(page.locator("#v6Assets")).toBeVisible();
 await page.locator('[data-v8tab="portfolio"]').click();
 await expect(page.locator("#v8PortfolioPanel")).toBeVisible();
 await (wide?page.locator("#desktopModules"):page.locator("#v86Open")).click();
 const menu=page.locator("#v86Menu");
 for(const value of ["investments","networth","compare"])await menu.locator('input[data-module="'+value+'"]').uncheck();
 await page.locator("#v86Close").click();
 await expect(page.locator(nav("assets"))).toBeHidden();
 await page.reload();
 await expect(page.locator(nav("assets"))).toBeHidden();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(
  await page.evaluate(()=>Math.ceil(visualViewport.width)));
});

test("offline cache includes receipts, image processing and the versioned design",async({page,context})=>{
 await page.goto("./");
 await page.evaluate(()=>navigator.serviceWorker.ready);
 await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 await context.setOffline(true);
 await page.reload();
 await expect(page.locator("#v5Summary")).toBeVisible();
 await page.locator("#receiptScanShortcut").click();
 await expect(page.locator("#receiptDialog")).toBeVisible();
 expect(await page.evaluate(()=>[typeof parseReceipt,typeof enhanceReceipt])).toEqual(["function","function"]);
});

test("existing budget and portfolio calculations retain their results",async({page})=>{
 await page.addInitScript(()=>{
  const month=new Date().toISOString().slice(0,7);
  localStorage.setItem("butcem_v1",JSON.stringify({
   monthlyBudget:1500,
   transactions:[
    {id:"i",date:month+"-01",type:"income",amount:2500,category:"Maaş"},
    {id:"e",date:month+"-02",type:"expense",amount:450.5,category:"Market"}
   ]
  }));
  localStorage.setItem("butcem_v8_prices",JSON.stringify({
   ABC:[["2025-01-02",100],["2025-02-03",120]],
   DEF:[["2025-01-02",50],["2025-02-03",60]]
  }));
 });
 await page.goto("./");
 await expect(page.locator("#v5Income")).toContainText("2.500,00");
 await expect(page.locator("#v5Expense")).toContainText("450,50");
 await expect(page.locator("#v5MainValue")).toContainText("1.049,50");
 const result=await page.evaluate(()=>v8Backtest([{symbol:"ABC",weight:60},{symbol:"DEF",weight:40}],
  "2025-01-01","2025-02-03",1000,100,"monthly","monthly"));
 expect(result.invested).toBe(1100);
 expect(result.final).toBeCloseTo(1300);
});

test("summary privacy and guide work with disabled modules and dark theme",async({page})=>{
 await page.goto("./");
 const guide=page.locator("#summaryGuide"),cloud=page.locator("#summaryCloud");
 await expect(guide).toBeVisible();
 expect((await guide.boundingBox()).x).toBeLessThan((await cloud.boundingBox()).x);
 await page.locator("#v5Theme").click();
 await cloud.click();
 const auth=page.locator("#authDialog"), details=page.locator("#authPrivacyDetails");
 await expect(auth.getByText("Verilerim güvende mi?")).toBeVisible();
 await expect(details).toHaveJSProperty("open",false);
 await details.locator("summary").click();
 await expect(details.getByText(/fiş fotoğrafı buluta yüklenmez/)).toBeVisible();
 await expect(details.getByText(/şifreleme koruması sağlamaz/)).toBeVisible();
 await page.locator("#authCancel").click();
 await guide.click();
 const topics=page.locator("#v86GuideTopics");
 await expect(topics.locator("section")).toHaveCount(21);
 await topics.getByRole("button",{name:"Ekstreyi içe aktar"}).click();
 await expect(page.locator("#stmtDialog")).toBeVisible();
 await page.locator("#stmtClose").click();
 await guide.click();
 await topics.getByRole("button",{name:"Hedefleri aç"}).click();
 await expect(page.locator("#v7GoalsPanel")).toBeVisible();
 await page.evaluate(()=>{const prefs=v5GetPrefs();prefs.modules=["budget"];v5SetPrefs(prefs);v86Apply();});
 await page.locator('#v5Nav [data-view="summary"]').click();
 await guide.click();
 const portfolio=topics.locator("section").filter({hasText:"Yatırım ve portföy"});
 await expect(portfolio).toContainText("Bu modül şu anda kapalı.");
 await portfolio.getByRole("button",{name:"Modül ayarlarını aç"}).click();
 await expect(page.locator("#v86Menu")).toBeVisible();
 await expect(page.locator('#v86Menu input[data-module="investments"]')).not.toBeChecked();
});

test("account-bound local records stay locked without matching session",async({page})=>{
 await page.addInitScript(()=>{
  localStorage.setItem("butcem_local_owner_v1","test-owner");
  localStorage.setItem("butcem_v1",JSON.stringify({monthlyBudget:1234,transactions:[]}));
 });
 await page.goto("./");
 await expect(page.locator("body")).toHaveClass(/v865-account-locked/);
 await expect(page.locator("#authDialog")).toBeVisible();
 await expect(page.locator("#v5Summary")).toBeHidden();
 await page.locator("#authPrivacyDetails summary").click();
 await expect(page.locator("#authPrivacyDetails")).toHaveJSProperty("open",true);
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("butcem_account:test-owner:butcem_v1")).monthlyBudget)).toBe(1234);
});

test("two signed-in accounts and guest keep separate ledgers on one browser",async({page})=>{
 await page.addInitScript(()=>{
  if(!sessionStorage.getItem("isolation-fixture")){
   localStorage.setItem("butcem_local_owner_v1","alice");
   localStorage.setItem("butcem_v1",JSON.stringify({monthlyBudget:1234,transactions:[]}));
   localStorage.setItem("butcem_account:bob:butcem_v1",JSON.stringify({monthlyBudget:523,transactions:[]}));
   const settings=JSON.stringify({modules:["budget"],startView:"summary",theme:"light"});
   for(const prefix of ["butcem_account:alice:","butcem_account:bob:","butcem_guest:"])
    localStorage.setItem(prefix+"butcem_v5_preferences",settings);
   sessionStorage.setItem("isolation-fixture","1");
  }
  const user=()=>{const id=sessionStorage.getItem("fake-user");return id?{id,email:id+"@example.test"}:null;};
  const session=()=>user()?{user:user()}:null;
  const client={createClient:()=>({auth:{
   onAuthStateChange:()=>{},getSession:async()=>({data:{session:session()}}),
   signInWithPassword:async({email})=>{sessionStorage.setItem("fake-user",email.split("@")[0]);return {data:{user:user()}};},
   signOut:async()=>{sessionStorage.removeItem("fake-user");return {};}
  },from:()=>({select:()=>{const query={eq:()=>query,order:()=>query,limit:()=>Promise.resolve({error:{code:"PGRST205"}}),maybeSingle:()=>Promise.resolve({data:null})};return query;}})})};
  Object.defineProperty(window,"supabase",{get:()=>client,set(){}});
 });
 await page.goto("./");
 const login=async email=>{
  await page.locator("#authEmail").fill(email+"@example.test");
  await page.locator("#authPassword").fill("test-password");
  await page.locator("#signInBtn").click();
  await expect.poll(()=>page.evaluate(()=>typeof bootOwner==="undefined"?null:[bootOwner,state.monthlyBudget])).toEqual([email,email==="alice"?1234:523]);
 };
 await login("bob");
 await page.locator("#v6SummaryCloud").click();
 await page.locator("#signOutBtn").click();
 await expect.poll(()=>page.evaluate(()=>typeof bootOwner==="undefined"?null:[bootOwner,state.monthlyBudget])).toEqual(["",0]);
 await page.locator("#v6SummaryCloud").click();
 await login("alice");
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("butcem_v1")).monthlyBudget)).toBe(1234);
});

test("V9 activation removes obsolete Bütçem shell without clearing unrelated caches or ledger",async({page})=>{
 await page.route("**/upgrade-probe",route=>route.fulfill({contentType:"text/html",body:"<!doctype html><title>Cache fixture</title>"}));
 await page.goto("./upgrade-probe");
 const old=await page.evaluate(async()=>{
  const scope=new URL("./",location.href).href;
  const key="butcem-shell:"+scope+":9.0.6";
  await caches.open(key);
  await caches.open("unrelated-test-cache");
  localStorage.setItem("butcem_v1",JSON.stringify({monthlyBudget:1234,transactions:[]}));
  return key;
 });
 await page.goto("./");
 await page.evaluate(()=>navigator.serviceWorker.ready);
 await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 const names=await page.evaluate(()=>caches.keys());
 expect(names).not.toContain(old);
 expect(names).toContain("unrelated-test-cache");
 expect(names.some(name=>name.endsWith(":9.0.8"))).toBe(true);
 expect(await page.evaluate(()=>state.monthlyBudget)).toBe(1234);
});

test("Backtest and Alternative Universe share exact values and accessible axes",async({page})=>{
 await page.goto("./");
 await page.evaluate(()=>{
  v8.btRows=[{symbol:"GRAM",weight:100}];
  v8.compare=[{name:"Gram Altın",symbol:"GRAM"},{name:"Dolar",symbol:"USD"}];
  v8Prices={GRAM:[["2025-01-31",100],["2025-02-03",110],["2025-02-04",121]],
   USD:[["2025-01-31",20],["2025-02-03",22],["2025-02-04",23]]};
  const prefs=v5GetPrefs();prefs.modules.push("compare");v5SetPrefs(prefs);v86Apply();v5Show("assets");v8OpenTab("backtest");
 });
 await page.locator("#v8BtStart").fill("2025-01-31");
 await page.locator("#v8BtEnd").fill("2025-02-04");
 await page.locator("#v8BtContribution").fill("10000");
 await page.locator("#v8BtFrequency").selectOption("monthly");
 await page.locator("#investmentManualTry").check();
 await page.locator("#v8RunBacktest").click();
 await expect(page.locator("#v8BtStats")).toContainText("132.000,00");
 const plot=page.locator("#v8BtChart svg");
 await plot.focus();await plot.press("Home");
 await expect(page.locator("#v8BtChart [data-axis=date]")).toHaveText("31/01/2025");
 await expect(page.locator("#v8BtChart [data-axis=value]")).toHaveText("100.000 TL");
 await expect(page.locator("#v8BtChart [data-crosshair]")).toHaveCount(2);
 await plot.press("End");
 await expect(page.locator("#v8BtChart .investment-tooltip")).toContainText("Anapara 110.000 TL");
 await page.locator('[data-v8tab="compare"]').click();
 await page.locator("#v8RunCompare").click();
 await expect(page.locator("#v8CompareTable tbody tr").first()).toContainText("132.000,00");
 await expect(page.locator("#v8CompareChart .investment-tooltip")).toContainText("Dolar");
 await page.locator("#v8CompareChart").getByRole("button",{name:"Dolar · eksen"}).click();
 await expect(page.locator("#v8CompareChart [data-axis=value]")).toHaveText("125.454,55 TL");
});

test("custom categories persist, rename and archive without erasing history",async({page})=>{
 await page.goto("./");
 await page.locator("#v85QuickIncome").click();
 page.once("dialog",dialog=>dialog.accept("  Staj   Geliri  "));
 await page.locator("#category").selectOption("__new_category__");
 await expect(page.locator("#category")).toHaveValue("Staj Geliri");
 await page.locator("#amount").fill("1250");
 await page.locator("#txnForm").getByRole("button",{name:"Kaydet"}).click();
 await page.reload();
 expect(await page.evaluate(()=>state.transactions[0].category)).toBe("Staj Geliri");
 await page.locator("#v6SummarySettings").click();
 await page.locator("#categoryManagerOpen").click();
 await page.locator("#categoryManagerType").selectOption("income");
 await page.locator("#categoryManagerList").getByRole("button",{name:"Staj Geliri"}).click();
 await page.locator("#categoryManagerName").fill("Staj Ödemesi");
 await page.locator("#categoryManagerSave").click();
 expect(await page.evaluate(()=>state.transactions[0].category)).toBe("Staj Ödemesi");
 await page.locator("#categoryManagerList").getByRole("button",{name:"Staj Ödemesi"}).click();
 await page.locator("#categoryManagerArchive").click();
 expect(await page.evaluate(()=>[CategoryCatalog.optionsFor("income").includes("Staj Ödemesi"),state.transactions[0].category,Boolean(CategoryCatalog.records().find(r=>r.name==="Staj Ödemesi")?.archiveAt)])).toEqual([false,"Staj Ödemesi",true]);
});

test("manual land and deposit use independent asset classes and date-aware values",async({page})=>{
 await page.goto("./");
 await page.evaluate(()=>v8OpenAsset());
 await page.locator("#v8AssetName").fill("Tarla");
 await page.locator("#v8AssetType").selectOption("realestate");
 page.once("dialog",dialog=>dialog.accept("Uzun Vadeli"));
 await page.locator("#assetNewCategory").click();
 await page.locator("#v8AssetQty").fill("4");
 await page.locator("#v8AssetPrice").fill("12000000");
 await page.locator("#assetInputMode").selectOption("total");
 await page.locator("#assetUnit").fill("dönüm");
 await page.locator("#v8AssetForm").getByRole("button",{name:"Kaydet"}).click();
 expect(await page.evaluate(()=>[v8.assets[0].price,v8.assets[0].valuationHistory[0].total,InvestmentAssets.displayName(v8.assets[0])])).toEqual([3000000,12000000,"Uzun Vadeli"]);
 await page.evaluate(()=>v8OpenAsset());
 await page.locator("#v8AssetName").fill("Vadeli Hesap");
 await page.locator("#v8AssetType").selectOption("deposit");
 await page.locator("#depositBank").fill("Örnek Banka");
 await page.locator("#depositPrincipal").fill("1000000");
 await page.locator("#depositAnnual").fill("40");
 await page.locator("#depositTax").fill("15");
 await expect(page.locator("#depositResult")).toContainText("1.029.808,22");
 await page.locator("#v8AssetForm").getByRole("button",{name:"Kaydet"}).click();
 expect(await page.evaluate(()=>[v8.assets[1].type,v8.assets[1].deposit.days,state.transactions.length])).toEqual(["deposit",32,0]);
});

test("historical provider requests include dates and reject a mismatched venue",async({page})=>{
 await page.goto("./");
 const data=await page.evaluate(async()=>{
  const requests=[];
  v81Market=async(_action,p)=>{
   requests.push(p);
   const data={meta:{symbol:p.symbol,currency:p.symbol==="QQQ"?"USD":"TRY",mic_code:p.symbol==="THYAO"?"XNAS":p.mic_code},
    values:[{datetime:"2025-01-02",close:p.symbol==="USD/TRY"?"35":"100"},{datetime:"2025-01-03",close:p.symbol==="USD/TRY"?"36":"110"}]};
   return {data};
  };
  const h=await InvestmentData.prepare(["QQQ"],"2025-01-02","2025-01-03");
  let rejection="";
  try{await InvestmentData.prepare(["THYAO@XIST"],"2025-01-02","2025-01-03");}catch(error){rejection=error.message;}
  return {requests,rejection,values:h.QQQ.map(r=>r[1])};
 });
 expect(data.requests[0]).toMatchObject({start_date:"2024-12-26",end_date:"2025-01-03"});
 expect(data.values).toEqual([3500,3960]);
 expect(data.rejection).toContain("borsa eşleşmesi");
});

test("receipt proposals and quantity edits update cents and block mismatched saves",async({page})=>{
 await page.goto("./");
 await page.locator("#receiptScanShortcut").click();
 await page.locator("#receiptTextPanel summary").click();
 await page.locator("#receiptText").fill("BİM\n26.11.2026\nSÜT 2 x 45,00 *95,00\nTOPLAM 90,00");
 await page.locator("#receiptParse").click();
 await page.locator("#receiptAccount").fill("Nakit");
 await expect(page.locator("#receiptDifference")).toContainText("5,00");
 await expect(page.locator("#receiptCommit")).toBeDisabled();
 await page.locator("#receiptSuggestions button").click();
 await expect(page.locator("#receiptCheck")).toHaveText("Toplam eşleşti");
 await page.locator("#receiptReviewConfirm").check();
 await expect(page.locator("#receiptCommit")).toBeEnabled();
 await page.getByLabel("Miktar",{exact:true}).fill("3");
 await expect(page.getByLabel("Normal fiyat",{exact:true})).toHaveValue("135.00");
 await expect(page.getByLabel("Net fiyat",{exact:true})).toHaveValue("135.00");
 await expect(page.locator("#receiptDifference")).toContainText("45,00");
 await expect(page.locator("#receiptCommit")).toBeDisabled();
 await page.getByLabel("Birim fiyat",{exact:true}).fill("30");
 await expect(page.getByLabel("Net fiyat",{exact:true})).toHaveValue("90.00");
 await page.getByLabel("Net fiyat",{exact:true}).fill("89.50");
 await expect(page.locator("#receiptNet")).toContainText("89,50");
 await expect(page.locator("#receiptCommit")).toBeDisabled();
});

test("historical deposit comparison reports matched dates, maturity amounts and protects a real account rate",async({page})=>{
 await page.goto("./");
 await page.evaluate(()=>{
  v8.btRows=[{symbol:"MEVDUAT",weight:100}];
  v8.compare=[{name:"Altın",symbol:"GRAM"},{name:"Mevduat",symbol:"MEVDUAT"}];
  const prices=[];
  for(let day=Date.parse("2025-01-02");day<=Date.parse("2025-02-10");day+=86400000){
   const date=new Date(day);
   if(date.getUTCDay()>0&&date.getUTCDay()<6)prices.push([date.toISOString().slice(0,10),100+prices.length]);
  }
  v8Prices={GRAM:prices};
  InvestmentData.depositHistory=async()=>({rates:{"TP.TRY.MT02":[
   {date:"2024-12-27",publishedAt:"2025-01-02T17:00:00+03:00",rate:40},
   {date:"2025-01-24",publishedAt:"2025-01-30T17:00:00+03:00",rate:45},
   {date:"2025-01-31",publishedAt:"2025-02-06T17:00:00+03:00",rate:45},
   {date:"2025-02-07",publishedAt:"2025-02-13T17:00:00+03:00",rate:45},
   {date:today(),publishedAt:new Date(Date.now()-3600000).toISOString(),rate:43.73},
   {date:InvestmentEngine.addDays(today(),-7),publishedAt:new Date(Date.now()-3600000).toISOString(),rate:43.73}
  ]},fetchedAt:new Date().toISOString(),latest:"2025-02-07",cache:{hit:false}});
  const prefs=v5GetPrefs();if(!prefs.modules.includes("compare"))prefs.modules.push("compare");
  v5SetPrefs(prefs);v86Apply();v5Show("assets");v8OpenTab("backtest");
 });
 await page.locator("#v8BtStart").fill("2025-01-02");
 await page.locator("#v8BtEnd").fill("2025-02-10");
 await page.locator("#investmentManualTry").check();
 await expect(page.locator("#investmentDepositRateMode")).toHaveValue("evds");
 await page.locator("#v8RunBacktest").click();
 await expect(page.locator("#investmentBacktestPeriods summary")).toContainText("2 vade");
 await page.locator("#investmentBacktestPeriods summary").click();
 await expect(page.locator("#investmentBacktestPeriods tbody")).toContainText("TP.TRY.MT02");
 await expect(page.locator("#investmentBacktestPeriods tbody")).toContainText("Tahmini");
 const backtestValue=await page.locator("#v8BtStats .v8-stat").first().locator("strong").textContent();
 await page.locator('[data-v8tab="compare"]').click();
 await expect(page.locator("#investmentCompareDepositSettings #investmentDepositRateMode")).toHaveValue("evds");
 await page.locator("#v8RunCompare").click();
 await expect(page.locator("#v8CompareTable tbody tr").last()).toContainText(backtestValue);
 const chart=page.locator("#v8CompareChart svg");
 await chart.focus();await chart.press("End");
 await expect(page.locator("#v8CompareChart [data-axis=date]")).toHaveText("10/02/2025");
 await page.evaluate(()=>{v8OpenAsset();const type=document.getElementById("v8AssetType");type.value="deposit";type.dispatchEvent(new Event("change"));});
 await page.locator("#depositAnnual").fill("25");
 await page.locator("#depositTcmbFetch").click();
 await expect(page.locator("#depositTcmbStatus")).toContainText("43,73");
 await expect(page.locator("#depositAnnual")).toHaveValue("25");
});

test("backtest and comparison share converted contribution values and chart controls",async({page})=>{
 await page.goto("./");
 await page.evaluate(()=>{
  v8.btRows=[{symbol:"GRAM",weight:100}];
  v8.compare=[{name:"Gram Altın",symbol:"GRAM"},{name:"Dolar",symbol:"USD"}];
  const d=["2025-01-31","2025-02-03","2025-02-04"];
  v8Prices={GRAM:d.map((day,i)=>[day,[100,110,121][i]]),USD:d.map((day,i)=>[day,[20,22,23][i]])};
  InvestmentData.benchmarks=async()=>({
   usd:d.map((day,i)=>[day,[20,22,24][i]]),gold:d.map((day,i)=>[day,[100,110,121][i]]),
   cpi:[["2025-01-01",100],["2025-02-01",110]]
  });
  const prefs=v5GetPrefs();if(!prefs.modules.includes("compare"))prefs.modules.push("compare");
  v5SetPrefs(prefs);v86Apply();v5Show("assets");v8OpenTab("backtest");
 });
 await page.locator("#v8BtStart").fill("2025-01-31");
 await page.locator("#v8BtEnd").fill("2025-02-04");
 await page.locator("#v8BtContribution").fill("10000");
 await page.locator("#v8BtFrequency").selectOption("monthly");
 await page.locator("#investmentManualTry").check();
 await page.locator("#v8RunBacktest").click();
 const bt=page.locator("#investmentBacktestMetrics tbody tr");
 await expect(bt.nth(1)).toContainText("120.000,00");
 await expect(bt.nth(2)).toContainText("5.500 USD");
 await expect(bt.nth(3)).toContainText("1.090,9091 g");
 const expected=await bt.allTextContents();
 await page.locator("#v8BtChart").getByLabel("Grafik ölçüsü").selectOption("usd");
 await expect(page.locator("#v8BtChart [data-axis=value]")).toHaveText("5.500 USD");
 await page.locator('[data-v8tab="compare"]').click();
 await page.locator("#v8RunCompare").click();
 await expect(page.locator("#investmentCompareMetrics tbody tr")).toHaveCount(8);
 expect((await page.locator("#investmentCompareMetrics tbody tr").allTextContents()).slice(0,4)).toEqual(expected);
 const chart=page.locator("#v8CompareChart");
 await chart.getByLabel("Grafik ölçüsü").selectOption("returns");
 await expect(chart.locator("[data-axis=value]")).toContainText("21");
 await chart.getByText("Dolar",{exact:true}).click();
 await expect(chart.locator('[data-investment="Dolar"]')).toHaveCount(0);
 await chart.getByLabel("Grafik ölçüsü").selectOption("gold");
 await expect(chart.locator("[data-axis=value]")).toHaveText("1.090,91 g");
});
