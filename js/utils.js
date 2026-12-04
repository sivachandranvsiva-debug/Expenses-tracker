export const uid = (prefix="id") => `${prefix}-${globalThis.crypto?.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`}`;
export const toMinor = (value,{allowNegative=false}={}) => {
  const number = Number(value);
  if (!Number.isFinite(number) || (!allowNegative && number < 0)) throw new Error("Enter a valid non-negative amount.");
  const minor=Math.sign(number)*Math.round((Math.abs(number)+Number.EPSILON)*100);
  if (!Number.isSafeInteger(minor)) throw new Error("Amount is too large to represent safely.");
  return minor;
};
export const fromMinor = minor => Number(minor || 0) / 100;
export const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g,char => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;" }[char]));
export const csvCell = value => {
  const text=String(value??""),safe=/^[\s]*[=+\-@]/.test(text)?`'${text}`:text;
  return `"${safe.replace(/"/g,'""')}"`;
};
export const formatMoney = (minor,currency="INR") => {
  const symbols={INR:"₹",USD:"$",EUR:"€",GBP:"£"};
  try { return `${symbols[currency] || currency} ${new Intl.NumberFormat("en-IN",{maximumFractionDigits:2,minimumFractionDigits:minor%100?2:0}).format(fromMinor(minor))}`; } catch { return `${symbols[currency]||currency}${fromMinor(minor).toFixed(2)}`; }
};
export const formatDate = (dateString,format="DD/MM/YYYY") => {
  if (!dateString) return "";
  const [y,m,d]=(dateString+"").slice(0,10).split("-");
  if (format==="MM/DD/YYYY") return `${m}/${d}/${y}`;
  if (format==="YYYY-MM-DD") return `${y}-${m}-${d}`;
  return `${d}/${m}/${y}`;
};
export const today = () => { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; };
export const monthKey = date => {
  const value=date instanceof Date?date:new Date(`${String(date).slice(0,10)}T12:00:00`);
  return `${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,"0")}`;
};
export const startOfMonth = () => `${new Date().getFullYear()}-${String(new Date().getMonth()+1).padStart(2,"0")}-01`;
export const isConfirmed = message => window.confirm(message);
