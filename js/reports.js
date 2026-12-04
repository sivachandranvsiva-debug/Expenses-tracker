export function summarizeTransactions(transactions){
  const income=transactions.filter(t=>t.type==="income").reduce((sum,t)=>sum+t.amountMinor,0);
  const expenses=transactions.filter(t=>t.type==="expense").reduce((sum,t)=>sum+t.amountMinor,0);
  return {income,expenses,net:income-expenses,savingsRate:income?Math.round((income-expenses)/income*100):0};
}
