import type { CompanyData, DocumentData } from './types';
import { supportedImage } from './offer-money';

export interface AuthorizationView {
  companyName: string;
  signatureDataUrl?: string;
  stampDataUrl?: string;
  signatoryName: string;
  signatoryDesignation: string;
  showSignature: boolean;
  showStamp: boolean;
  signatureWidth: number;
  stampWidth: number;
  signatureAlignment: CompanyData['signatureAlignment'];
  stampAlignment: CompanyData['stampAlignment'];
}

export function buildAuthorizationView(company: CompanyData, doc: DocumentData): AuthorizationView {
  const offer=doc.type==='offer-letter';
  const showStamp = company.stampEnabled !== false && doc.includeStamp !== false && (offer?supportedImage(company.stampDataUrl):Boolean(company.stampDataUrl));
  return {
    companyName: offer?(company.legalCompanyName||company.companyName):company.companyName || 'RapidCrew Solutions Private Limited',
    signatureDataUrl: company.signatureDataUrl,
    stampDataUrl: company.stampDataUrl,
    signatoryName: offer?(company.signatoryName||''):company.signatoryName || 'Authorized Signatory',
    signatoryDesignation: company.signatoryDesignation || '',
    showSignature: offer?company.offerSignatureEnabled!==false&&supportedImage(company.signatureDataUrl):Boolean(company.signatureDataUrl),
    showStamp,
    signatureWidth: company.signatureWidth || 130,
    stampWidth: company.stampWidth || 110,
    signatureAlignment: offer?'left':company.signatureAlignment || 'left',
    stampAlignment: offer?'left':company.stampAlignment || 'left',
  };
}
