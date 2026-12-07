import {describe,it,expect} from 'vitest';
import {annualCtc,offerJoiningDate} from '../lib/offer-values';
import {resolveOfferLetter,normalizeOfferTokens} from '../lib/offer-letter';
import {defaultCompany,defaultTemplates} from '../lib/defaults';
import {validateForExport} from '../lib/validation';
import type {EmployeeData,DocumentData} from '../lib/types';
const employee={id:'test',employeeId:'00262',fullName:'Test Candidate',designation:'Test Analyst',joiningDate:'2025-12-10',ctc:'480000',department:'Testing'} as EmployeeData;
const template=defaultTemplates().find(t=>t.type==='offer-letter')!;
const doc:DocumentData={id:'d',type:'offer-letter',employeeId:employee.id,templateId:template.id,documentDate:'2025-12-04',createdAt:'',updatedAt:'',includeStamp:false};
// Synthetic blue-bar test asset. Never a real signature or stamp.
const testImage='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAQCAYAAABQrvyxAAAANElEQVR4nGNgGAWjYBSMgoEEjKjcE/8HxhmkAgu4u5kG0hnUAKMeGGgw5D0wCkbBKBjiAAARTwIKCmenqQAAAABJRU5ErkJggg==';
const company={...defaultCompany,signatoryName:'TEST HR',signatoryDesignation:'TEST ROLE',signatureDataUrl:testImage,stampEnabled:false};
const plain=(m:ReturnType<typeof resolveOfferLetter>)=>m.blocks.flatMap(b=>b.runs.map(r=>r.text)).join(' ');
describe('offer CTC and date parsing',()=>{
 it('formats INR, crores and paise without multiplying annual input',()=>{
  expect(annualCtc('480000')?.formatted).toBe('4,80,000');
  expect(annualCtc('480000')?.words).toBe('Four Lakh Eighty Thousand');
  expect(annualCtc('4.8 LPA')?.minor).toBe(48000000n);
  expect(annualCtc('1,23,45,678.50')?.words).toBe('One Crore Twenty Three Lakh Forty Five Thousand Six Hundred Seventy Eight Rupees and Fifty Paise');
  for(const invalid of ['','-50','0','12,34','abc100','500 monthly','4.123','1e5','NaN'])expect(annualCtc(invalid)).toBeUndefined();
 });
 it('uses date-only values and correct ordinal endings',()=>{
  expect(offerJoiningDate('2025-12-10')).toBe('10th December, 2025');
  expect(offerJoiningDate('2026-12-21')).toBe('21st December, 2026');
  expect(offerJoiningDate('2025-02-30')).toBe('');
 });
});
describe('canonical offer resolver',()=>{
 it('resolves salary, HR aliases, signature asset and numbered requirements',()=>{
  const model=resolveOfferLetter(company,employee,doc,template);
  expect(model.errors).toEqual([]);
  expect(model.employeeId).toBe('00262');
  expect(model.offerDate).toBe('04/12/2025');
  expect(plain(model)).toContain('Four Lakh Eighty Thousand');
  expect(plain(model)).toContain('10th December, 2025');
  expect(plain(model)).toContain('TEST HR');
  expect(plain(model)).not.toContain('{{');
  expect(model.signature).toBe(testImage);
  expect(model.blocks.filter(b=>b.kind==='signature')).toHaveLength(1);
  expect(model.blocks.filter(b=>b.listIndex!==undefined).map(b=>b.listIndex)).toEqual([1,2,3,4,5,6,7]);
  expect(model.blocks.findIndex(b=>b.kind==='signature')).toBeLessThan(model.blocks.findIndex(b=>b.runs.some(r=>r.text.includes('I accept the offer'))));
 });
 it('updates CTC and signatory with current values, including old aliases and formatted tokens',()=>{
  const custom={...doc,offerCtc:'750000',customBodyHtml:'<p>{{annual_ctc_in_words}} {{salary_in_words}} {{<strong>ctc_in_words</strong>}}</p><p>{{hr_signature}}</p><p>{{hr_name}} {{hr_designation}}</p>'};
  expect(normalizeOfferTokens('{{<strong>ctc_in_words</strong>}}')).toBe('{{ctc_in_words}}');
  const m=resolveOfferLetter({...company,signatoryName:'Updated HR'},employee,custom,template);
  expect(m.errors).toEqual([]);expect(plain(m)).toContain('Seven Lakh Fifty Thousand');expect(plain(m)).toContain('Updated HR');
 });
 it('blocks unresolved or malformed input, missing approved signatory and missing assets',()=>{
  const missing={...company,signatoryName:'',signatoryDesignation:'',signatureDataUrl:undefined,stampEnabled:true};
  const errors=validateForExport(missing,employee,{...doc,includeStamp:true,offerCtc:'bad',offerJoiningDate:'',customBodyHtml:'<p>{{unknown_variable}} {{ctc_in_words}} {{hr_name}}</p>'},template).join(' ');
  for(const message of ['annual INR CTC','joining date','authorized HR name','authorized HR designation','HR signature','company stamp','unknown_variable'])expect(errors).toContain(message);
 });
 it('permits explicitly unsigned drafts but labels them; disabled assets cause no false failure',()=>{
  const m=resolveOfferLetter({...company,offerSignatureEnabled:false,signatureDataUrl:undefined,stampEnabled:false},employee,doc,template);
  expect(m.errors).toEqual([]);expect(m.signature).toBeUndefined();expect(plain(m)).toContain('UNSIGNED DRAFT');
 });
 it('preserves user-created blank lines and rich-text formatting without markup fragments',()=>{
  const m=resolveOfferLetter(company,employee,{...doc,customBodyHtml:'<p><strong>Hello</strong> <em>{{employee_name}}</em></p><p><br></p><p>{{hr_signature}}</p><p>{{hr_name}} {{hr_designation}}</p>'},template);
  expect(m.errors).toEqual([]);expect(m.blocks.some(b=>b.kind==='spacer')).toBe(true);
  expect(m.blocks[0].runs.some(r=>r.text==='Hello'&&r.bold)).toBe(true);
  expect(m.blocks[0].runs.some(r=>r.text==='Test Candidate'&&r.italic)).toBe(true);
 });
});
