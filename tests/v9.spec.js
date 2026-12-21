const {test,expect}=require("@playwright/test");
test.beforeEach(async({page})=>{
 await page.addInitScript(()=>localStorage.setItem("butcem_v5_preferences",JSON.stringify({modules:["budget","simulation"],startView:"summary",theme:"light"})));
});
test("simulation-only configuration displays a keyboard-accessible projection",async({page})=>{
 await page.goto("./");
 await page.locator('#v5Nav [data-view="assets"]').click();
 const panel=page.locator("#v8SimulationPanel");
 await expect(panel).toBeVisible();
 const form=panel.locator("form").first();
 await form.locator('[name="contribution"]').fill("100");
 await form.locator('[name="years"]').fill("1");
 await form.getByRole("button",{name:"Hesapla"}).click();
 await expect(panel.locator("figcaption")).toContainText("1.200");
 const range=panel.getByRole("slider");
 await range.focus();await range.press("Home");
 await expect(panel.locator("figcaption")).toContainText("0. yıl");
});
test("health and analysis display missing inputs without inventing results",async({page})=>{
 await page.goto("./");
 await page.evaluate(()=>{const prefs=v5GetPrefs();prefs.modules.push("health","analysis");v5SetPrefs(prefs);v86Apply();});
 await page.locator("#financeHealthBadge").click();
 await page.locator("#v8HealthPanel").getByRole("button",{name:"Hesapla"}).click();
 await expect(page.locator("#v8HealthPanel")).toContainText("Kesin puan için veri eksik");
 await page.locator('[data-v8tab="analysis"]').click();
 await expect(page.locator("#v8AnalysisPanel")).toContainText("En az iki tarihli servet kaydı gerekiyor.");
});
test("shopping uses confirmed receipt lines and removes deleted transactions",async({page})=>{
 await page.goto("./");
 await page.locator("#receiptScanShortcut").click();
 await page.locator("#receiptTextPanel summary").click();
 const date=await page.evaluate(()=>today().split("-").reverse().join("."));
 await page.locator("#receiptText").fill("BİM\n"+date+"\nSÜT 500 ML 40,00\nTOPLAM 40,00");
 await page.locator("#receiptParse").click();
 await page.locator("#receiptAccount").fill("Nakit");
 page.once("dialog",dialog=>dialog.accept());
 await page.locator("#receiptCommit").click();
 await page.locator('#v5Nav [data-view="budget"]').click();
 await page.locator("#financeShoppingOpen").click();
 await expect(page.locator("#financeShoppingDialog")).toContainText("40,00");
 expect(await page.evaluate(()=>backupObject().financeV9.records[0].value.lines[0].brand)).toBe("");
 const shopping=page.locator("#financeShoppingDialog");
 await expect(shopping.locator("#shoppingProducts option").first()).toBeAttached();
 await shopping.locator('[name="view"]').selectOption("products");
 await shopping.locator('[name="product"]').fill("sut");
 await expect(shopping.getByText("Tek gözlem")).toBeVisible();
 await page.locator("#financeShoppingDialog").getByRole("button",{name:"Kapat"}).click();
 await page.evaluate(()=>{state.transactions=[];save();});
 await page.locator("#financeShoppingOpen").click();
 await expect(page.locator("#financeShoppingDialog")).toContainText("yapılandırılmış fiş bulunamadı");
});
test("shopping ranges, fixed basket, receipt editing and deletion use the same ledger",async({page})=>{
 await page.goto("./");
 await page.evaluate(()=>{
  for(const [date,factor] of [["2026-12-03",1],["2026-12-13",1.25]]){
   const lines=["Süt 1 L","Ekmek","Pirinç"].map((name,index)=>{
    const transactionId=date+"-"+index,net=(index+1)*4000*factor;
    state.transactions.push({id:transactionId,type:"expense",amount:net/100,description:"BİM · "+name,date,category:"Gıda"});
    return {id:index,transactionId,name,unit:"adet",quantity:1,net,gross:net,discount:0};
   });
   FinanceRecords.put("receipt",{id:date,store:"BİM",date,lines},date);
  }
  save();
 });
 await page.locator('#v5Nav [data-view="budget"]').click();
 await page.locator("#financeShoppingOpen").click();
 const shopping=page.locator("#financeShoppingDialog");
 await shopping.locator('[name="period"]').selectOption("custom");
 await shopping.locator('[name="start"]').fill("2026-12-01");
 await shopping.locator('[name="end"]').fill("2026-12-31");
 await shopping.locator('[name="view"]').selectOption("basket");
 await expect(shopping).toContainText("%25");
 await expect(shopping).toContainText("Ay içi fiş tarihleri");
 await shopping.locator('[name="view"]').selectOption("receipts");
 await shopping.locator("summary").first().click();
 await shopping.getByRole("button",{name:"Ürün ve tarih düzenle"}).click();
 await shopping.locator('details form [name="date"]').fill("2026-12-04");
 await shopping.locator('details form [name="name"]').first().fill("Süt 1000 ML");
 await shopping.getByRole("button",{name:"Fiş düzenlemesini kaydet"}).click();
 expect(await page.evaluate(()=>state.transactions.find(t=>t.id==="2026-12-03-0").date)).toBe("2026-12-04");
 await shopping.locator("summary").first().click();
 page.once("dialog",event=>event.accept());
 await shopping.getByRole("button",{name:"Fişi sil"}).click();
 expect(await page.evaluate(()=>state.transactions.length)).toBe(3);
 expect(await page.evaluate(()=>FinanceRecords.list("receipt").length)).toBe(1);
});
test("property, planning records and report work without ledger side effects",async({page})=>{
 await page.goto("./");
 await page.locator('#v5Nav [data-view="assets"]').click();
 const property=page.locator("#v8SimulationPanel section").filter({has:page.getByRole("heading",{name:"Gayrimenkul yatırım analizi"})});
 await property.locator('[name="price"]').fill("100000");
 await property.locator('[name="rent"]').fill("1000");
 await property.getByRole("button",{name:"Hesapla"}).click();
 await expect(property).toContainText("12.000");
 await page.locator('#v5Nav [data-view="finance"]').click();
 await page.locator("#financePlanOpen").click();
 await page.locator("#financePlanDialog").getByRole("button",{name:"Pasif gelir",exact:true}).click();
 const passive=page.locator("#financePlanDialog section").filter({has:page.getByRole("heading",{name:"Pasif gelir takvimi"})});
 await passive.locator('[name="name"]').fill("Kira");
 await passive.locator('[name="date"]').fill("2027-01-03");
 await passive.locator('[name="amount"]').fill("350");
 await passive.getByRole("button",{name:"Planı kaydet"}).click();
 await expect(passive.locator(".fi-plan-row")).toContainText("Kira");
 await expect(passive.locator(".fi-plan-row")).toContainText("Tahmini");
 expect(await page.evaluate(()=>[FinanceRecords.list("passive").length,state.transactions.length])).toEqual([1,0]);
 await page.locator("#financePlanDialog").getByRole("button",{name:"Kapat"}).click();
 await page.locator('#v5Nav [data-view="budget"]').click();
 await page.locator("#financeReportOpen").click();
 await expect(page.locator("#financeReportPrint")).toContainText("Aylık finans raporu");
 await page.locator('#financeReportDialog [name="categories"]').uncheck();
 await expect(page.locator("#financeReportPrint")).not.toContainText("Kategori dağılımı");
});

test("backup restore keeps a deleted plan deleted and carries a different plan",async({page})=>{
 await page.goto("./");
 await page.evaluate(()=>FinanceRecords.put("debt",{name:"Silinen",date:"2027-01-01",principal:1000,payment:1000,extra:0,annual:0},"debt-1"));
 const oldBackup=await page.evaluate(()=>backupObject());
 await page.evaluate(()=>FinanceRecords.put("debt",null,"debt-1",true));
 oldBackup.financeV9.records.push({
  id:"passive-1",kind:"passive",updatedAt:"2026-01-01T00:00:00.000Z",deleted:false,
  value:{name:"Kira",date:"2027-01-01",amount:450,type:"rent",status:"estimate",repeat:"once"}
 });
 page.on("dialog",dialog=>dialog.accept());
 await page.locator("#restoreFile").setInputFiles({name:"butcem-test.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(oldBackup))});
 await expect.poll(()=>page.evaluate(()=>FinanceRecords.list("passive").length)).toBe(1);
 expect(await page.evaluate(()=>FinanceRecords.list("debt"))).toEqual([]);
 await page.reload();
 expect(await page.evaluate(()=>FinanceRecords.list("passive")[0].value.name)).toBe("Kira");
});

test("monthly report renders a PDF in Chromium",async({page,browserName})=>{
 test.skip(browserName!=="chromium","Playwright PDF generation only supports Chromium.");
 await page.goto("./");
 await page.locator('#v5Nav [data-view="budget"]').click();
 await page.locator("#financeReportOpen").click();
 await page.emulateMedia({media:"print"});
 await expect(page.locator("#financeReportPrint")).toBeVisible();
 await expect(page.locator("#v5Nav")).toBeHidden();
 const pdf=await page.pdf({format:"A4"});
 expect(pdf.subarray(0,5).toString()).toBe("%PDF-");
 expect(pdf.length).toBeGreaterThan(5000);
});

test("simulation fills personal records and labels manual overrides",async({page})=>{
 await page.goto("./");
 await page.evaluate(()=>{
  const cursor=new Date(today().slice(0,7)+"-01T00:00:00Z");
  for(let i=0;i<3;i++){
   cursor.setUTCMonth(cursor.getUTCMonth()-1);
   const date=cursor.toISOString().slice(0,10);
   state.transactions.push({date,type:"expense",amount:1000,category:"Market"},{date,type:"income",amount:1500,category:"Maaş"});
  }
  v8.assets.push({id:"home",name:"Ev",type:"realestate",currency:"TRY",qty:1,price:130000,cost:100000,propertyPlan:{rent:2000,maintenance:300,tax:100,housingRegion:"TR41"}});
  v81Market=async()=>({provider:"tcmb-evds",data:{region:"Bursa, Eskişehir, Bilecik",start:"2025-11-01",end:"2026-11-01",percent:25}});
  document.querySelector("#v8SimulationPanel").replaceChildren();
  FinanceUI.simulation();
  document.querySelector("#v8SimulationPanel").classList.add("active");
  document.body.dataset.view="assets";
 });
 const panel=page.locator("#v8SimulationPanel");
 const freedom=panel.locator("section").filter({has:page.getByRole("heading",{name:"Finansal özgürlük",exact:true})});
 await expect(freedom.locator('[name="expenses"]')).toHaveValue("1000");
 await expect(freedom.locator('[name="contribution"]')).toHaveValue("500");
 const property=panel.locator("section").filter({has:page.getByRole("heading",{name:"Gayrimenkul yatırım analizi",exact:true})});
 await expect(property.locator('[name="price"]')).toHaveValue("100000");
 await expect(property.locator('[name="rent"]')).toHaveValue("2000");
 await expect(property.locator('[name="appreciation"]')).toHaveValue("25");
 await property.locator('[name="appreciation"]').fill("20");
 await expect(property.locator('[name="appreciation"] + small')).toHaveText("Manuel varsayım");
 await panel.getByRole("button",{name:/Acil durum fonu önerisini kullan/}).click();
 await expect(panel.locator('[name="target"]')).toHaveValue("3000");
 expect(await page.evaluate(()=>v7.goals.length)).toBe(0);
});
