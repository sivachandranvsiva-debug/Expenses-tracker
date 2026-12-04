export function validateBackup(backup){
  if(backup?.format!=="PaisaExpenseTracker"||backup.version!==1)throw new Error("Invalid or unsupported Paisa backup.");
  const stores=["transactions","categories","accounts","budgets","recurringTransactions","savingsGoals","settings"];
  for(const store of stores){
    if(!Array.isArray(backup[store]))throw new Error(`Backup is missing the ${store} collection.`);
    const ids=new Set();
    for(const record of backup[store]){
      if(!record||typeof record!=="object"||Array.isArray(record)||typeof record.id!=="string"||!/^[A-Za-z0-9_-]{1,128}$/.test(record.id))throw new Error(`Invalid record in ${store}.`);
      if(ids.has(record.id))throw new Error(`Duplicate record ID in ${store}: ${record.id}.`);
      ids.add(record.id);
    }
  }
  const dateIsValid=value=>{
    if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
    const [year,month,day]=value.split("-").map(Number),date=new Date(Date.UTC(year,month-1,day));
    return date.getUTCFullYear()===year&&date.getUTCMonth()===month-1&&date.getUTCDate()===day;
  };
  const validMinor=(value,allowZero=false)=>Number.isSafeInteger(value)&&(allowZero?value>=0:value>0);
  const requireFields=(rows,store,check)=>{
    for(const record of rows)if(!check(record))throw new Error(`Invalid data in ${store} (${record.id}).`);
  };
  requireFields(backup.transactions,"transactions",r=>
    ["expense","income","transfer"].includes(r.type)&&validMinor(r.amountMinor)&&dateIsValid(r.date)&&typeof r.accountId==="string"&&!!r.accountId&&
    (r.type!=="transfer"||(typeof r.destinationAccountId==="string"&&!!r.destinationAccountId&&r.destinationAccountId!==r.accountId)));
  requireFields(backup.categories,"categories",r=>
    typeof r.name==="string"&&!!r.name.trim()&&["expense","income"].includes(r.type)&&
    (r.color===undefined||/^#[\da-f]{6}$/i.test(r.color)));
  requireFields(backup.accounts,"accounts",r=>
    typeof r.name==="string"&&!!r.name.trim()&&Number.isSafeInteger(r.openingBalanceMinor??0)&&
    (r.color===undefined||/^#[\da-f]{6}$/i.test(r.color)));
  requireFields(backup.budgets,"budgets",r=>
    typeof r.month==="string"&&/^\d{4}-(0[1-9]|1[0-2])$/.test(r.month)&&validMinor(r.limitMinor)&&typeof (r.categoryId??"")==="string");
  requireFields(backup.recurringTransactions,"recurringTransactions",r=>
    typeof r.name==="string"&&!!r.name.trim()&&["expense","income"].includes(r.type)&&validMinor(r.amountMinor)&&
    ["daily","weekly","monthly","yearly"].includes(r.frequency)&&dateIsValid(r.nextDate)&&typeof r.accountId==="string"&&!!r.accountId);
  requireFields(backup.savingsGoals,"savingsGoals",r=>
    typeof r.name==="string"&&!!r.name.trim()&&validMinor(r.targetMinor)&&validMinor(r.savedMinor,true));
  if(backup.settings.length!==1||backup.settings[0].id!=="preferences"||
    !["INR","USD","EUR","GBP"].includes(backup.settings[0].currency)||
    !["DD/MM/YYYY","MM/DD/YYYY","YYYY-MM-DD"].includes(backup.settings[0].dateFormat)||
    !["light","dark"].includes(backup.settings[0].theme))throw new Error("Invalid settings in backup.");
  return true;
}
