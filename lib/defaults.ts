import type { CompanyData, DocumentType, TemplateData } from './types';

export const defaultCompany: CompanyData = {
  id: 'company',
  companyName: 'RapidCrew Solutions Private Limited',
  legalCompanyName: 'RapidCrew Solutions Private Limited',
  logoPosition: 'left',
  logoWidth: 140,
  address: 'Office No,1222-1223, Zion Z One Building, Sindhu Bhavan Marg, Near Avalon Hotel - 380054',
  city: '',
  state: '',
  country: '',
  pin: '',
  phone: '+91 (972) 525-7676',
  email: '',
  website: 'www.rapidcrewsolutions.com',
  cin: '',
  gstin: '',
  pan: '',
  hrEmail: '',
  hrPhone: '',
  signatoryName: 'Sumeet Singh',
  signatoryDesignation: 'HR Executive',
  signatureWidth: 130,
  signatureAlignment: 'left',
  stampEnabled: true,
  stampWidth: 110,
  stampAlignment: 'left',
  footerText: '',
  currency: 'INR',
  dateFormat: 'DD/MM/YYYY',
  fontFamily: 'Arial',
  paperSize: 'A4',
  updatedAt: new Date().toISOString(),
};

// Kept as an alias so existing imports continue working without rewriting unrelated code.
export const emptyCompany = defaultCompany;

const bodies: Record<DocumentType, string> = {
  'experience-letter': `<p style="text-align:right"><strong>Date:</strong> {{document_date}}</p><h2 style="text-align:center">EXPERIENCE LETTER</h2><p class="justify">This is to certify that <strong>{{employee_name}}</strong> was employed with <strong>{{company_name}}</strong> from {{joining_date}} to {{last_working_date}} as <strong>{{designation}}</strong> in the {{department}} department.</p><p class="justify">During this period, {{employee_name}} carried out assigned responsibilities professionally and contributed to the organization. We wish {{employee_name}} success in future endeavors.</p><p class="justify">{{custom_remarks}}</p>`,
  'relieving-letter': `<p style="text-align:right"><strong>Date:</strong> {{relieving_date}}</p><p><strong>{{reference_line}}</strong></p><h2 style="text-align:center">RELIEVING LETTER</h2><p>Dear {{employee_name}},</p><p class="justify">This is to confirm that you have been relieved from your duties as <strong>{{designation}}</strong> at <strong>{{company_name}}</strong> effective {{last_working_date}}.</p><p class="justify">{{resignation_line}}</p><p class="justify">We acknowledge your contribution during your association with the organization and wish you success in your future endeavors.</p>`,
  'offer-letter': `<p>{{offer_header}}</p><p><strong>Subject: Offer Letter for the post of {{designation}}.</strong></p><p>Dear {{employee_name}},</p><p>We are pleased to make you an offer for the post of {{designation}} with {{company_name}} with an effective date of joining as {{joining_date}}.</p><p>You will be paid an annual salary of INR {{annual_ctc}} per year. ({{ctc_in_words}} per year only). This will be your CTC.</p><p>You are requested to bring/submit the following testimonials upon offer acceptance:</p><ol><li>All Educational certificates (photocopies / soft copies).</li><li>Relieving Letter or Service Letter from the last three companies.</li><li>Salary Certificate / Salary Slips / Bank Statement for the last 3 months.</li><li>Passport-size photographs × 2 copies.</li><li>Documents of proof of residence (Permanent &amp; Current).</li><li>PAN Card &amp; Aadhaar Card.</li><li>Passbook Front Page or Cancelled Cheque.</li></ol><p>Kindly send your acceptance to the offer by returning a signed copy of the letter through email and let us know your earliest date of joining.</p><p>We are looking forward to your joining our team.</p><p>{{employment_type_line}}</p><p>{{probation_line}}</p><p>{{offer_validity_line}}</p><p>Sincerely,</p><p>{{hr_signature}}</p><p>{{company_name}}</p><p>{{hr_name}}</p><p>{{hr_designation}}</p><h3>Acceptance of Offer</h3><p>I accept the offer made for the post of {{designation}} __________ failing which this offer will not be considered valid.</p><p><strong>Candidate Name:</strong> {{employee_name}}</p><p><strong>Signature:</strong> ____________________</p><p><strong>Date:</strong> ____________________</p>`,
  'internship-offer-letter': `<p style="text-align:right"><strong>Date:</strong> {{document_date}}</p><h2 style="text-align:center">INTERNSHIP OFFER LETTER</h2><p>Dear {{employee_name}},</p><p class="justify">We are pleased to offer you an internship as <strong>{{designation}}</strong> in the {{department}} department at <strong>{{company_name}}</strong>.</p><p class="justify">Your internship will commence on {{internship_start_date}}{{internship_end_line}} and will be based at {{work_location}}.</p><p>{{internship_duration_line}}</p><p>{{stipend_line}}</p><p>{{reporting_manager_line}}</p><p class="justify">{{terms}}</p><p>{{offer_validity_line}}</p>`,
  'appointment-letter': `<p style="text-align:right"><strong>Date:</strong> {{appointment_date}}</p><h2 style="text-align:center">APPOINTMENT LETTER</h2><p>Dear {{employee_name}},</p><p class="justify">We are pleased to appoint you as <strong>{{designation}}</strong> in the {{department}} department of <strong>{{company_name}}</strong> with effect from {{joining_date}}.</p><p class="justify">Your work location will be {{work_location}} and your annual CTC will be {{ctc}}. Your employment will be governed by company policies and the terms stated in this letter.</p><p>{{employment_type_line}}</p><p>{{probation_line}}</p><p>{{reporting_manager_line}}</p><p>{{notice_line}}</p>`,
  'salary-slip': `<h2 style="text-align:center">SALARY SLIP</h2><p style="text-align:center">{{salary_month}} {{salary_year}}</p>`,
};

export const defaultOfferLetterBody = bodies['offer-letter'];
export const legacyOfferLetterBodyV6 = `<p style="text-align:right"><strong>Date:</strong> {{document_date}}</p><h2 style="text-align:center">OFFER LETTER</h2><p><strong>ID:</strong> {{employee_id}}</p><p><strong>Subject: Offer Letter for the post of {{designation}}</strong></p><p>Dear {{employee_name}},</p><p class="justify">We are pleased to make you an offer for the post of <strong>{{designation}}</strong> with <strong>{{company_name}}</strong>, with effective date of joining as <strong>{{joining_date}}</strong>.</p><p class="justify">You will be paid an annual salary / CTC of <strong>INR {{ctc}}</strong> per year.</p><p class="justify">You are requested to bring / submit the following testimonials upon offer acceptance:</p><p>1. All Educational certificates (photocopies / soft copies).</p><p>2. Relieving Letter or Service Letter from the last three companies, wherever applicable.</p><p>3. Salary Certificate / Salary slips / Bank Statement for the last 3 months.</p><p>4. Passport-size photographs × 2 copies.</p><p>5. Documents of proof of residence (Permanent & Current).</p><p>6. PAN Card & Aadhaar Card.</p><p>7. Passbook Front Page or Cancelled Cheque.</p><p class="justify">Kindly send your acceptance of the offer by returning a signed copy of this letter through email and let us know your earliest date of joining.</p><p class="justify">We are looking forward to your joining our team.</p><p>&nbsp;</p><h3>Acceptance of Offer</h3><p>I, {{employee_name}}, hereby accept the offer made for the post of <strong>{{designation}}</strong> and agree to the terms and conditions stated above.</p><p><strong>Candidate Name:</strong> {{employee_name}}</p><p><strong>Signature:</strong> ____________________</p><p><strong>Date:</strong> ____________________</p><p>&nbsp;</p><p><strong>Sincerely,</strong></p><p>{{employment_type_line}}</p><p>{{probation_line}}</p><p>{{offer_validity_line}}</p>`;

const templateNames: Record<DocumentType, string> = {
  'salary-slip': 'Rapidcrew Salary Slip',
  'offer-letter': 'Rapidcrew Offer Letter',
  'internship-offer-letter': 'Rapidcrew Internship Offer Letter',
  'appointment-letter': 'Rapidcrew Appointment Letter',
  'experience-letter': 'Rapidcrew Experience Letter',
  'relieving-letter': 'Rapidcrew Relieving Letter',
};

export function defaultTemplates(): TemplateData[] {
  const now = new Date().toISOString();
  return (Object.keys(bodies) as DocumentType[]).map((type) => ({
    id: `default-${type}`,
    type,
    name: templateNames[type],
    bodyHtml: bodies[type],
    isDefault: true,
    includeStampByDefault: true,
    createdAt: now,
    updatedAt: now,
  }));
}
