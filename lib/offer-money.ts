/** Strict annual INR CTC parser; does not coerce invalid inputs to zero. */
const ones=['Zero','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'];
const tens=['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];
function words(n:bigint):string {
  if(n<20n)return ones[Number(n)];
  if(n<100n)return tens[Number(n/10n)]+(n%10n?' '+words(n%10n):'');
  for(const [unit,label] of [[10000000n,'Crore'],[100000n,'Lakh'],[1000n,'Thousand'],[100n,'Hundred']] as const){
    if(n>=unit)return words(n/unit)+' '+label+(n%unit?' '+words(n%unit):'');
  }
  return '';
}
export function resolveAnnualCtc(value?:string){
  const raw=(value??'').trim().replace(/^(?:INR|₹)\s*/i,'');
  if(!/^(?:\d+|\d{1,2}(?:,\d{2})*,\d{3}|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(raw))return undefined;
  const [whole,fraction='']=raw.replace(/,/g,'').split('.');
  if(whole.length>12)return undefined;
  const rupees=BigInt(whole),paise=BigInt((fraction+'00').slice(0,2));
  if(rupees===0n&&paise===0n)return undefined;
  const formatted=new Intl.NumberFormat('en-IN',{minimumFractionDigits:paise?2:0,maximumFractionDigits:2}).format(Number(rupees)+Number(paise)/100);
  return {formatted,words:words(rupees)+(paise?(rupees===1n?' Rupee and ':' Rupees and ')+words(paise)+' '+(paise===1n?'Paisa':'Paise'):'')};
}
export function validDateOnly(value?:string){
  if(!value||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const d=new Date(value+'T00:00:00Z');
  return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===value;
}
export function offerJoiningDate(value?:string){
  if(!validDateOnly(value))return '';
  const d=new Date(value!+'T00:00:00Z'),day=d.getUTCDate();
  const suffix=day%100>=11&&day%100<=13?'th':({1:'st',2:'nd',3:'rd'} as Record<number,string>)[day%10]||'th';
  return day+suffix+' '+new Intl.DateTimeFormat('en-IN',{month:'long',timeZone:'UTC'}).format(d)+', '+d.getUTCFullYear();
}
export function offerDate(value?:string){return validDateOnly(value)?value!.split('-').reverse().join('/'):'';}
export function supportedImage(value?:string){return /^data:image\/(?:png|jpe?g|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(value||'');}
