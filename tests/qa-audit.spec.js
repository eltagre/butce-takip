const {test,expect}=require("@playwright/test");
const fs=require("node:fs");
const views=["summary","transactions","budget","assets","finance"];
test.beforeEach(async({page})=>{
 await page.addInitScript(()=>{
  if(!localStorage.getItem("butcem_v5_preferences"))localStorage.setItem("butcem_v5_preferences",JSON.stringify({
   modules:["budget","investments","networth","compare","goals"],startView:"summary",theme:"light"
  }));
 });
});

test("two open tabs retain both independently saved expenses",async({page,context})=>{
 await page.goto("./");
 const second=await context.newPage();
 await second.goto("./");
 for(const [tab,description] of [[page,"qa-first"],[second,"qa-second"]]){
  await tab.locator("#v85QuickExpense").click();
  await tab.locator("#amount").fill("100");
  await tab.locator("#description").fill(description);
  await tab.locator("#txnDialog").getByRole("button",{name:"Kaydet"}).click();
 }
 await page.reload();
 expect(await page.evaluate(()=>state.transactions.map(t=>t.description).sort())).toEqual(["qa-first","qa-second"]);
 await page.locator('#v5Nav [data-view="transactions"]').click();
 page.once("dialog",dialog=>dialog.accept());
 await page.locator("#transactions .item").filter({hasText:"qa-first"}).getByRole("button",{name:"Sil"}).click();
 await second.locator("#v85QuickExpense").click();
 await second.locator("#amount").fill("100");
 await second.locator("#description").fill("qa-third");
 await second.locator("#txnDialog").getByRole("button",{name:"Kaydet"}).click();
 await page.reload();
 expect(await page.evaluate(()=>state.transactions.map(t=>t.description).sort())).toEqual(["qa-second","qa-third"]);
});

test("QA visual inventory and local navigation across six viewport widths",async({page},info)=>{
 test.skip(info.project.name==="mobile-chromium","Desktop Chromium and mobile WebKit cover the viewport matrix.");
 test.setTimeout(90000);
 const errors=[];
 page.on("pageerror",error=>errors.push(error.message));
 const started=Date.now();
 await page.goto("./");
 const launch=Date.now()-started;
 const evidence=[];
 for(const width of [360,390,768,1024,1366,1920]){
  await page.setViewportSize({width,height:900});
  for(const view of views){
   const start=Date.now();
   await page.locator('#v5Nav [data-view="'+view+'"]').click();
   await expect(page.locator("body")).toHaveAttribute("data-view",view);
   const duration=Date.now()-start;
   const layout=await page.evaluate(()=>{
    const visible=node=>node.getClientRects().length>0&&getComputedStyle(node).visibility!=="hidden";
    const controls=[...document.querySelectorAll("button,select,input,[role=tab],summary")].filter(visible).map(node=>({
     id:node.id, text:node.getAttribute("aria-label")||node.innerText||node.labels?.[0]?.innerText||node.title||"",type:node.tagName
    }));
    return {scrollWidth:document.documentElement.scrollWidth,viewWidth:document.documentElement.clientWidth,controls};
   });
   evidence.push({width,view,duration,...layout});
   if(width===390||width===1366)await page.screenshot({path:info.outputPath(width+"-"+view+".png"),fullPage:true,animations:"disabled"});
  }
 }
 fs.writeFileSync(info.outputPath("inventory.json"),JSON.stringify({launch,evidence,errors},null,2));
 expect(evidence.filter(item=>item.scrollWidth>item.viewWidth)).toEqual([]);
 expect(errors).toEqual([]);
});

test("QA student ledger and high-volume filtering stay consistent",async({page},info)=>{
 test.setTimeout(90000);
 const errors=[];
 page.on("pageerror",error=>errors.push(error.message));
 await page.goto("./");
 await page.evaluate(()=>{
  const date=today();
  state.monthlyBudget=20000;
  state.transactions=[
   {id:"qa-income",type:"income",date,amount:25000,category:"Maaş",description:"QA öğrenci geliri"},
   ...[8000,2000,1453,547].map((amount,i)=>({id:"qa-cost-"+i,type:"expense",date,amount,category:"Diğer",description:"QA öğrenci gideri "+i}))
  ];
  save();
 });
 await page.locator('#v5Nav [data-view="summary"]').click();
 const visibleText=await page.locator("body").innerText();
 for(const amount of ["25.000","12.000","13.000"])expect(visibleText).toContain(amount);
 await page.locator('#v5Nav [data-view="budget"]').click();
 await expect(page.locator("body")).toContainText("8.000");
 const renderMs=await page.evaluate(()=>{
  const date=today();
  state.transactions=Array.from({length:5000},(_,i)=>({
   id:"qa-volume-"+i,type:"expense",date,amount:1,category:"Market",description:i===4999?"QA özel kayıt":"QA hacim "+i
  }));
  const start=performance.now();
  save();
  return performance.now()-start;
 });
 const start=Date.now();
 await page.locator('#v5Nav [data-view="transactions"]').click();
 const navigationMs=Date.now()-start;
 await expect(page.locator("#transactions .item")).toHaveCount(100);
 await page.getByRole("button",{name:"Sonraki sayfa"}).click();
 await expect(page.getByText("Sayfa 2 / 50")).toBeVisible();
 const filter=page.locator("#txnSearch");
 await expect(filter).toBeVisible();
 const filterStart=Date.now();
 await filter.fill("QA özel kayıt");
 await expect(page.getByText("QA özel kayıt",{exact:true})).toBeVisible();
 const filterMs=Date.now()-filterStart;
 await expect(page.locator("#transactions .item")).toHaveCount(1);
 fs.writeFileSync(info.outputPath("performance.json"),JSON.stringify({records:5000,renderMs,navigationMs,filterMs,errors},null,2));
 expect(errors).toEqual([]);
});

