import { uid } from "./utils.js";
export function createCategory(data,existing=null){
  if(!data.name?.trim())throw new Error("Category name is required.");
  return {id:existing?.id||uid("cat"),name:data.name.trim(),type:data.type==="income"?"income":"expense",icon:data.icon?.trim()||"•",color:data.color||"#6757d9",subcategory:data.subcategory?.trim()||"",deleted:false};
}
