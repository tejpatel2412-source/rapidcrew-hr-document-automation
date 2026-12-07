import {describe,it,expect} from 'vitest';
import {resolveAnnualCtc,offerJoiningDate} from '../lib/offer-money';
import {resolveOfferLetter} from '../lib/offer-letter';
import {defaultCompany,defaultTemplates} from '../lib/defaults';
import type {DocumentData,EmployeeData} from '../lib/types';
const employee={id:'test',employeeId:'0001',fullName:'TEST EMPLOYEE',designation:'Test Role',joiningDate:'2026-12-10',ctc:'480000'} as EmployeeData;
const doc={id:'test',type:'offer-letter',employeeId:'test',templateId:'default-offer-letter',documentDate:'2026-12-08',includeStamp:false,createdAt:'',updatedAt:''} as DocumentData;
const company={...defaultCompany,signatoryName:'Test Signatory',signatoryDesignation:'Test HR',offerSignatureEnabled:false,stampEnabled:false};
const template=defaultTemplates().find(t=>t.type==='offer-letter')!;
describe('offer-letter model',()=>{
  it('formats Indian annual CTC and words without multiplying',()=>{expect(resolveAnnualCtc('480000')).toEqual({formatted:'4,80,000',words:'Four Lakh Eighty Thousand'});expect(resolveAnnualCtc('12,00,000')?.words).toBe('Twelve Lakh');expect(resolveAnnualCtc('1.25')?.words).toBe('One Rupee and Twenty Five Paise');});
  it('rejects invalid and unsupported values',()=>{for(const v of ['','-1','abc','12x34','1.123','0','1,2','9999999999999'])expect(resolveAnnualCtc(v)).toBeUndefined();});
  it('uses date-only values and ordinal formatting',()=>{expect(offerJoiningDate('2026-12-10')).toBe('10th December, 2026');expect(offerJoiningDate('2026-02-30')).toBe('');});
  it('resolves the default and inserts one structural authorization slot',()=>{const m=resolveOfferLetter(company,employee,doc,template);expect(m.errors).toEqual([]);expect(m.header).toBe(true);expect(m.before).toContain('4,80,000');expect(m.before).toContain('Four Lakh Eighty Thousand');expect(m.before).toContain('Sincerely');expect(m.after).toContain('Candidate Name');expect(m.before+m.after).not.toContain('{{');expect(m.unsignedDraft).toBe(true);});
  it('updates amount and rejects missing required fields',()=>{expect(resolveOfferLetter(company,employee,{...doc,offerCtc:'750000'},template).annual?.words).toBe('Seven Lakh Fifty Thousand');expect(resolveOfferLetter({...company,signatoryName:'',offerSignatureEnabled:true},employee,{...doc,offerJoiningDate:''},template).errors.join(' ')).toMatch(/joining date.*representative name.*signature/i);});
  it('puts legacy acceptance after the authorization block',()=>{const m=resolveOfferLetter(company,employee,{...doc,customBodyHtml:'<p>Dear {{employee_name}}</p><h3>Acceptance of Offer</h3><p>Candidate Name: {{employee_name}}</p><p>Sincerely,</p>'},template);expect(m.before).toContain('Sincerely');expect(m.before).not.toContain('Acceptance');expect(m.after).toContain('Acceptance of Offer');});
  it('blocks unknown variables and malformed image placement',()=>{expect(resolveOfferLetter(company,employee,{...doc,customBodyHtml:'<p>{{unknown_value}} {{hr_signature}}</p>'},template).errors.join(' ')).toContain('unknown_value');});
  it('resolves aliases and tokens split by inline formatting',()=>{const m=resolveOfferLetter(company,employee,{...doc,customBodyHtml:'<p>{{annual_<strong>ctc_in</strong>_words}} {{salary_in_words}} {{hr_name}} {{hr_designation}}</p>'},template);expect(m.errors).toEqual([]);expect(m.before).toContain('Four Lakh Eighty Thousand Four Lakh Eighty Thousand Test Signatory Test HR');});
});
