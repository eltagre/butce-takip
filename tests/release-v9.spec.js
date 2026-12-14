const {test,expect}=require("@playwright/test");
const {readFile}=require("node:fs/promises");

test("bank CSV previews income and expense, flags repeat imports and exports safe CSV",async({page})=>{
 await page.addInitScript(()=>localStorage.setItem("butcem_v5_preferences",JSON.stringify({modules:["budget"],startView:"summary",theme:"light"})));
 const openSettings=()=>page.locator("#v6SummarySettings").click();
 await page.goto("./");
 await openSettings();
 await page.locator("#stmtOpen").click();
 const fixture={
  name:"bank-fixture.csv",
  mimeType:"text/csv",
  buffer:Buffer.from("Tarih;Tutar;Açıklama\n01.12.2026;-12,50;=TEST\n02.12.2026;150,00;Test gelir\n")
 };
 await page.locator("#stmtSign").selectOption("negative");
 await page.locator("#stmtFile").setInputFiles(fixture);
 await expect(page.locator("#stmtBody tr")).toHaveCount(2);
 await expect(page.locator("#stmtBody tr select").nth(0)).toHaveValue("expense");
 await expect(page.locator("#stmtBody tr select").nth(1)).toHaveValue("income");
 page.once("dialog",dialog=>dialog.accept());
 await page.locator("#stmtCommit").click();
 await expect(page.locator("#stmtStatus")).toContainText("2 işlem kaydedildi");
 await page.locator("#stmtFile").setInputFiles(fixture);
 await expect(page.locator("#stmtStatus")).toContainText("2 olası tekrar");
 await expect(page.locator("#stmtBody input:checked")).toHaveCount(0);
 await page.locator("#stmtClose").click();
 await openSettings();
 const downloadPending=page.waitForEvent("download");
 await page.locator("#csvBtn").click();
 const csv=await readFile(await (await downloadPending).path(),"utf8");
 expect(csv).toContain("12,5");
 expect(csv).toContain("150");
 expect(csv).toContain('"\'=TEST"');
});

test("synthetic cloud sync merges both directions and discards a stale deleted transaction",async({page})=>{
 await page.addInitScript(()=>{
  const owner="fixture-owner";
  const date="2026-12-01";
  const local={id:"local-only",type:"expense",amount:12,date,category:"Market",updatedAt:"2026-12-01T00:00:00.000Z"};
  const remote={type:"income",amount:42,txn_date:date,updated_at:local.updatedAt,user_id:owner};
  localStorage.setItem("butcem_local_owner_v1",owner);
  localStorage.setItem("butcem_v1",JSON.stringify({transactions:[local],categories:["Market"]}));
  const tables={
   butcem_transactions:[{...remote,id:"remote-only"},{...remote,id:"deleted"}],
   butcem_transaction_tombstones:[{transaction_id:"deleted",user_id:owner}],
   butcem_settings:[],
   butcem_finance_state:[],
   butcem_wealth_state:[],
   butcem_intelligence_state:[]
  };
  window.fixtureCloud=tables;
  const user={id:owner,email:"fixture@example.test"};
  function from(table){
   let filters=[],write;
   const matching=row=>filters.every(([key,value])=>row[key]===value);
   function result(){
    if(write){
     for(const row of write){
      if(row.user_id!==owner)throw Error("Wrong account in cloud write");
      const index=tables[table].findIndex(old=>old.user_id===row.user_id&&old.id===row.id);
      if(index<0)tables[table].push(row);
      else tables[table][index]=row;
     }
     return {data:write};
    }
    return {data:tables[table].filter(matching)};
   }
   const query={
    select:()=>query,
    eq:(key,value)=>{filters.push([key,value]);return query;},
    order:()=>query,
    limit:()=>query,
    maybeSingle:async()=>({data:result().data[0]??null}),
    insert:value=>{write=[value];return query;},
    upsert:value=>{write=Array.isArray(value)?value:[value];return query;},
    then:(resolve,reject)=>Promise.resolve().then(result).then(resolve,reject)
   };
   return query;
  }
  const client={createClient:()=>({auth:{
   onAuthStateChange:()=>{},
   getSession:async()=>({data:{session:{user}}})
  },from})};
  Object.defineProperty(window,"supabase",{get:()=>client,set(){}});
 });
 await page.goto("./");
 await expect.poll(()=>page.evaluate(()=>typeof bootOwner==="undefined"?null:[bootOwner,accountMatches()])).toEqual(["fixture-owner",true]);
 await page.evaluate(()=>syncCloud());
 await expect.poll(()=>page.evaluate(()=>state.transactions.map(row=>row.id).sort())).toEqual(["local-only","remote-only"]);
 expect(await page.evaluate(()=>fixtureCloud.butcem_transactions.filter(row=>row.id==="local-only").map(row=>[row.user_id,row.amount]))).toEqual([["fixture-owner",12]]);
 expect(await page.evaluate(()=>Boolean(state.lastCloudSyncAt))).toBe(true);
});
