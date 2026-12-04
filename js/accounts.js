import { uid, toMinor } from "./utils.js";
export function createAccount(data,existing=null){
  if(!data.name?.trim())throw new Error("Account name is required.");
  return {id:existing?.id||uid("account"),name:data.name.trim(),type:data.type||"Custom",openingBalanceMinor:toMinor(data.opening||0),currency:data.currency||"INR",color:data.color||"#6757d9",deleted:false,createdAt:existing?.createdAt||Date.now()};
}
