import type {CompanyData,DocumentData,EmployeeData,TemplateData} from './types';
import {placeholderMap,formatDate} from './utils';
import {annualCtc,authorizedImage,validDateOnly,OFFER_HEADER,OFFER_SIGNATURE} from './offer-values';
import {sanitizeHtml} from './sanitize';

export type OfferRun={text:string;bold?:boolean;italic?:boolean;underline?:boolean};
export type OfferBlock={kind:'paragraph'|'heading'|'spacer'|'header'|'signature';runs:OfferRun[];align:'left'|'center'|'right'|'justify';listIndex?:number;listGroup?:number;bullet?:boolean};
const token=/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;
const escape=(v:string)=>v.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
export function normalizeOfferTokens(html:string){
  return html.replace(/\{(?:<[^>]+>)*\{(?:(?!\}\}).){0,300}?\}(?:<[^>]+>)*\}/gs,raw=>{
    const plain=raw.replace(/<[^>]*>/g,'').replace(/&nbsp;/gi,' ');
    return /^\{\{\s*[\w]+\s*\}\}$/.test(plain)?plain:raw;
  });
}
export function resolveOfferLetter(company:CompanyData|undefined,employee:EmployeeData|undefined,doc:DocumentData,template:TemplateData|undefined){
  const values=placeholderMap(company,employee,doc);
  const source=normalizeOfferTokens(doc.customBodyHtml??template?.bodyHtml??'');
  const used=new Set(Array.from(source.matchAll(token),m=>m[1]));
  const salary=annualCtc(doc.offerCtc??employee?.ctc);
  const signatureEnabled=company?.offerSignatureEnabled!==false;
  const stampEnabled=company?.stampEnabled!==false&&doc.includeStamp!==false;
  const signature=signatureEnabled&&authorizedImage(company?.signatureDataUrl)?company?.signatureDataUrl:undefined;
  const stamp=stampEnabled&&authorizedImage(company?.stampDataUrl)?company?.stampDataUrl:undefined;
  const checks:{label:string;ok:boolean;error:string}[]=[
    {label:'Employee Details Complete',ok:!!employee&&!!values.employee_name.trim()&&!!values.employee_id.trim()&&!!values.designation.trim(),error:'Select an employee and enter the employee ID, name and designation.'},
    {label:'Company Details Complete',ok:!!company?.legalCompanyName?.trim()&&!!company?.address?.trim()&&!!company?.phone?.trim()&&!!company?.website?.trim(),error:'Complete the company legal name, address, phone and website in Company Setup.'},
    {label:'Required Dates Complete',ok:validDateOnly(doc.documentDate)&&validDateOnly(doc.offerJoiningDate??employee?.joiningDate),error:'Enter a valid offer date and joining date.'},
    {label:'Annual CTC Valid',ok:!!salary&&company?.currency==='INR',error:'Enter a valid positive annual INR CTC (for example 480000 or 4.8 LPA), and set company currency to INR.'},
    {label:'CTC in Words Generated',ok:!!salary?.words,error:'Salary in words cannot be calculated until annual CTC is valid.'},
    {label:'HR Name Configured',ok:!!company?.signatoryName?.trim(),error:'Configure the authorized HR name in Company Setup.'},
    {label:'HR Designation Configured',ok:!!company?.signatoryDesignation?.trim(),error:'Configure the authorized HR designation in Company Setup.'},
    {label:'HR Signature Ready / Disabled',ok:!!company&&(!signatureEnabled||!!signature),error:'Upload the authorized HR signature in Company Setup, or explicitly permit unsigned offer drafts.'},
    {label:'Company Stamp Ready / Disabled',ok:!!company&&(!stampEnabled||!!stamp),error:'Upload the official company stamp or disable it for this document.'},
  ];
  const optional=new Set(['employment_type_line','probation_line','offer_validity_line','work_location','department','employment_type','reporting_manager','reporting_manager_line','probation_period','offer_valid_until','benefits','special_conditions','terms','custom_remarks','employee_address','reference_number','reference_line']);
  const missing=new Set<string>();
  const html=source.replace(token,(match,key:string)=>{
    if(!Object.prototype.hasOwnProperty.call(values,key)||(!values[key]?.trim()&&!optional.has(key))||/^\{\{.*\}\}$/.test(values[key])){missing.add(key);return match;}
    return escape(values[key]);
  });
  // Also catch malformed or unsupported tokens, not just canonical variable names.
  for(const m of html.matchAll(/\{\{([^{}]*)\}\}/g))missing.add(m[1].trim());
  if(!template)missing.add('Select an Offer Letter template');
  if(!source.replace(/<[^>]*>/g,'').replace(/&nbsp;/g,'').trim())missing.add('Offer Letter content is empty');
  checks.push({label:'No Unresolved Variables',ok:!!template&&!missing.size,error:'Resolve template variables: '+[...missing].join(', ')});
  const errors=checks.filter(c=>!c.ok).map(c=>c.error);
  const blocks:OfferBlock[]=[];
  const paragraph=(text:string,bold=false):OfferBlock=>({kind:'paragraph',align:'left',runs:[{text,bold}]});
  const append=(block:OfferBlock)=>{
    const text=block.runs.map(r=>r.text).join('');
    if(text.includes(OFFER_HEADER)||text.includes(OFFER_SIGNATURE)){
      for(const run of block.runs){
        for(const part of run.text.split(new RegExp('('+OFFER_HEADER+'|'+OFFER_SIGNATURE+')','g'))){
          if(part===OFFER_HEADER){if(!blocks.some(b=>b.kind==='header'))blocks.push({kind:'header',align:'left',runs:[]});}
          else if(part===OFFER_SIGNATURE){if(!blocks.some(b=>b.kind==='signature'))blocks.push({kind:'signature',align:'left',runs:[]});}
          else if(part.trim())blocks.push({...block,runs:[{...run,text:part}]});
        }
      }
    }else if(text.trim())blocks.push(block);
    else blocks.push({...block,kind:'spacer'});
  };
  if(typeof DOMParser!=='undefined'){
    // Remove only empty paragraphs produced by absent optional tokens, retaining manual blanks.
    const cleanedSource=source.replace(/<p\b[^>]*>\s*\{\{\s*([a-zA-Z0-9_]+)\s*\}\}\s*<\/p>/gi,(all,k:string)=>optional.has(k)&&!values[k]?'':all);
    const prepared=cleanedSource.replace(token,(match,key:string)=>Object.prototype.hasOwnProperty.call(values,key)&&!missing.has(key)?escape(values[key]):match);
    const root=new DOMParser().parseFromString(sanitizeHtml(prepared),'text/html').body;
    const readRuns=(node:Node,style:Omit<OfferRun,'text'>={}):OfferRun[]=>{
      if(node.nodeType===3)return [{...style,text:node.textContent||''}];
      if(node.nodeType!==1)return [];
      const el=node as HTMLElement,tag=el.tagName.toLowerCase();
      if(tag==='br')return [{...style,text:'\n'}];
      if(['script','style','img','iframe','object'].includes(tag))return [];
      const next={bold:style.bold||tag==='b'||tag==='strong'||/^(bold|[6-9]00)$/.test(el.style.fontWeight),italic:style.italic||tag==='i'||tag==='em'||el.style.fontStyle==='italic',underline:style.underline||tag==='u'||el.style.textDecoration.includes('underline')};
      return Array.from(el.childNodes).flatMap(n=>readRuns(n,next));
    };
    let group=0;
    const walk=(el:Element)=>{
      const tag=el.tagName.toLowerCase();
      if(tag==='ol'||tag==='ul'){
        const current=++group;
        Array.from(el.children).filter(n=>n.tagName==='LI').forEach((li,i)=>append({kind:'paragraph',align:'left',runs:readRuns(li),listIndex:tag==='ol'?i+1:undefined,listGroup:current,bullet:tag==='ul'}));
      }else if(/^(p|h[1-6]|li|td|th)$/.test(tag)){
        const a=(el as HTMLElement).style.textAlign||(el.classList.contains('justify')?'justify':'');
        append({kind:tag.startsWith('h')?'heading':'paragraph',align:a==='center'||a==='right'||a==='justify'?a:'left',runs:readRuns(el)});
      }else if(el.children.length)Array.from(el.children).forEach(walk);
      else if(el.textContent?.trim())append(paragraph(el.textContent));
    };
    Array.from(root.childNodes).forEach(n=>{if(n.nodeType===1)walk(n as Element);else if(n.textContent?.trim())append(paragraph(n.textContent));});
    // Older templates without an asset token still use the actual configured signatory.
    let signatureIndex=blocks.findIndex(b=>b.kind==='signature');
    if(signatureIndex<0){
      const acceptance=blocks.findIndex(b=>/^(acceptance of offer|i(?:,|\s+accept))/i.test(b.runs.map(r=>r.text).join('').trim()));
      const sincerely=blocks.findIndex(b=>/^(sincerely|yours sincerely),?$/i.test(b.runs.map(r=>r.text).join('').trim()));
      signatureIndex=sincerely>=0&&(acceptance<0||sincerely<acceptance)?sincerely+1:acceptance>=0?acceptance:blocks.length;
      blocks.splice(signatureIndex,0,{kind:'signature',align:'left',runs:[]});
      if(!used.has('hr_name')&&!used.has('signatory_name')&&!used.has('hr_designation')&&!used.has('signatory_designation'))blocks.splice(signatureIndex+1,0,paragraph(values.company_name,true));
    }
    const after=signatureIndex+1+(blocks[signatureIndex+1]?.runs.map(r=>r.text).join('')===values.company_name?1:0);
    if(!used.has('hr_name')&&!used.has('signatory_name'))blocks.splice(after,0,paragraph(company?.signatoryName||'',true));
    if(!used.has('hr_designation')&&!used.has('signatory_designation'))blocks.splice(after+(!used.has('hr_name')&&!used.has('signatory_name')?1:0),0,paragraph(company?.signatoryDesignation||''));
    if(!signatureEnabled)blocks.unshift(paragraph('UNSIGNED DRAFT — not an issued offer',true));
  }
  return {blocks,checks,errors,signature,stamp,signatureEnabled,stampEnabled,salary,employeeId:values.employee_id,offerDate:formatDate(doc.documentDate,'DD/MM/YYYY'),html,values};
}
