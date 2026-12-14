const {test,expect}=require("@playwright/test");
const prefs={modules:["budget","investments","networth","compare","goals"],startView:"summary",theme:"light"};
test.beforeEach(async({page})=>{
 await page.addInitScript(p=>localStorage.setItem("butcem_v5_preferences",JSON.stringify(p)),prefs);
 await page.goto("./");
});

test("budget and category limits use the selected month and show overspend",async({page})=>{
 await page.evaluate(()=>{
  const month=currentMonth(), day=month+"-01";
  state.transactions=[{id:"income",type:"income",amount:40000,category:"Maaş",date:day},
    {id:"expense",type:"expense",amount:2000,category:"Market",date:day},
    {id:"other",type:"expense",amount:22000,category:"Diğer",date:day}];
  v7.categoryBudgetMonths={[month]:{Market:1500}};
  v5Show("budget");v5Refresh();
 });
 await page.locator("#monthlyBudgetEdit").click();
 await page.locator("#monthlyBudgetAmount").fill("50000");
 await page.locator("#monthlyBudgetForm").getByRole("button",{name:"Kaydet"}).click();
 await expect(page.locator("#budgetPct")).toContainText("48");
 await expect(page.locator("#remaining")).toContainText("26.000");
 await page.locator("#monthlyBudgetCategory").click();
 const row=page.locator("#v7CategoryBudgets .v7-budgetrow").filter({has:page.getByLabel("Market limiti",{exact:true})});
 await expect(row).toContainText("133,33");
 await expect(row).toContainText("33,33");
 await expect(row).toContainText("500,00");
});

test("account commands select the real account, archive retains transfer history, full backup includes both collections",async({page})=>{
 await page.evaluate(()=>{
  v7.accounts=[{id:"bank",name:"Banka A",type:"Banka Hesabı",opening:50000},{id:"cash",name:"Nakit B",type:"Nakit",opening:5000}];
  v5Show("finance");v7OpenTab("accounts");v7Render();
 });
 const bank=page.locator('[data-account="bank"]'),cash=page.locator('[data-account="cash"]');
 await bank.getByRole("button",{name:"Gider ekle"}).click();
 await expect(page.locator("#txnFinancialAccount")).toHaveValue("bank");
 await page.locator("#amount").fill("2000");
 await page.locator("#txnForm").getByRole("button",{name:"Kaydet",exact:true}).click();
 await bank.getByRole("button",{name:"Transfer",exact:true}).click();
 await page.locator("#v7TransferTo").selectOption("cash");
 await page.locator("#v7TransferAmount").fill("3000");
 await page.locator("#v7DoTransfer").click();
 await expect(bank.locator(".balance")).toContainText("45.000");
 await expect(cash.locator(".balance")).toContainText("8.000");
 await bank.getByRole("button",{name:"Düzenle"}).click();
 await page.locator("#v7DeleteAccount").click();
 await expect(bank).toContainText("Arşivde");
 await expect(page.locator("#v7TransferHistory")).toContainText("3.000");
 expect(await page.evaluate(()=>[backupObject().financeState.transfers.length,Array.isArray(backupObject().wealthState.assets),state.transactions.length])).toEqual([1,true,1]);
});

test("new loan and linked goal controls render independently on mobile-compatible tabs",async({page})=>{
 await page.evaluate(()=>{v5Show("finance");v7OpenTab("goals");});
 await page.locator("#v7AddGoal").click();
 await expect(page.locator("#v7GoalSource")).toBeVisible();
 await page.locator("#v7GoalName").fill("Ev");
 await page.locator("#v7GoalTarget").fill("500000");
 await page.locator("#v7GoalCurrent").fill("150000");
 await page.locator("#v7GoalDate").fill("2027-07-14");
 await page.locator("#v7GoalMonthly").fill("30000");
 await page.locator("#v7GoalForm").getByRole("button",{name:"Kaydet",exact:true}).click();
 await expect(page.locator("#v7GoalsList")).toContainText("30.000");
 await page.locator("#financePlanOpen").click();
 await page.locator("#financePlanDialog").getByRole("button",{name:"Yeni kredi",exact:true}).click();
 await page.locator("#financePlanDialog").getByRole("button",{name:"Hesapla"}).click();
 await expect(page.locator("#financePlanDialog")).toContainText("10.046,21");
});
