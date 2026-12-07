/** Strict annual INR salary parsing; never guesses monthly or strips arbitrary text. */
const units=['Zero','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'];
const tens=['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];
function words(n:number):string {
  if(n<20)return units[n];
  if(n<100)return tens[Math.floor(n/10)]+(n%10?' '+words(n%10):'');
  if(n<1000)return words(Math.floor(n/100))+' Hundred'+(n%100?' '+words(n%100):'');
  const groups:[[number,string],[number,string],[number,string]]=[[10000000,'Crore'],[100000,'Lakh'],[1000,'Thousand']];
  for(const [value,name] of groups)if(n>=value)return words(Math.floor(n/value))+' '+name+(n%value?' '+words(n%value):'');
  return '';
}
export function annualCtc(raw?:string) {
  const source=(raw??'').trim().replace(/^(?:INR|₹)\s*/i,'').trim();
  const match=source.match(/^((?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d{1,2})?)\s*(LPA)?$/i);
  if(!match)return undefined;
  const [whole,decimal='']=match[1].replace(/,/g,'').split('.');
  const minor=(BigInt(whole)*100n+BigInt(decimal.padEnd(2,'0')))*(match[2]?100000n:1n);
  if(minor<=0n||minor>999999999999n)return undefined;
  const rupees=Number(minor/100n), paise=Number(minor%100n);
  const formatted=new Intl.NumberFormat('en-IN',{minimumFractionDigits:paise?2:0,maximumFractionDigits:2}).format(Number(minor)/100);
  return {formatted,words:words(rupees)+(paise?' Rupees and '+words(paise)+' Paise':''),minor};
}
export function validDateOnly(value?:string):boolean {
  if(!value||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const date=new Date(value+'T00:00:00Z');
  return !Number.isNaN(date.getTime())&&date.toISOString().slice(0,10)===value;
}
export function offerJoiningDate(value?:string):string {
  if(!validDateOnly(value))return '';
  const date=new Date(value+'T00:00:00Z'),day=date.getUTCDate();
  const suffix=day%100>=11&&day%100<=13?'th':({1:'st',2:'nd',3:'rd'}[day%10 as 1|2|3]||'th');
  return day+suffix+' '+new Intl.DateTimeFormat('en-IN',{month:'long',timeZone:'UTC'}).format(date)+', '+date.getUTCFullYear();
}
export function authorizedImage(value?:string):boolean {
  return !!value&&/^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(value);
}
export const OFFER_HEADER='__RAPIDCREW_OFFER_HEADER__';
export const OFFER_SIGNATURE='__RAPIDCREW_OFFER_SIGNATURE__';
