import { uid, toMinor } from "./utils.js";
const isValidDate=value=>{
  const match=typeof value==="string"&&/^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if(!match)return false;
  const [,year,month,day]=match.map(Number);
  const date=new Date(Date.UTC(year,month-1,day));
  return date.getUTCFullYear()===year&&date.getUTCMonth()===month-1&&date.getUTCDate()===day;
};

export function createRecurring(data,existing=null){
  if(!data.name?.trim())throw new Error("Recurring name is required.");
  if(!["daily","weekly","monthly","yearly"].includes(data.frequency||"monthly"))throw new Error("Choose a valid recurrence frequency.");
  if(!isValidDate(data.nextDate))throw new Error("Enter a valid recurring date.");
  return {id:existing?.id||uid("recur"),name:data.name.trim(),type:data.type==="income"?"income":"expense",amountMinor:toMinor(data.amount),frequency:data.frequency||"monthly",nextDate:data.nextDate,anchorDay:Number(data.nextDate.slice(8,10)),anchorMonth:Number(data.nextDate.slice(5,7)),accountId:data.accountId,categoryId:data.categoryId||"",deleted:false};
}

export function nextRecurringDate(date,frequency,anchorDay,anchorMonth){
  if(!["daily","weekly","monthly","yearly"].includes(frequency))throw new Error("Choose a valid recurrence frequency.");
  if(!isValidDate(date))throw new Error("Enter a valid recurring date.");
  const d=new Date(`${date}T12:00:00`);
  const day=Number.isInteger(anchorDay)&&anchorDay>=1&&anchorDay<=31?anchorDay:d.getDate();
  if(frequency==="daily")d.setDate(d.getDate()+1);
  if(frequency==="weekly")d.setDate(d.getDate()+7);
  if(frequency==="monthly"){
    const target=new Date(d.getFullYear(),d.getMonth()+1,1);
    const lastDay=new Date(target.getFullYear(),target.getMonth()+1,0).getDate();
    target.setDate(Math.min(day,lastDay));
    return `${target.getFullYear()}-${String(target.getMonth()+1).padStart(2,"0")}-${String(target.getDate()).padStart(2,"0")}`;
  }
  if(frequency==="yearly"){
    const month=Number.isInteger(anchorMonth)&&anchorMonth>=1&&anchorMonth<=12?anchorMonth:d.getMonth()+1;
    const targetMonth=month-1,targetYear=d.getFullYear()+1;
    const lastDay=new Date(targetYear,targetMonth+1,0).getDate();
    const target=new Date(targetYear,targetMonth,Math.min(day,lastDay));
    return `${target.getFullYear()}-${String(target.getMonth()+1).padStart(2,"0")}-${String(target.getDate()).padStart(2,"0")}`;
  }
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
