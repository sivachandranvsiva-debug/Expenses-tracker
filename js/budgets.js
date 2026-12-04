import { uid, toMinor } from "./utils.js";
export function createBudget(data,existing=null){
  if(!data.month)throw new Error("Select a budget month.");
  return {id:existing?.id||uid("budget"),month:data.month,limitMinor:toMinor(data.limit),categoryId:data.categoryId||"",modifiedAt:Date.now()};
}
