import type { CompanyData, DocumentData, EmployeeData, TemplateData } from './types';
import { placeholderMap } from './utils';
import { resolveAnnualCtc, validDateOnly, supportedImage } from './offer-money';

const requiredKeys=new Set(['employee_id','employee_name','designation','offer_date','document_date','joining_date','annual_ctc','ctc','ctc_in_words','annual_ctc_in_words','salary_in_words','company_name','hr_name','hr_designation','signatory_name','signatory_designation']);
const escapeHtml=(value:string)=>value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const normalize=(body:string)=>body.replace(/{{([^{}]*?)}}/g,(whole,inner:string)=>{
  const key=inner.replace(/<\/?(?:span|strong|b|em|i|u)\b[^>]*>/gi,'').trim();
  return /^[a-zA-Z0-9_]+$/.test(key)?'{{'+key+'}}':whole;
});
const textOnly=(html:string)=>html.replace(/<[^>]*>/g,'').replace(/&nbsp;|&#160;/gi,' ').trim();

/** One canonical offer model. Image placeholders are structural slots, not strings. */
export function resolveOfferLetter(company:CompanyData|undefined,employee:EmployeeData|undefined,doc:DocumentData,template?:TemplateData){
  const values=placeholderMap(company,employee,doc);
  const annual=resolveAnnualCtc(doc.offerCtc??employee?.ctc);
  const signatureEnabled=company?.offerSignatureEnabled!==false;
  const stampRequired=company?.stampEnabled!==false&&doc.includeStamp!==false;
  const signatureReady=!signatureEnabled||supportedImage(company?.signatureDataUrl);
  const stampReady=!stampRequired||supportedImage(company?.stampDataUrl);
  const checks:[string,boolean,string][]=[
    ['Employee Details Complete',Boolean(employee&&values.employee_id.trim()&&values.employee_name.trim()&&values.designation.trim()),'Select an employee with ID, name and designation.'],
    ['Company Details Complete',Boolean(company?.companyName?.trim()&&company?.legalCompanyName?.trim()&&company?.address?.trim()&&company?.phone?.trim()&&company?.website?.trim()),'Complete company legal name, address, phone and website in Company Setup.'],
    ['Required Dates Complete',validDateOnly(doc.documentDate)&&validDateOnly(doc.offerJoiningDate??employee?.joiningDate),'Enter a valid offer date and joining date.'],
    ['Annual CTC Valid',Boolean(annual),'Enter a valid positive annual CTC in INR (up to two decimal places).'],
    ['CTC in Words Generated',Boolean(annual?.words),'CTC in words requires a valid annual CTC.'],
    ['HR Name Configured',Boolean(company?.signatoryName?.trim()),'Configure the authorized HR representative name in Company Setup.'],
    ['HR Designation Configured',Boolean(company?.signatoryDesignation?.trim()),'Configure the authorized HR designation in Company Setup.'],
    ['HR Signature Ready / Disabled',signatureReady,'Upload an authorized signature in Company Setup or explicitly allow unsigned offer drafts.'],
    ['Company Stamp Ready / Disabled',stampReady,'Upload the company stamp or disable it for this offer.'],
  ];
  let body=normalize(doc.customBodyHtml??template?.bodyHtml??'');
  const unresolved=new Set<string>();
  let header=false,slot=false;
  // Only known standalone authorization lines may be consumed by the image block.
  // Inline or malformed image tokens remain blocking errors.
  body=body.replace(/<p\b[^>]*>([\s\S]*?)<\/p>/gi,(full,inner:string)=>{
    const plain=textOnly(inner);
    if(plain==='{{offer_header}}'){if(header)unresolved.add('offer_header (duplicate)');header=true;return '';}
    const lines=inner.split(/<br\b[^>]*>/gi).map(textOnly).filter(Boolean);
    if(plain==='{{hr_signature}}'||(lines[0]==='{{hr_signature}}'&&lines.slice(1).every(line=>/^\{\{(?:company_name|hr_name|signatory_name|hr_designation|signatory_designation)\}\}$/.test(line)))){
      if(slot)unresolved.add('hr_signature (duplicate)');slot=true;return '<!--rc-offer-signature-->';
    }
    return full;
  });
  if(slot){
    body=body.replace(/(<!--rc-offer-signature-->)(?:\s*<p\b[^>]*>(?:(?!<\/p>)[\s\S])*?<\/p>){0,3}/i,(section)=>{
      const marker='<!--rc-offer-signature-->';
      let remainder=section.slice(marker.length);
      remainder=remainder.replace(/^\s*<p\b[^>]*>([\s\S]*?)<\/p>/i,(full,inner:string)=>textOnly(inner)==='{{company_name}}'?'':full);
      remainder=remainder.replace(/^\s*<p\b[^>]*>([\s\S]*?)<\/p>/i,(full,inner:string)=>/^\{\{(?:hr_name|signatory_name)\}\}$/.test(textOnly(inner))?'':full);
      remainder=remainder.replace(/^\s*<p\b[^>]*>([\s\S]*?)<\/p>/i,(full,inner:string)=>/^\{\{(?:hr_designation|signatory_designation)\}\}$/.test(textOnly(inner))?'':full);
      return marker+remainder;
    });
  }
  if(!slot){
    const acceptance=/<h[1-6]\b[^>]*>\s*(?:<[^>]*>\s*)*Acceptance of Offer(?:\s*<\/[^>]*>)*\s*<\/h[1-6]>/i.exec(body);
    const sincerely=/<p\b[^>]*>(?:(?!<\/p>)[\s\S])*?\bSincerely\s*,?(?:(?!<\/p>)[\s\S])*?<\/p>/i.exec(body);
    if(acceptance&&sincerely&&acceptance.index<sincerely.index){
      const section=body.slice(acceptance.index,sincerely.index);
      body=body.slice(0,acceptance.index)+body.slice(sincerely.index)+'<!--rc-offer-signature-->'+section;slot=true;
    }
  }
  const rendered=body.replace(/{{([^{}]*?)}}/g,(whole,key:string)=>{
    if(!Object.prototype.hasOwnProperty.call(values,key)||(requiredKeys.has(key)&&!values[key]?.trim())){
      unresolved.add(key||'empty token');return whole;
    }
    return escapeHtml(values[key]);
  }).replace(/<p\b[^>]*>\s*<\/p>/gi,'');
  let before=rendered,after='';
  if(slot){const i=rendered.indexOf('<!--rc-offer-signature-->');before=rendered.slice(0,i);after=rendered.slice(i+'<!--rc-offer-signature-->'.length);}
  else {
    const sincerely=/<p\b[^>]*>(?:(?!<\/p>)[\s\S])*?\bSincerely\s*,?(?:(?!<\/p>)[\s\S])*?<\/p>/i.exec(rendered);
    if(sincerely){const end=sincerely.index+sincerely[0].length;before=rendered.slice(0,end);after=rendered.slice(end);}
  }
  if(!template&&!doc.customBodyHtml?.trim())unresolved.add('offer template missing');
  if(!body.trim())unresolved.add('offer template empty');
  if(/\{\{|\}\}/.test(rendered))unresolved.add('incomplete or unsupported placeholder');
  const errors=checks.filter(c=>!c[1]).map(c=>c[2]);
  if(unresolved.size)errors.push('Unresolved variables: '+[...unresolved].join(', '));
  return {values,annual,header,before,after,unsignedDraft:!signatureEnabled,checks:[...checks.map(([label,ok])=>[label,ok] as [string,boolean]),['No Unresolved Variables',unresolved.size===0] as [string,boolean],['Ready to Export',errors.length===0] as [string,boolean]],errors};
}
