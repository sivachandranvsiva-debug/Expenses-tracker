import test from "node:test";
import assert from "node:assert/strict";
import { csvCell, toMinor } from "../js/utils.js";
import { summarizeTransactions } from "../js/reports.js";
import { nextRecurringDate } from "../js/recurring.js";
import { validateBackup } from "../js/backup.js";

const validBackup=()=>({
  format:"PaisaExpenseTracker",
  version:1,
  transactions:[{id:"tx-1",type:"expense",amountMinor:125,date:"2026-12-04",accountId:"account-1",categoryId:"food"}],
  categories:[{id:"food",name:"Food",type:"expense",color:"#6757d9"}],
  accounts:[{id:"account-1",name:"Cash",openingBalanceMinor:10000}],
  budgets:[],
  recurringTransactions:[],
  savingsGoals:[],
  settings:[{id:"preferences",currency:"INR",dateFormat:"DD/MM/YYYY",theme:"light"}]
});

test("stores decimal amounts as safe integer minor units",()=>{
  assert.equal(toMinor("10.25"),1025);
  assert.equal(toMinor("1.005"),101);
  assert.equal(toMinor("-1.005",{allowNegative:true}),-101);
  assert.throws(()=>toMinor("-1"),/non-negative/);
  assert.throws(()=>toMinor("90071992547410"),/safely/);
});

test("escapes CSV syntax and prevents spreadsheet formula cells",()=>{
  assert.equal(csvCell('A, "B"'),'"A, ""B"""');
  assert.equal(csvCell("=1+1"),'"\'=1+1"');
  assert.equal(csvCell("  @SUM(1,2)"),'"\'  @SUM(1,2)"');
  assert.equal(csvCell("line one\nline two"),'"line one\nline two"');
});

test("summarizes income and expenses without counting transfers",()=>{
  assert.deepEqual(summarizeTransactions([
    {type:"income",amountMinor:500000},
    {type:"expense",amountMinor:200000},
    {type:"expense",amountMinor:100000},
    {type:"transfer",amountMinor:50000}
  ]),{income:500000,expenses:300000,net:200000,savingsRate:40});
});

test("advances recurring dates without losing month-end or leap-day anchors",()=>{
  assert.equal(nextRecurringDate("2026-01-31","monthly",31,1),"2026-02-28");
  assert.equal(nextRecurringDate("2026-02-28","monthly",31,1),"2026-03-31");
  assert.equal(nextRecurringDate("2024-02-29","yearly",29,2),"2025-02-28");
  assert.equal(nextRecurringDate("2026-12-04","daily"),"2026-12-05");
  assert.equal(nextRecurringDate("2026-12-04","weekly"),"2026-12-11");
  assert.throws(()=>nextRecurringDate("2026-02-30","monthly"),/valid recurring date/);
});

test("rejects incomplete, malformed, and duplicate-id backups",()=>{
  const backup=validBackup();
  assert.equal(validateBackup(backup),true);
  assert.throws(()=>validateBackup({format:"PaisaExpenseTracker",version:1,transactions:[]}),/missing the categories collection/);
  const malformed=validBackup();
  malformed.transactions[0].amountMinor=-1;
  assert.throws(()=>validateBackup(malformed),/Invalid data in transactions/);
  const duplicate=validBackup();
  duplicate.categories.push({...duplicate.categories[0]});
  assert.throws(()=>validateBackup(duplicate),/Duplicate record ID/);
  const unsafeId=validBackup();
  unsafeId.transactions[0].id='"><span data-qa-marker="injected"></span>';
  assert.throws(()=>validateBackup(unsafeId),/Invalid record in transactions/);
  const unsafeColor=validBackup();
  unsafeColor.accounts[0].color="red;background-image:url(https://example.invalid/marker)";
  assert.throws(()=>validateBackup(unsafeColor),/Invalid data in accounts/);
});
