import { ExpenseDatabase } from "./database.js";
import { uid, toMinor, escapeHtml, csvCell, formatMoney, formatDate, today, monthKey, isConfirmed } from "./utils.js";
import { nextRecurringDate } from "./recurring.js";
import { validateBackup } from "./backup.js";

const db = new ExpenseDatabase();
const state = {transactions:[],categories:[],accounts:[],budgets:[],recurring:[],goals:[],settings:null};
const $ = selector => document.querySelector(selector);
const safeColor = (value,fallback="#6757d9") => typeof value==="string"&&/^#[\da-f]{6}$/i.test(value)?value:fallback;
let modalReturnFocus=null;

async function loadData() {
  [state.transactions,state.categories,state.accounts,state.budgets,state.recurring,state.goals] =
    await Promise.all(["transactions","categories","accounts","budgets","recurringTransactions","savingsGoals"].map(name=>db.all(name)));
  state.settings = (await db.get("settings","preferences")) || {id:"preferences",currency:"INR",dateFormat:"DD/MM/YYYY",theme:"light",defaultAccount:""};
}

function toast(message,type="success") {
  const node=document.createElement("div");
  node.className=`toast ${type==="error"?"error":""}`;
  node.textContent=message;
  $("#toastStack").append(node);
  setTimeout(()=>node.remove(),3500);
}

function activeItems(rows) { return rows.filter(row=>!row.deleted); }
function categoryName(id) { return state.categories.find(c=>c.id===id)?.name || "Uncategorized"; }
function accountName(id) { return state.accounts.find(a=>a.id===id)?.name || "Deleted account"; }
function visibleAccounts() { return activeItems(state.accounts); }

function applyTheme() {
  document.body.classList.toggle("dark",state.settings.theme==="dark");
  $("#themeButton").textContent=state.settings.theme==="dark"?"☀":"☾";
  localStorage.setItem("paisa-theme",state.settings.theme);
}

function navigate(view) {
  document.querySelectorAll(".view").forEach(node=>node.classList.remove("active"));
  document.querySelectorAll(".nav-item").forEach(node=>node.classList.toggle("active",node.dataset.view===view));
  $(`#view-${view}`).classList.add("active");
  const names={dashboard:"Dashboard",transactions:"Transactions",accounts:"Accounts",categories:"Categories",budgets:"Budgets",recurring:"Recurring",reports:"Reports",goals:"Savings Goals",settings:"Settings"};
  $("#pageTitle").textContent=names[view];
  $("#sidebar").classList.remove("open");
  if(view==="dashboard") renderDashboard();
  if(view==="transactions") renderTransactions();
  if(view==="accounts") renderAccounts();
  if(view==="categories") renderCategories();
  if(view==="budgets") renderBudgets();
  if(view==="recurring") renderRecurring();
  if(view==="reports") renderReports();
  if(view==="goals") renderGoals();
  if(view==="settings") renderSettings();
}

function monthTransactions() {
  const key=monthKey(today());
  return state.transactions.filter(t=>t.date?.startsWith(key));
}

function accountBalance(accountId) {
  const account=state.accounts.find(a=>a.id===accountId);
  let balance=account?.openingBalanceMinor||0;
  state.transactions.forEach(t=>{
    if(t.type==="income" && t.accountId===accountId) balance+=t.amountMinor;
    if(t.type==="expense" && t.accountId===accountId) balance-=t.amountMinor;
    if(t.type==="transfer") {
      if(t.accountId===accountId) balance-=t.amountMinor;
      if(t.destinationAccountId===accountId) balance+=t.amountMinor;
    }
  });
  return balance;
}

function totalBalance() { return state.accounts.reduce((sum,a)=>sum+accountBalance(a.id),0); }

function renderDashboard() {
  const monthly=monthTransactions();
  const income=monthly.filter(t=>t.type==="income").reduce((s,t)=>s+t.amountMinor,0);
  const expenses=monthly.filter(t=>t.type==="expense").reduce((s,t)=>s+t.amountMinor,0);
  const balance=totalBalance();
  $("#statBalance").textContent=formatMoney(balance,state.settings.currency);
  $("#statIncome").textContent=formatMoney(income,state.settings.currency);
  $("#statExpenses").textContent=formatMoney(expenses,state.settings.currency);
  $("#statNet").textContent=formatMoney(income-expenses,state.settings.currency);
  $("#incomeSub").textContent=`${new Date().toLocaleString(undefined,{month:"long"})} income`;

  const month=monthKey(today());
  const monthlyBudget=state.budgets.find(b=>b.month===month&&!b.categoryId) || state.settings.budgetLimitMinor;
  const limit=typeof monthlyBudget==="number"?monthlyBudget:monthlyBudget?.limitMinor;
  if(limit) {
    const percent=Math.round(expenses/limit*100);
    $("#budgetTitle").textContent=`${percent}% used`;
    $("#budgetProgress").innerHTML=`<div class="progress-row"><div class="progress-label"><span>${formatMoney(expenses,state.settings.currency)} spent</span><b>${formatMoney(limit,state.settings.currency)}</b></div><div class="progress-track"><div class="progress-fill ${percent>100?"over":""}" style="width:${Math.min(percent,100)}%"></div></div><p class="muted">${formatMoney(Math.max(limit-expenses,0),state.settings.currency)} remaining</p></div>`;
  } else {
    $("#budgetTitle").textContent="No budget set";
    $("#budgetProgress").innerHTML=`<div class="empty-state"><p>Set a monthly limit to track spending.</p><button class="text-button" data-go="budgets">Create budget</button></div>`;
  }

  const totals=new Map();
  monthly.filter(t=>t.type==="expense").forEach(t=>totals.set(t.categoryId,(totals.get(t.categoryId)||0)+t.amountMinor));
  const top=[...totals.entries()].sort((a,b)=>b[1]-a[1]).slice(0,5);
  const colors=["#6757d9","#16a085","#f06464","#eea64c","#4a90e2"];
  $("#topCategories").innerHTML=top.length?top.map(([id,amount],i)=>`<div class="donut-row"><i class="swatch" style="background:${colors[i%colors.length]}"></i><b>${escapeHtml(categoryName(id))}</b><span>${formatMoney(amount,state.settings.currency)}</span></div>`).join(""):`<div class="empty-state">No expense activity this month</div>`;

  const recent=[...state.transactions].sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt-a.createdAt).slice(0,6);
  $("#recentTable").innerHTML=recent.length?recent.map(tx=>`
    <tr><td><div class="txn-main"><span class="txn-icon">${tx.type==="income"?"↙":tx.type==="transfer"?"⇄":"↗"}</span><div><b>${escapeHtml(tx.merchant||tx.description||categoryName(tx.categoryId))}</b><small>${escapeHtml(tx.description||tx.type)}</small></div></div></td>
    <td>${escapeHtml(tx.type==="transfer"?"Transfer":categoryName(tx.categoryId))}</td><td>${formatDate(tx.date,state.settings.dateFormat)}</td><td class="right amount-${tx.type}">${tx.type==="expense"?"-":tx.type==="income"?"+":""}${formatMoney(tx.amountMinor,state.settings.currency)}</td></tr>`).join(""):`<tr><td colspan="4"><div class="empty-state">No transactions yet</div></td></tr>`;
  drawTrendChart();
}

function drawTrendChart() {
  const canvas=$("#trendChart"); if(!canvas) return;
  const range=Number($("#trendRange")?.value||6), ctx=canvas.getContext("2d");
  const rect=canvas.getBoundingClientRect(); canvas.width=Math.max(rect.width,300)*devicePixelRatio; canvas.height=220*devicePixelRatio; ctx.scale(devicePixelRatio,devicePixelRatio);
  const width=canvas.width/devicePixelRatio,height=220,padding={l:42,r:12,t:10,b:28};
  const data=[]; const now=new Date();
  for(let i=range-1;i>=0;i--){const d=new Date(now.getFullYear(),now.getMonth()-i,1);const key=monthKey(d);const expenses=state.transactions.filter(t=>t.type==="expense"&&t.date?.startsWith(key)).reduce((s,t)=>s+t.amountMinor,0);data.push({label:d.toLocaleString(undefined,{month:"short"}),value:expenses/100});}
  ctx.clearRect(0,0,width,height); const max=Math.max(...data.map(d=>d.value),1)*1.15;
  ctx.strokeStyle=getComputedStyle(document.body).getPropertyValue("--line");ctx.fillStyle=getComputedStyle(document.body).getPropertyValue("--muted");ctx.font="10px DM Sans";
  for(let i=0;i<4;i++){const y=padding.t+(height-padding.t-padding.b)*i/3;ctx.beginPath();ctx.moveTo(padding.l,y);ctx.lineTo(width-padding.r,y);ctx.stroke();ctx.fillText(Math.round(max*(3-i)/3).toLocaleString(),4,y+3);}
  const plotW=width-padding.l-padding.r,plotH=height-padding.t-padding.b,step=plotW/Math.max(data.length-1,1);
  ctx.beginPath();data.forEach((d,i)=>{const x=padding.l+i*step,y=padding.t+plotH-d.value/max*plotH;i?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.strokeStyle="#6757d9";ctx.lineWidth=3;ctx.stroke();
  data.forEach((d,i)=>{const x=padding.l+i*step,y=padding.t+plotH-d.value/max*plotH;ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fillStyle="#6757d9";ctx.fill();ctx.fillStyle=getComputedStyle(document.body).getPropertyValue("--muted");ctx.fillText(d.label,x-10,height-7)});
}

function options(rows,valueKey="id",labelKey="name",empty="",selected="") { return `${empty?`<option value="">${empty}</option>`:""}${activeItems(rows).map(r=>`<option value="${escapeHtml(r[valueKey])}" ${r[valueKey]===selected?"selected":""}>${escapeHtml(r[labelKey])}</option>`).join("")}`; }

function openModal(type,item=null) {
  modalReturnFocus=document.activeElement;
  $("#modalBackdrop").hidden=false;
  const titles={transaction:item?"Edit transaction":"Add transaction",account:item?"Edit account":"Add account",category:item?"Edit category":"Add category",budget:item?"Edit budget":"Set budget",recurring:item?"Edit recurring":"Add recurring",goal:item?"Edit savings goal":"Add savings goal"};
  $("#modalTitle").textContent=titles[type];
  let body="";
  if(type==="transaction") {
    const tx=item||{type:"expense",date:today(),time:"",amountMinor:0,accountId:state.settings.defaultAccount||visibleAccounts()[0]?.id||"",categoryId:"",description:"",merchant:"",notes:"",destinationAccountId:""};
    const expenseCategories=activeItems(state.categories).filter(c=>c.type==="expense");
    const incomeCategories=activeItems(state.categories).filter(c=>c.type==="income");
    body=`<form class="modal-form" id="entityForm" data-type="transaction" data-id="${escapeHtml(item?.id||"")}">
      <label>Type<select name="type" id="txType"><option value="expense" ${tx.type==="expense"?"selected":""}>Expense</option><option value="income" ${tx.type==="income"?"selected":""}>Income</option><option value="transfer" ${tx.type==="transfer"?"selected":""}>Transfer</option></select></label>
      <label>Amount (₹)<input name="amount" type="number" min="0.01" step="0.01" value="${item?tx.amountMinor/100:""}" required></label>
      <label>Date<input name="date" type="date" value="${tx.date}" required></label><label>Time <span>(optional)</span><input name="time" type="time" value="${tx.time||""}"></label>
      <label id="sourceAccountLabel">Account<select name="accountId">${options(visibleAccounts(),"id","name")}</select></label>
      <label id="destinationAccountLabel" class="${tx.type==="transfer"?"":"full"}" ${tx.type==="transfer"?"":"hidden"}>Destination account<select name="destinationAccountId">${options(visibleAccounts(),"id","name")}</select></label>
      <label id="categoryLabel" ${tx.type==="transfer"?"hidden":""}>Category<select name="categoryId">${[...(tx.type==="income"?incomeCategories:expenseCategories)].map(c=>`<option value="${escapeHtml(c.id)}" ${tx.categoryId===c.id?"selected":""}>${escapeHtml(c.name)}</option>`).join("")}</select></label>
      <label>Merchant / Payee<input name="merchant" value="${escapeHtml(tx.merchant||"")}" placeholder="Optional"></label>
      <label class="full">Description<input name="description" value="${escapeHtml(tx.description||"")}" placeholder="Optional"></label>
      <label class="full">Notes<textarea name="notes">${escapeHtml(tx.notes||"")}</textarea></label>
      <div class="modal-actions full"><button type="button" class="secondary-button" id="cancelModal">Cancel</button><button class="primary-button" type="submit">${item?"Save changes":"Add transaction"}</button></div></form>`;
  } else if(type==="account") {
    const a=item||{name:"",type:"Bank account",openingBalanceMinor:0,color:"#6757d9"};
    body=`<form class="modal-form" id="entityForm" data-type="account" data-id="${escapeHtml(item?.id||"")}"><label class="full">Account name<input name="name" value="${escapeHtml(a.name)}" required></label><label>Account type<select name="type">${["Cash","Bank account","Savings account","Credit card","Custom"].map(v=>`<option ${a.type===v?"selected":""}>${v}</option>`).join("")}</select></label><label>Opening balance<input name="opening" type="number" step="0.01" value="${a.openingBalanceMinor/100}"></label><label>Color<input name="color" type="color" value="${safeColor(a.color)}"></label><div class="modal-actions full"><button type="button" class="secondary-button" id="cancelModal">Cancel</button><button class="primary-button" type="submit">Save account</button></div></form>`;
  } else if(type==="category") {
    const c=item||{name:"",type:"expense",icon:"↗",color:"#6757d9"};
    body=`<form class="modal-form" id="entityForm" data-type="category" data-id="${escapeHtml(item?.id||"")}"><label class="full">Category name<input name="name" value="${escapeHtml(c.name)}" required></label><label>Type<select name="type"><option value="expense" ${c.type==="expense"?"selected":""}>Expense</option><option value="income" ${c.type==="income"?"selected":""}>Income</option></select></label><label>Icon<input name="icon" maxlength="3" value="${escapeHtml(c.icon)}"></label><label>Color<input name="color" type="color" value="${safeColor(c.color)}"></label><label class="full">Optional subcategory<input name="subcategory" value="${escapeHtml(c.subcategory||"")}" placeholder="e.g. Dining or Fuel"></label><div class="modal-actions full"><button type="button" class="secondary-button" id="cancelModal">Cancel</button><button class="primary-button" type="submit">Save category</button></div></form>`;
  } else if(type==="budget") {
    const b=item||{month:monthKey(today()),limitMinor:0,categoryId:""};
    body=`<form class="modal-form" id="entityForm" data-type="budget" data-id="${escapeHtml(item?.id||"")}"><label>Month<input name="month" type="month" value="${b.month}" required></label><label>Limit (₹)<input name="limit" type="number" min="0.01" step="0.01" value="${b.limitMinor?b.limitMinor/100:""}" required></label><label class="full">Category <small>(leave empty for monthly budget)</small><select name="categoryId"><option value="">Overall monthly budget</option>${activeItems(state.categories).filter(c=>c.type==="expense").map(c=>`<option value="${escapeHtml(c.id)}" ${b.categoryId===c.id?"selected":""}>${escapeHtml(c.name)}</option>`).join("")}</select></label><div class="modal-actions full"><button type="button" class="secondary-button" id="cancelModal">Cancel</button><button class="primary-button" type="submit">Save budget</button></div></form>`;
  } else if(type==="recurring") {
    const r=item||{name:"",type:"expense",amountMinor:0,frequency:"monthly",nextDate:today(),accountId:state.settings.defaultAccount||"",categoryId:""};
    body=`<form class="modal-form" id="entityForm" data-type="recurring" data-id="${escapeHtml(item?.id||"")}"><label class="full">Name<input name="name" value="${escapeHtml(r.name)}" required></label><label>Type<select name="type"><option value="expense" ${r.type==="expense"?"selected":""}>Expense</option><option value="income" ${r.type==="income"?"selected":""}>Income</option></select></label><label>Amount (₹)<input name="amount" type="number" min="0.01" step="0.01" value="${r.amountMinor/100}" required></label><label>Frequency<select name="frequency">${["daily","weekly","monthly","yearly"].map(v=>`<option ${r.frequency===v?"selected":""}>${v}</option>`).join("")}</select></label><label>Next date<input name="nextDate" type="date" value="${r.nextDate}" required></label><label>Account<select name="accountId">${options(visibleAccounts(),"id","name","",r.accountId)}</select></label><label class="full">Category<select name="categoryId">${activeItems(state.categories).map(c=>`<option value="${escapeHtml(c.id)}" ${r.categoryId===c.id?"selected":""}>${escapeHtml(c.name)}</option>`).join("")}</select></label><div class="modal-actions full"><button type="button" class="secondary-button" id="cancelModal">Cancel</button><button class="primary-button" type="submit">Save recurring</button></div></form>`;
  } else if(type==="goal") {
    const g=item||{name:"",targetMinor:0,savedMinor:0,targetDate:"",icon:"◇"};
    body=`<form class="modal-form" id="entityForm" data-type="goal" data-id="${escapeHtml(item?.id||"")}"><label class="full">Goal name<input name="name" value="${escapeHtml(g.name)}" required></label><label>Target amount (₹)<input name="target" type="number" min="0.01" step="0.01" value="${g.targetMinor/100}" required></label><label>Saved amount (₹)<input name="saved" type="number" min="0" step="0.01" value="${g.savedMinor/100}"></label><label class="full">Target date<input name="targetDate" type="date" value="${g.targetDate||""}"></label><div class="modal-actions full"><button type="button" class="secondary-button" id="cancelModal">Cancel</button><button class="primary-button" type="submit">Save goal</button></div></form>`;
  }
  $("#modalBody").innerHTML=body;
  if(type==="transaction"){
    const tx=item||{accountId:state.settings.defaultAccount||visibleAccounts()[0]?.id||"",destinationAccountId:visibleAccounts()[1]?.id||""};
    if(tx.accountId) $("#entityForm").elements.accountId.value=tx.accountId;
    if(tx.destinationAccountId) $("#entityForm").elements.destinationAccountId.value=tx.destinationAccountId;
  }
  if(type==="account"&&item) $("#entityForm").elements.type.value=item.type;
  $("#cancelModal")?.addEventListener("click",closeModal);
  $("#entityForm").addEventListener("submit",saveEntity);
  $("#txType")?.addEventListener("change",updateTransactionForm);
  $("#entityForm").querySelector('input:not([type="hidden"]),select,textarea,button')?.focus();
}

function closeModal(){
  $("#modalBackdrop").hidden=true; $("#modalBody").innerHTML="";
  const returnFocus=modalReturnFocus;modalReturnFocus=null;
  if(returnFocus?.isConnected)returnFocus.focus();
}
function updateTransactionForm(event){
  const type=event.target.value, form=event.target.form;
  const categoryLabel=form.querySelector("#categoryLabel"), destination=form.querySelector("#destinationAccountLabel");
  categoryLabel.hidden=type==="transfer";destination.hidden=type!=="transfer";
  const categories=activeItems(state.categories).filter(c=>c.type===type); if(type!=="transfer") form.elements.categoryId.innerHTML=categories.map(c=>`<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join("");
}

async function saveEntity(event) {
  event.preventDefault();
  const form=event.target;
  if(form.dataset.saving==="true")return;
  form.dataset.saving="true";
  const submitButton=form.querySelector('button[type="submit"]');
  if(submitButton)submitButton.disabled=true;
  const data=new FormData(form),type=form.dataset.type,id=form.dataset.id;
  try {
    if(type==="transaction"){
      const txType=data.get("type"),amount=toMinor(data.get("amount")),accountId=data.get("accountId");
      if(txType==="transfer"&&accountId===data.get("destinationAccountId")) throw new Error("Choose two different accounts for a transfer.");
      if(!accountId) throw new Error("Select an account.");
      const tx={id:id||uid("tx"),type:txType,amountMinor:amount,date:data.get("date"),time:data.get("time"),accountId,categoryId:txType==="transfer"?"":data.get("categoryId"),destinationAccountId:txType==="transfer"?data.get("destinationAccountId"):"",merchant:data.get("merchant"),description:data.get("description"),notes:data.get("notes"),createdAt:id?(await db.get("transactions",id))?.createdAt||Date.now():Date.now(),modifiedAt:Date.now()};
      await db.put("transactions",tx);
    } else if(type==="account"){
      const row={id:id||uid("account"),name:data.get("name").trim(),type:data.get("type"),openingBalanceMinor:toMinor(data.get("opening")||0,{allowNegative:true}),currency:state.settings.currency,color:data.get("color"),deleted:false,createdAt:id?(await db.get("accounts",id))?.createdAt||Date.now():Date.now()};
      await db.put("accounts",row);
    } else if(type==="category"){
      const row={id:id||uid("cat"),name:data.get("name").trim(),type:data.get("type"),icon:data.get("icon").trim()||"•",color:data.get("color"),subcategory:data.get("subcategory").trim(),deleted:false};
      await db.put("categories",row);
    } else if(type==="budget"){
      const duplicate=state.budgets.find(b=>b.id!==id&&b.month===data.get("month")&&(b.categoryId||"")===data.get("categoryId"));
      if(duplicate)throw new Error("A budget already exists for this month and category.");
      const row={id:id||uid("budget"),month:data.get("month"),limitMinor:toMinor(data.get("limit")),categoryId:data.get("categoryId"),modifiedAt:Date.now()};
      await db.put("budgets",row);
    } else if(type==="recurring"){
      const nextDate=data.get("nextDate");
      const row={id:id||uid("recur"),name:data.get("name").trim(),type:data.get("type"),amountMinor:toMinor(data.get("amount")),frequency:data.get("frequency"),nextDate,anchorDay:Number(nextDate.slice(8,10)),anchorMonth:Number(nextDate.slice(5,7)),accountId:data.get("accountId"),categoryId:data.get("categoryId"),deleted:false};
      await db.put("recurringTransactions",row);
    } else if(type==="goal"){
      const row={id:id||uid("goal"),name:data.get("name").trim(),targetMinor:toMinor(data.get("target")),savedMinor:toMinor(data.get("saved")||0),targetDate:data.get("targetDate"),icon:"◇",deleted:false};
      await db.put("savingsGoals",row);
    }
    closeModal(); await loadData(); const view=id?"":type; refreshCurrentView(); toast(type==="transaction"?"Transaction saved":`${type[0].toUpperCase()+type.slice(1)} saved`);
  } catch(error){
    form.dataset.saving="false";
    if(submitButton)submitButton.disabled=false;
    toast(error.message,"error");
  }
}

function refreshCurrentView(){
  const active=document.querySelector(".view.active");
  if(!active)return;
  navigate(active.id.replace("view-",""));
}

function renderTransactions(){
  const search=$("#transactionSearch").value?.toLowerCase()||"", type=$("#filterType").value, account=$("#filterAccount").value, category=$("#filterCategory").value, start=$("#filterStart").value,end=$("#filterEnd").value,sort=$("#sortTransactions").value;
  $("#filterAccount").innerHTML=`<option value="">All accounts</option>${visibleAccounts().map(a=>`<option value="${escapeHtml(a.id)}" ${account===a.id?"selected":""}>${escapeHtml(a.name)}</option>`).join("")}`;
  $("#filterCategory").innerHTML=`<option value="">All categories</option>${activeItems(state.categories).map(c=>`<option value="${escapeHtml(c.id)}" ${category===c.id?"selected":""}>${escapeHtml(c.name)}</option>`).join("")}`;
  let rows=[...state.transactions];
  rows=rows.filter(t=>(!search||`${t.merchant||""} ${t.description||""} ${categoryName(t.categoryId)}`.toLowerCase().includes(search))&&(!type||t.type===type)&&(!account||t.accountId===account||t.destinationAccountId===account)&&(!category||t.categoryId===category)&&(!start||t.date>=start)&&(!end||t.date<=end));
  rows.sort((a,b)=>sort==="date-asc"?a.date.localeCompare(b.date):sort==="amount-desc"?b.amountMinor-a.amountMinor:sort==="amount-asc"?a.amountMinor-b.amountMinor:b.date.localeCompare(a.date)||b.createdAt-a.createdAt);
  $("#transactionsTable").innerHTML=rows.length?rows.map(t=>`
    <tr><td><div class="txn-main"><span class="txn-icon">${t.type==="income"?"↙":t.type==="transfer"?"⇄":"↗"}</span><div><b>${escapeHtml(t.merchant||t.description||categoryName(t.categoryId))}</b><small>${escapeHtml(t.notes||t.description||t.type)}</small></div></div></td>
    <td>${escapeHtml(t.type)}</td><td>${escapeHtml(t.type==="transfer"?"-":categoryName(t.categoryId))}</td><td>${escapeHtml(t.type==="transfer"?`${accountName(t.accountId)} → ${accountName(t.destinationAccountId)}`:accountName(t.accountId))}</td><td>${formatDate(t.date,state.settings.dateFormat)}</td><td class="right amount-${t.type}">${t.type==="expense"?"-":t.type==="income"?"+":""}${formatMoney(t.amountMinor,state.settings.currency)}</td>
    <td><div class="row-actions"><button data-edit-transaction="${escapeHtml(t.id)}" aria-label="Edit transaction">✎</button><button data-delete-transaction="${escapeHtml(t.id)}" aria-label="Delete transaction">⌫</button></div></td></tr>`).join(""):`<tr><td colspan="7"><div class="empty-state">No transactions match your filters</div></td></tr>`;
}

function renderAccounts(){
  $("#accountsGrid").innerHTML=visibleAccounts().length?visibleAccounts().map(a=>{
    const balance=accountBalance(a.id);
    const color=safeColor(a.color);
    return `<article class="entity-card"><div class="entity-head"><span class="entity-icon" style="background:${color}20;color:${color}">▤</span><button class="text-button" data-edit-account="${escapeHtml(a.id)}">Edit</button></div><h3>${escapeHtml(a.name)}</h3><p>${escapeHtml(a.type)}</p><p class="big">${formatMoney(balance,state.settings.currency)}</p><div class="card-actions"><button data-history-account="${escapeHtml(a.id)}">View history</button><button data-delete-account="${escapeHtml(a.id)}">Delete</button></div></article>`;
  }).join(""):`<div class="empty-state">No accounts yet</div>`;
}

function renderCategories(){
  const groups=[["expense","Expense categories"],["income","Income categories"]];
  $("#categoriesGrid").innerHTML=groups.map(([type,title])=>`<article class="category-column"><div class="panel-head"><h3>${title}</h3></div>${activeItems(state.categories).filter(c=>c.type===type).map(c=>`
    <div class="category-item"><span class="category-dot" style="background:${safeColor(c.color)}20;color:${safeColor(c.color)}">${escapeHtml(c.icon)}</span><div><b>${escapeHtml(c.name)}</b><small>${c.subcategory?"Subcategory":""}</small></div><button data-edit-category="${escapeHtml(c.id)}" aria-label="Edit category">✎</button><button data-delete-category="${escapeHtml(c.id)}" aria-label="Delete category">⌫</button></div>`).join("")||'<div class="empty-state">No categories</div>'}</article>`).join("");
}

function renderBudgets(){
  const key=monthKey(today());
  const budgets=state.budgets.filter(b=>b.month===key);
  $("#budgetsGrid").innerHTML=budgets.length?budgets.map(b=>{
    const spent=state.transactions.filter(t=>t.type==="expense"&&t.date.startsWith(key)&&(!b.categoryId||t.categoryId===b.categoryId)).reduce((s,t)=>s+t.amountMinor,0);
    const percent=Math.round(spent/b.limitMinor*100),name=b.categoryId?categoryName(b.categoryId):"Overall monthly budget";
    return `<article class="entity-card"><div class="entity-head"><span class="entity-icon" style="background:#efedff;color:#6757d9">◎</span><button class="text-button" data-edit-budget="${escapeHtml(b.id)}">Edit</button></div><h3>${escapeHtml(name)}</h3><p>${new Date().toLocaleString(undefined,{month:"long",year:"numeric"})}</p><div class="progress-row"><div class="progress-label"><span>${formatMoney(spent,state.settings.currency)}</span><b>${formatMoney(b.limitMinor,state.settings.currency)}</b></div><div class="progress-track"><div class="progress-fill ${percent>100?"over":""}" style="width:${Math.min(percent,100)}%"></div></div></div><p>${percent}% used · ${formatMoney(Math.max(b.limitMinor-spent,0),state.settings.currency)} remaining</p><div class="card-actions"><button data-delete-budget="${escapeHtml(b.id)}">Delete</button></div></article>`;
  }).join(""):`<div class="empty-state">No budgets set for this month</div>`;
}

function renderRecurring(){
  $("#recurringGrid").innerHTML=activeItems(state.recurring).length?activeItems(state.recurring).map(r=>`
    <article class="entity-card"><div class="entity-head"><span class="entity-icon" style="background:#efedff;color:#6757d9">↻</span><button class="text-button" data-edit-recurring="${escapeHtml(r.id)}">Edit</button></div><h3>${escapeHtml(r.name)}</h3><p class="big">${formatMoney(r.amountMinor,state.settings.currency)}</p><p>${escapeHtml(r.frequency)} · Next ${formatDate(r.nextDate,state.settings.dateFormat)}</p><p>${escapeHtml(accountName(r.accountId))}</p><div class="card-actions"><button data-delete-recurring="${escapeHtml(r.id)}">Delete</button></div></article>`).join(""):`<div class="empty-state">No recurring transactions</div>`;
}

function periodTransactions(){
  const period=$("#reportPeriod")?.value||"month", now=today();
  if(period==="all")return [...state.transactions];
  if(period==="daily")return state.transactions.filter(t=>t.date===now);
  if(period==="weekly"){
    const start=new Date(`${now}T12:00:00`);
    start.setDate(start.getDate()-6);
    const startDate=`${start.getFullYear()}-${String(start.getMonth()+1).padStart(2,"0")}-${String(start.getDate()).padStart(2,"0")}`;
    return state.transactions.filter(t=>t.date>=startDate&&t.date<=now);
  }
  if(period==="month"){const key=now.slice(0,7);return state.transactions.filter(t=>t.date.startsWith(key));}
  if(period==="quarter"){const d=new Date(`${now}T12:00:00`),start=new Date(d.getFullYear(),Math.floor(d.getMonth()/3)*3,1),startDate=`${start.getFullYear()}-${String(start.getMonth()+1).padStart(2,"0")}-${String(start.getDate()).padStart(2,"0")}`;return state.transactions.filter(t=>t.date>=startDate&&t.date<=now);}
  const year=now.slice(0,4);return state.transactions.filter(t=>t.date.startsWith(year)&&t.date<=now);
}

function renderReports(){
  const rows=periodTransactions(),income=rows.filter(t=>t.type==="income").reduce((s,t)=>s+t.amountMinor,0),expenses=rows.filter(t=>t.type==="expense").reduce((s,t)=>s+t.amountMinor,0);
  $("#reportSavings").textContent=`${income?Math.round((income-expenses)/income*100):0}%`;
  const period=$("#reportPeriod").value,now=today();
  const startOfPeriod=period==="daily"?now:period==="weekly"?(()=>{const d=new Date(`${now}T12:00:00`);d.setDate(d.getDate()-6);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;})():period==="month"?`${now.slice(0,7)}-01`:period==="quarter"?(()=>{const d=new Date(`${now}T12:00:00`),start=new Date(d.getFullYear(),Math.floor(d.getMonth()/3)*3,1);return `${start.getFullYear()}-${String(start.getMonth()+1).padStart(2,"0")}-01`;})():period==="year"?`${now.slice(0,4)}-01-01`:rows.reduce((oldest,row)=>row.date<oldest?row.date:oldest,now);
  const days=Math.max(1,Math.floor((Date.parse(`${now}T12:00:00Z`)-Date.parse(`${startOfPeriod}T12:00:00Z`))/86400000)+1);
  $("#reportAverage").textContent=formatMoney(Math.round(expenses/days),state.settings.currency);
  const largest=rows.filter(t=>t.type==="expense").sort((a,b)=>b.amountMinor-a.amountMinor)[0];
  $("#reportLargest").textContent=largest?formatMoney(largest.amountMinor,state.settings.currency):formatMoney(0,state.settings.currency);
  drawIncomeExpenseChart(income,expenses);drawCategoryChart(rows);
  const months=[];
  for(let i=5;i>=0;i--){const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-i);const key=monthKey(d);const inc=state.transactions.filter(t=>t.type==="income"&&t.date.startsWith(key)).reduce((s,t)=>s+t.amountMinor,0),exp=state.transactions.filter(t=>t.type==="expense"&&t.date.startsWith(key)).reduce((s,t)=>s+t.amountMinor,0);months.push({key,inc,exp});}
  $("#monthlyComparison").innerHTML=`<div class="table-wrap"><table><thead><tr><th>Month</th><th class="right">Income</th><th class="right">Expenses</th><th class="right">Net</th></tr></thead><tbody>${months.map(m=>`<tr><td>${escapeHtml(m.key)}</td><td class="right amount-income">${formatMoney(m.inc,state.settings.currency)}</td><td class="right amount-expense">${formatMoney(m.exp,state.settings.currency)}</td><td class="right">${formatMoney(m.inc-m.exp,state.settings.currency)}</td></tr>`).join("")}</tbody></table></div>`;
}

function setupCanvas(canvas){const rect=canvas.getBoundingClientRect();canvas.width=Math.max(rect.width,280)*devicePixelRatio;canvas.height=Number(canvas.height||240)*devicePixelRatio;const ctx=canvas.getContext("2d");ctx.scale(devicePixelRatio,devicePixelRatio);return ctx;}
function drawIncomeExpenseChart(income,expenses){
  const canvas=$("#incomeExpenseChart"),ctx=setupCanvas(canvas),w=canvas.width/devicePixelRatio,h=canvas.height/devicePixelRatio,pad=34,max=Math.max(income,expenses,1)/100;
  ctx.clearRect(0,0,w,h);[{label:"Income",value:income/100,color:"#16a085"},{label:"Expenses",value:expenses/100,color:"#f06464"}].forEach((d,i)=>{const x=pad+i*(w-pad*2)/2+25,barW=70,barH=(h-pad*2)*d.value/max;ctx.fillStyle=d.color;ctx.fillRect(x,h-pad-barH,barW,barH);ctx.fillStyle=getComputedStyle(document.body).getPropertyValue("--text");ctx.textAlign="center";ctx.fillText(d.label,x+barW/2,h-8);ctx.fillText(formatMoney(d.value*100,state.settings.currency),x+barW/2,h-pad-barH-8)});
}
function drawCategoryChart(rows){
  const canvas=$("#categoryChart"),ctx=setupCanvas(canvas),w=canvas.width/devicePixelRatio,h=canvas.height/devicePixelRatio;
  ctx.clearRect(0,0,w,h);const totals=new Map();rows.filter(t=>t.type==="expense").forEach(t=>totals.set(t.categoryId,(totals.get(t.categoryId)||0)+t.amountMinor));const data=[...totals.entries()].sort((a,b)=>b[1]-a[1]).slice(0,7);if(!data.length){ctx.fillStyle=getComputedStyle(document.body).getPropertyValue("--muted");ctx.textAlign="center";ctx.fillText("No expense data",w/2,h/2);return;}const total=data.reduce((s,d)=>s+d[1],0),colors=["#6757d9","#16a085","#f06464","#eea64c","#4a90e2","#9b72cf","#4bb9b1"];let start=-Math.PI/2,cx=w*.32,cy=h*.5,r=Math.min(w*.22,h*.34);
  data.forEach(([id,value],i)=>{const angle=value/total*Math.PI*2;ctx.beginPath();ctx.moveTo(cx,cy);ctx.arc(cx,cy,r,start,start+angle);ctx.closePath();ctx.fillStyle=colors[i%colors.length];ctx.fill();start+=angle});
  ctx.textAlign="left";ctx.font="12px DM Sans";data.forEach(([id,value],i)=>{const y=40+i*26;ctx.fillStyle=colors[i%colors.length];ctx.fillRect(w*.58,y-10,10,10);ctx.fillStyle=getComputedStyle(document.body).getPropertyValue("--text");ctx.fillText(`${categoryName(id)}  ${Math.round(value/total*100)}%`,w*.58+16,y)});
}

function renderGoals(){
  $("#goalsGrid").innerHTML=activeItems(state.goals).length?activeItems(state.goals).map(g=>{
    const percent=Math.round(g.savedMinor/g.targetMinor*100);
    return `<article class="entity-card"><div class="entity-head"><span class="entity-icon" style="background:#fff6df;color:#c88a22">◇</span><button class="text-button" data-edit-goal="${escapeHtml(g.id)}">Edit</button></div><h3>${escapeHtml(g.name)}</h3><p class="goal-target"><b>${formatMoney(g.savedMinor,state.settings.currency)}</b> of ${formatMoney(g.targetMinor,state.settings.currency)}</p><div class="progress-row"><div class="progress-label"><span>${percent}% complete</span><b>${g.targetDate?formatDate(g.targetDate,state.settings.dateFormat):"No target date"}</b></div><div class="progress-track"><div class="progress-fill ${percent>=100?"":" "}" style="width:${Math.min(percent,100)}%"></div></div></div><div class="card-actions"><button data-delete-goal="${escapeHtml(g.id)}">Delete</button></div></article>`;
  }).join(""):`<div class="empty-state">No savings goals yet</div>`;
}

function renderSettings(){
  const form=$("#settingsForm");
  form.elements.currency.value=state.settings.currency;
  form.elements.dateFormat.value=state.settings.dateFormat;
  $("#defaultAccountSetting").innerHTML=`<option value="">No default</option>${visibleAccounts().map(a=>`<option value="${escapeHtml(a.id)}" ${state.settings.defaultAccount===a.id?"selected":""}>${escapeHtml(a.name)}</option>`).join("")}`;
  form.elements.defaultAccount.value=state.settings.defaultAccount||"";
}

async function processRecurring(){
  const now=today();
  let changed=false;
  for(const recurring of activeItems(state.recurring)){
    let next=recurring.nextDate;
    while(next<=now){
      const duplicate=state.transactions.find(t=>t.recurringId===recurring.id&&t.date===next);
      if(!duplicate){
        const tx={id:`recur-${recurring.id}-${next}`,type:recurring.type,amountMinor:recurring.amountMinor,date:next,time:"",accountId:recurring.accountId,destinationAccountId:"",categoryId:recurring.categoryId,merchant:recurring.name,description:`Recurring: ${recurring.name}`,notes:"",recurringId:recurring.id,createdAt:Date.now(),modifiedAt:Date.now()};
        await db.put("transactions",tx);changed=true;
      }
      next=nextRecurringDate(next,recurring.frequency,recurring.anchorDay||Number(recurring.nextDate.slice(8,10)),recurring.anchorMonth||Number(recurring.nextDate.slice(5,7)));
    }
    if(next!==recurring.nextDate){await db.put("recurringTransactions",{...recurring,nextDate:next,anchorDay:recurring.anchorDay||Number(recurring.nextDate.slice(8,10)),anchorMonth:recurring.anchorMonth||Number(recurring.nextDate.slice(5,7))});changed=true;}
  }
  if(changed)await loadData();
}

function downloadFile(content,fileName,mime){
  const blob=new Blob([content],{type:mime}),url=URL.createObjectURL(blob),link=document.createElement("a");
  link.href=url;link.download=fileName;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function exportJson(){
  Promise.all(["transactions","categories","accounts","budgets","recurringTransactions","savingsGoals","settings"].map(name=>db.all(name))).then(stores=>{
    const data={format:"PaisaExpenseTracker",version:1,exportedAt:new Date().toISOString(),transactions:stores[0],categories:stores[1],accounts:stores[2],budgets:stores[3],recurringTransactions:stores[4],savingsGoals:stores[5],settings:stores[6]};
    downloadFile(JSON.stringify(data,null,2),`paisa-backup-${today()}.json`,`application/json`);
    toast("Backup exported");
  }).catch(()=>toast("Could not export backup","error"));
}

function exportCsv(){
  const rows=[["Date","Time","Type","Amount","Category","Account","Merchant","Description","Notes"],...state.transactions.map(t=>[t.date,t.time||"",t.type,((t.amountMinor||0)/100).toFixed(2),categoryName(t.categoryId),accountName(t.accountId),t.merchant||"",t.description||"",t.notes||""])];
  downloadFile(rows.map(row=>row.map(csvCell).join(",")).join("\r\n"),`paisa-transactions-${today()}.csv`,"text/csv;charset=utf-8");
  toast("CSV exported");
}

async function importJson(file){
  try{
    if(!file)return;
    const text=await file.text(),backup=JSON.parse(text);
    validateBackup(backup);
    const stores=["transactions","categories","accounts","budgets","recurringTransactions","savingsGoals","settings"];
    const recordsToWrite=[];
    for(const name of stores){
      for(const record of backup[name]){
        const existing=await db.get(name,record.id);
        if(existing){
          if(!isConfirmed(`The backup contains a record already in this app (${name}: ${record.id}). Replace existing data? Cancel to skip imported data.`))continue;
        }
        recordsToWrite.push([name,record]);
      }
    }
    await db.transaction(stores,"readwrite",tx=>{
      recordsToWrite.forEach(([name,record])=>tx.objectStore(name).put(record));
    });
    await loadData();applyTheme();await processRecurring();refreshCurrentView();toast("Backup restored");
  }catch(error){toast(error.message||"Could not import backup","error");}
}

function deleteItem(storeName,id,kind){
  if(!isConfirmed(`Delete this ${kind}? This action cannot be undone.`))return;
  db.delete(storeName,id).then(async()=>{await loadData();refreshCurrentView();toast(`${kind[0].toUpperCase()+kind.slice(1)} deleted`);}).catch(()=>toast("Could not delete item","error"));
}

async function softDelete(storeName,id,kind){
  if(!isConfirmed(`Delete this ${kind}? Historical transactions will be preserved.`))return;
  try{
    const row=await db.get(storeName,id);
    if(row)await db.put(storeName,{...row,deleted:true});
    await loadData();refreshCurrentView();toast(`${kind[0].toUpperCase()+kind.slice(1)} deleted`);
  }catch(error){toast(error.message||`Could not delete ${kind}`,"error");}
}

document.addEventListener("click",async event=>{
  const nav=event.target.closest("[data-view]");if(nav)return navigate(nav.dataset.view);
  const go=event.target.closest("[data-go]");if(go)return navigate(go.dataset.go);
  const modal=event.target.closest("[data-modal]");if(modal)return openModal(modal.dataset.modal);
  const editTx=event.target.closest("[data-edit-transaction]");if(editTx)return openModal("transaction",state.transactions.find(t=>t.id===editTx.dataset.editTransaction));
  const editAccount=event.target.closest("[data-edit-account]");if(editAccount)return openModal("account",state.accounts.find(a=>a.id===editAccount.dataset.editAccount));
  const editCategory=event.target.closest("[data-edit-category]");if(editCategory)return openModal("category",state.categories.find(c=>c.id===editCategory.dataset.editCategory));
  const editBudget=event.target.closest("[data-edit-budget]");if(editBudget)return openModal("budget",state.budgets.find(b=>b.id===editBudget.dataset.editBudget));
  const editRecurring=event.target.closest("[data-edit-recurring]");if(editRecurring)return openModal("recurring",state.recurring.find(r=>r.id===editRecurring.dataset.editRecurring));
  const editGoal=event.target.closest("[data-edit-goal]");if(editGoal)return openModal("goal",state.goals.find(g=>g.id===editGoal.dataset.editGoal));
  const history=event.target.closest("[data-history-account]");if(history){navigate("transactions");$("#filterAccount").value=history.dataset.historyAccount;renderTransactions();return;}
  const deleteTx=event.target.closest("[data-delete-transaction]");if(deleteTx)return deleteItem("transactions",deleteTx.dataset.deleteTransaction,"transaction");
  const deleteAccount=event.target.closest("[data-delete-account]");if(deleteAccount)return softDelete("accounts",deleteAccount.dataset.deleteAccount,"account");
  const deleteCategory=event.target.closest("[data-delete-category]");if(deleteCategory)return softDelete("categories",deleteCategory.dataset.deleteCategory,"category");
  const deleteBudget=event.target.closest("[data-delete-budget]");if(deleteBudget)return deleteItem("budgets",deleteBudget.dataset.deleteBudget,"budget");
  const deleteRecurring=event.target.closest("[data-delete-recurring]");if(deleteRecurring)return softDelete("recurringTransactions",deleteRecurring.dataset.deleteRecurring,"recurring transaction");
  const deleteGoal=event.target.closest("[data-delete-goal]");if(deleteGoal)return softDelete("savingsGoals",deleteGoal.dataset.deleteGoal,"savings goal");
});

$("#quickAdd").addEventListener("click",()=>openModal("transaction"));
$("#closeModal").addEventListener("click",closeModal);
$("#modalBackdrop").addEventListener("click",event=>{if(event.target===event.currentTarget)closeModal();});
$("#modalBackdrop").addEventListener("keydown",event=>{
  if(event.key==="Escape"){closeModal();return;}
  if(event.key!=="Tab")return;
  const focusable=[...$("#modalBackdrop").querySelectorAll('button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled])')].filter(node=>!node.closest("[hidden]"));
  if(!focusable.length){event.preventDefault();return;}
  const first=focusable[0],last=focusable[focusable.length-1];
  if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
  else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
});
$("#sidebarCollapse").addEventListener("click",()=>{$("#sidebar").classList.toggle("collapsed");$(".main-content").classList.toggle("expanded");});
$("#mobileMenu").addEventListener("click",()=>$("#sidebar").classList.toggle("open"));
$("#themeButton").addEventListener("click",async()=>{state.settings.theme=state.settings.theme==="dark"?"light":"dark";await db.put("settings",state.settings);applyTheme();refreshCurrentView();});
["transactionSearch","filterType","filterAccount","filterCategory","filterStart","filterEnd","sortTransactions"].forEach(id=>$(`#${id}`)?.addEventListener(id==="transactionSearch"?"input":"change",renderTransactions));
$("#trendRange").addEventListener("change",drawTrendChart);
$("#reportPeriod").addEventListener("change",renderReports);
$("#settingsForm").addEventListener("submit",async event=>{
  event.preventDefault();
  const data=new FormData(event.target);
  state.settings={...state.settings,currency:data.get("currency"),dateFormat:data.get("dateFormat"),theme:state.settings.theme,defaultAccount:data.get("defaultAccount")};
  await db.put("settings",state.settings);applyTheme();await loadData();refreshCurrentView();toast("Preferences saved");
});
$("#exportJson").addEventListener("click",exportJson);
$("#exportCsv").addEventListener("click",exportCsv);
$("#importJson").addEventListener("change",async event=>{await importJson(event.target.files[0]);event.target.value="";});

function updateConnection(){
  const pill=$("#connectionStatus"),b=pill.querySelector("b");
  pill.classList.toggle("offline",!navigator.onLine);b.textContent=navigator.onLine?"Online":"Offline";
}
window.addEventListener("online",updateConnection);window.addEventListener("offline",updateConnection);
window.addEventListener("resize",()=>{if(document.querySelector(".view.active")?.id==="view-dashboard")drawTrendChart();if(document.querySelector(".view.active")?.id==="view-reports")renderReports();});

async function init(){
  await db.open();await db.seedDefaults();await loadData();
  if(localStorage.getItem("paisa-theme"))state.settings.theme=localStorage.getItem("paisa-theme");
  await processRecurring();applyTheme();updateConnection();
  $("#todayLabel").textContent=new Date().toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"});
  navigate("dashboard");
  if("serviceWorker" in navigator)navigator.serviceWorker.register("./service-worker.js").catch(error=>console.warn("Service worker unavailable",error));
}

init().catch(error=>{console.error(error);toast("Failed to initialize local database","error");});
