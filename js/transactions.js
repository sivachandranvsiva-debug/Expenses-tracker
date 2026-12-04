import { uid, toMinor } from "./utils.js";
export function createTransaction(data,existing=null){
  const amountMinor=toMinor(data.amount);
  if(!data.accountId) throw new Error("Select an account.");
  if(data.type==="transfer"&&(!data.destinationAccountId||data.accountId===data.destinationAccountId)) throw new Error("Choose two different accounts for a transfer.");
  return {id:existing?.id||uid("tx"),type:data.type,amountMinor,date:data.date,time:data.time||"",accountId:data.accountId,destinationAccountId:data.type==="transfer"?data.destinationAccountId:"",categoryId:data.type==="transfer"?"":data.categoryId||"",merchant:data.merchant||"",description:data.description||"",notes:data.notes||"",subcategory:data.subcategory||"",createdAt:existing?.createdAt||Date.now(),modifiedAt:Date.now()};
}
