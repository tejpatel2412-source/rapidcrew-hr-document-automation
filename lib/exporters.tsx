'use client';
import React from 'react';
import { Document, Page, Text, View, Image, StyleSheet, Svg, Path, pdf } from '@react-pdf/renderer';
import {
  AlignmentType,
  BorderStyle,
  Document as DocxDocument,
  Footer,
  Header,
  HorizontalPositionAlign,
  HorizontalPositionRelativeFrom,
  ImageRun,
  LevelFormat,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  UnderlineType,
  VerticalPositionAlign,
  VerticalPositionRelativeFrom,
  WidthType,
} from 'docx';
import type { CompanyData, DocumentData, EmployeeData, TemplateData } from './types';
import { placeholderMap, renderPlaceholders, safeFilename } from './utils';
import { buildSalarySlipView, type SalarySlipPairRow } from './salary-slip';
import { buildAuthorizationView } from './authorization';
import { LETTERHEAD, OFFER_WORDMARK_DATA_URL, LETTERHEAD_MARK_DATA_URL, LETTERHEAD_WATERMARK_DATA_URL, documentLogoDataUrl } from './letterhead';
import { getLetterheadDetails } from './letterhead-details';
import { resolveOfferLetter } from './offer-letter';
import { validateForExport } from './validation';
import { docxLetterLayout, pdfLetterLayout } from './document-layout';

function preserveRepeatedSpaces(text:string){
  return text.replace(/ {2,}/g,(run)=>'\u00A0'.repeat(Math.max(1,run.length-1))+' ');
}
function cleanOrphanMarkup(input:string){
  return input
    .replace(/&lt;\/?(?:p|div|li|h[1-6])&gt;/gi,' ')
    .replace(/(^|[\s\n])\/?(?:p|div|li|h[1-6])>(?=\s|[^<])/gi,'$1')
    .replace(/\/?(?:p|div|li|h[1-6])>(?=\s|$)/gi,' ')
    .replace(/\s+\/p>/gi,' ')
    .replace(/\/p>(?=\s|$)/gi,' ');
}
function stripHtml(html:string){
  const text=cleanOrphanMarkup(html)
    .replace(/<br\b[^>]*>/gi,'\n')
    .replace(/<\/(?:p|h[1-6]|li|div)>/gi,'\n')
    .replace(/<[^>]*>/g,'')
    .replace(/&nbsp;|&#160;/gi,'\u00A0')
    .replace(/&ensp;/gi,'\u2002')
    .replace(/&emsp;/gi,'\u2003')
    .replace(/&amp;/g,'&')
    .replace(/&#39;/g,"'")
    .replace(/&quot;/g,'"')
    .replace(/\n{3,}/g,'\n\n');
  return preserveRepeatedSpaces(text).trim();
}
type ExportRun={text:string;bold?:boolean;italic?:boolean;underline?:boolean};
type ExportBlock={text:string;kind:'heading'|'paragraph'|'spacer';align:'left'|'center'|'right'|'justify';gapLines?:number;runs?:ExportRun[]};

function decodeInlineText(input:string){
  return preserveRepeatedSpaces(cleanOrphanMarkup(input)
    .replace(/&nbsp;|&#160;/gi,'\u00A0')
    .replace(/&ensp;/gi,'\u2002')
    .replace(/&emsp;/gi,'\u2003')
    .replace(/&amp;/g,'&')
    .replace(/&#39;/g,"'")
    .replace(/&quot;/g,'"'));
}

function inlineRuns(html:string):ExportRun[]{
  const runs:ExportRun[]=[];
  let bold=0,italic=0,underline=0;
  const tokenRe=/(<\/?(?:strong|b|em|i|u)\b[^>]*>|<br\b[^>]*>|[^<]+)/gi;
  for(const match of html.matchAll(tokenRe)){
    const token=match[0];
    if(/^<br\b/i.test(token)){runs.push({text:'\n',bold:bold>0,italic:italic>0,underline:underline>0});continue;}
    if(/^<\/?strong\b/i.test(token)||/^<\/?b\b/i.test(token)){bold+=/^<\//.test(token)?-1:1;bold=Math.max(0,bold);continue;}
    if(/^<\/?em\b/i.test(token)||/^<\/?i\b/i.test(token)){italic+=/^<\//.test(token)?-1:1;italic=Math.max(0,italic);continue;}
    if(/^<\/?u\b/i.test(token)){underline+=/^<\//.test(token)?-1:1;underline=Math.max(0,underline);continue;}
    const text=decodeInlineText(token.replace(/<[^>]*>/g,''));
    if(text)runs.push({text,bold:bold>0,italic:italic>0,underline:underline>0});
  }
  return runs;
}
function htmlBlocks(html:string):ExportBlock[]{
  const blocks:ExportBlock[]=[];
  const re=/<(h[1-6]|p|li)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
  for(const match of html.matchAll(re)){
    const tag=match[1].toLowerCase(); const attrs=match[2]||''; const raw=cleanOrphanMarkup(match[3]||''); const text=stripHtml(raw);
    const styleAlign=(attrs.match(/text-align\s*:\s*(left|center|right|justify)/i)?.[1]?.toLowerCase()||'') as ExportBlock['align']|'';
    if(!text){
      if(tag==='p' && /^(?:\s|&nbsp;|&#160;|&#x[a-f0-9]+;|<br\b[^>]*>)*$/i.test(raw)) blocks.push({text:' ',kind:'spacer',align:'left',gapLines:1});
      continue;
    }
    blocks.push({text,kind:tag.startsWith('h')?'heading':'paragraph',align:styleAlign||(tag.startsWith('h')?'center':'justify'),runs:inlineRuns(raw)});
  }
  if(blocks.length)return blocks;
  return stripHtml(html).split(/\n+/).filter(Boolean).map(text=>({text,kind:'paragraph' as const,align:'justify' as const}));
}
function dataUrlBytes(dataUrl?:string){ if(!dataUrl) return undefined; const base64=dataUrl.split(',')[1]; if(!base64) return undefined; return Uint8Array.from(atob(base64), c=>c.charCodeAt(0)); }
function loadBrowserImage(dataUrl:string){ return new Promise<HTMLImageElement>((resolve,reject)=>{const image=new window.Image();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('Invalid image'));image.src=dataUrl;}); }
async function normalizeExportImage(dataUrl?:string){
  if(!dataUrl) return undefined;
  const match=dataUrl.match(/^data:image\/(png|jpe?g|webp);base64,/i); if(!match) return undefined;
  const image=await loadBrowserImage(dataUrl); let normalized=dataUrl; let type:'png'|'jpg'=match[1].toLowerCase()==='png'?'png':'jpg';
  if(match[1].toLowerCase()==='webp'){const canvas=document.createElement('canvas');canvas.width=image.naturalWidth||image.width;canvas.height=image.naturalHeight||image.height;const ctx=canvas.getContext('2d');if(!ctx) throw new Error('Unable to prepare image for Word export.');ctx.drawImage(image,0,0);normalized=canvas.toDataURL('image/png');type='png';}
  return {dataUrl:normalized,data:dataUrlBytes(normalized)!,type,width:image.naturalWidth||image.width||1,height:image.naturalHeight||image.height||1};
}
async function makeDocxImageRun(dataUrl:string|undefined,maxWidth:number,maxHeight:number){const image=await normalizeExportImage(dataUrl);if(!image)return undefined;const scale=Math.min(maxWidth/image.width,maxHeight/image.height);return new ImageRun({data:image.data,type:image.type,transformation:{width:Math.max(1,Math.round(image.width*scale)),height:Math.max(1,Math.round(image.height*scale))}});}
async function makeDocxWatermarkRun(offer=false){
  let watermark=LETTERHEAD_WATERMARK_DATA_URL;
  if(offer){
    const source=await loadBrowserImage(LETTERHEAD_MARK_DATA_URL);
    const canvas=document.createElement('canvas');canvas.width=source.naturalWidth;canvas.height=source.naturalHeight;
    const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Unable to prepare offer watermark');
    ctx.globalAlpha=.14;ctx.drawImage(source,0,0);watermark=canvas.toDataURL('image/png');
  }
  const image=await normalizeExportImage(watermark); if(!image)return undefined;
  const width=Math.round(794*(LETTERHEAD.watermarkWidthPercent/100));
  const height=Math.round(width*(image.height/image.width));
  return new ImageRun({
    data:image.data,
    type:image.type,
    transformation:{width,height},
    floating:{
      behindDocument:true,
      allowOverlap:true,
      horizontalPosition:{relative:HorizontalPositionRelativeFrom.PAGE,align:HorizontalPositionAlign.CENTER},
      verticalPosition:{relative:VerticalPositionRelativeFrom.PAGE,align:VerticalPositionAlign.CENTER},
    },
  });
}

const PDF_A4_WIDTH=595.28;
const PDF_A4_HEIGHT=841.89;
const PDF_A4_SIZE:[number,number]=[PDF_A4_WIDTH,PDF_A4_HEIGHT];
const PDF_WATERMARK_WIDTH=PDF_A4_WIDTH*(LETTERHEAD.watermarkWidthPercent/100);
const PDF_WATERMARK_HEIGHT=PDF_WATERMARK_WIDTH/LETTERHEAD.watermarkAspectRatio;

const styles=StyleSheet.create({
  page:{ width:PDF_A4_WIDTH,height:PDF_A4_HEIGHT,minHeight:PDF_A4_HEIGHT,maxHeight:PDF_A4_HEIGHT,paddingTop:86,paddingBottom:68,paddingHorizontal:44,fontSize:9.15,fontFamily:'Helvetica',lineHeight:1.32,color:'#111' },
  p:{ marginBottom:5,textAlign:'justify' },
  heading:{ marginBottom:6,textAlign:'center',fontSize:10.8,fontWeight:700 },
  letterheadLogo:{ position:'absolute',top:30,left:48,width:142,height:41,objectFit:'contain' },
  letterheadWatermark:{ position:'absolute',top:(PDF_A4_HEIGHT-PDF_WATERMARK_HEIGHT)/2,left:(PDF_A4_WIDTH-PDF_WATERMARK_WIDTH)/2,width:PDF_WATERMARK_WIDTH,height:PDF_WATERMARK_HEIGHT,objectFit:'contain',opacity:LETTERHEAD.watermarkOpacity },
  letterheadFooter:{ position:'absolute',bottom:18,left:28,right:28,fontSize:7.8,fontFamily:'Helvetica',color:'#30343a' },
  letterheadFooterRow:{ flexDirection:'row',alignItems:'flex-end' },
  footerLeft:{ width:'30%',textAlign:'left',color:LETTERHEAD.brandColor,fontWeight:700,textDecoration:'underline' },
  footerCenter:{ width:'45%',textAlign:'center',fontWeight:700 },
  footerRight:{ width:'25%',textAlign:'right',fontWeight:700 },
  footerAddress:{ marginTop:5,textAlign:'center',fontSize:7.4,fontWeight:700 },
  salaryPage:{ width:PDF_A4_WIDTH,height:PDF_A4_HEIGHT,minHeight:PDF_A4_HEIGHT,maxHeight:PDF_A4_HEIGHT,paddingTop:86,paddingBottom:66,paddingHorizontal:44,fontSize:8.5,fontFamily:'Helvetica',color:'#111' },
  salaryHead:{ alignItems:'center',justifyContent:'center',marginBottom:10 },
  salaryCompany:{ fontSize:12.5,fontWeight:700,textAlign:'center' },
  salaryTitle:{ marginTop:3,fontSize:9.5,fontWeight:700,textAlign:'center' },
  salaryTable:{ width:'100%',borderTopWidth:0.7,borderLeftWidth:0.7,borderColor:'#555' }, salaryRow:{ flexDirection:'row' },
  salaryLabel:{ width:'18%',paddingVertical:3,paddingHorizontal:4,borderRightWidth:0.7,borderBottomWidth:0.7,borderColor:'#555',fontWeight:700 },
  salaryValue:{ width:'32%',paddingVertical:3,paddingHorizontal:4,borderRightWidth:0.7,borderBottomWidth:0.7,borderColor:'#555' },
  salaryEarnLabel:{ width:'34%',paddingVertical:3,paddingHorizontal:4,borderRightWidth:0.7,borderBottomWidth:0.7,borderColor:'#555' },
  salaryAmount:{ width:'16%',paddingVertical:3,paddingHorizontal:4,borderRightWidth:0.7,borderBottomWidth:0.7,borderColor:'#555',textAlign:'right' },
  salaryHeadCellLabel:{ width:'34%',paddingVertical:3,paddingHorizontal:4,borderRightWidth:0.7,borderBottomWidth:0.7,borderColor:'#555',fontWeight:700,textAlign:'center',backgroundColor:'#f2f2f2' },
  salaryHeadCellAmount:{ width:'16%',paddingVertical:3,paddingHorizontal:4,borderRightWidth:0.7,borderBottomWidth:0.7,borderColor:'#555',fontWeight:700,textAlign:'center',backgroundColor:'#f2f2f2' },
  salaryTotalLabel:{ width:'34%',paddingVertical:3,paddingHorizontal:4,borderRightWidth:0.7,borderBottomWidth:0.7,borderColor:'#555',fontWeight:700,backgroundColor:'#fafafa' },
  salaryTotalAmount:{ width:'16%',paddingVertical:3,paddingHorizontal:4,borderRightWidth:0.7,borderBottomWidth:0.7,borderColor:'#555',fontWeight:700,textAlign:'right',backgroundColor:'#fafafa' },
  salaryNet:{ flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingVertical:5,paddingHorizontal:5,borderLeftWidth:0.7,borderRightWidth:0.7,borderBottomWidth:0.7,borderColor:'#555',fontSize:9.5,fontWeight:700 },
  salaryMoney:{ flexDirection:'row',alignItems:'center',justifyContent:'flex-end' },
  rupeeIcon:{ width:7.5,height:10,marginRight:1.5 },
  salaryWords:{ flexDirection:'row',paddingVertical:5,paddingHorizontal:5,borderLeftWidth:0.7,borderRightWidth:0.7,borderBottomWidth:0.7,borderColor:'#555' },
  salaryWordsLabel:{ width:'34%',fontWeight:700 }, salaryWordsValue:{ width:'66%' },
  salarySystemFooter:{ marginTop:10,textAlign:'center',fontSize:7.4,fontWeight:700 },
  authBlock:{ marginTop:9 },
  authRight:{ alignItems:'flex-end' }, authCenter:{ alignItems:'center' }, authLeft:{ alignItems:'flex-start' },
  authFor:{ fontSize:8.2,marginBottom:3 }, authName:{ fontSize:8.2,fontWeight:700,marginTop:2 }, authDesignation:{ fontSize:7.6,color:'#4b5563' },
  authSignature:{ maxWidth:82,maxHeight:36,objectFit:'contain' }, authStamp:{ maxWidth:68,maxHeight:68,objectFit:'contain',marginTop:3 },
});

function PdfLetterhead({company,offer=false}:{company:CompanyData;offer?:boolean}){
  const details=getLetterheadDetails(company);
  const topLogo=offer?OFFER_WORDMARK_DATA_URL:documentLogoDataUrl(company);
  return <>
    <Image fixed src={topLogo} style={[styles.letterheadLogo,offer?{top:34,left:54,width:164,height:42}:{}]}/>
    <Image fixed src={LETTERHEAD_MARK_DATA_URL} style={[styles.letterheadWatermark,offer?{opacity:0.14}:{}]}/>
    <View fixed style={[styles.letterheadFooter,offer?{fontSize:8.5}:{}]}>
      <View style={styles.letterheadFooterRow}>
        <Text style={styles.footerLeft}>{details.website}</Text>
        <Text style={styles.footerCenter}>{details.legalName}</Text>
        <Text style={styles.footerRight}>{details.phone}</Text>
      </View>
      <Text style={[styles.footerAddress,offer?{fontSize:9}:{}]}>{details.address}</Text>
    </View>
  </>;
}

function pdfAuthAlignment(value:CompanyData['stampAlignment']){ return value==='left'?styles.authLeft:value==='center'?styles.authCenter:styles.authRight; }
function pdfSignatureAlignment(value:CompanyData['signatureAlignment']){ return value==='left'?styles.authLeft:value==='center'?styles.authCenter:styles.authRight; }

function PdfAuthorization({company,doc,compact=false}:{company:CompanyData;doc:DocumentData;compact?:boolean}){
  const view=buildAuthorizationView(company,doc);
  return <View wrap={false} style={[styles.authBlock,pdfAuthAlignment(view.stampAlignment),compact?{marginTop:12}:{}]}>
    <Text style={styles.authFor}>For {view.companyName}</Text>
    {view.showSignature&&view.signatureDataUrl?<View style={[{width:'100%'},pdfSignatureAlignment(view.signatureAlignment)]}><Image src={view.signatureDataUrl} style={[styles.authSignature,{width:Math.min(120,Math.max(50,view.signatureWidth*0.72))}]}/></View>:null}
    {compact&&!view.showSignature&&view.showStamp&&view.stampDataUrl?<Image src={view.stampDataUrl} style={[styles.authStamp,{width:Math.min(100,Math.max(45,view.stampWidth*0.72))}]}/>:null}
    <Text style={styles.authName}>{view.signatoryName}</Text>
    {view.signatoryDesignation?<Text style={styles.authDesignation}>{view.signatoryDesignation}</Text>:null}
    {(!compact||view.showSignature)&&view.showStamp&&view.stampDataUrl?<Image src={view.stampDataUrl} style={[styles.authStamp,{width:Math.min(100,Math.max(45,view.stampWidth*0.72))}]}/>:null}
  </View>;
}

function PdfMoney({currencyCode,currencySymbol,amountValue,formatted}:{currencyCode:string;currencySymbol:string;amountValue:string;formatted:string}){
  if(currencyCode!=='INR') return <Text>{formatted}</Text>;
  return <View style={styles.salaryMoney}>
    <Svg viewBox="0 0 10 14" style={styles.rupeeIcon}>
      <Path d="M1 1.5 H9 M1 4.2 H9 M2 1.5 H5.4 C7.1 1.5 8 2.4 8 3.6 C8 5.0 6.8 5.8 4.5 5.8 H2.2 M4.4 5.8 L8.5 12" stroke="#111111" strokeWidth={1.25} fill="none"/>
    </Svg>
    <Text>{amountValue}</Text>
  </View>;
}

function PdfSalary({company,employee,doc}:{company:CompanyData;employee:EmployeeData;doc:DocumentData}){
  const view=buildSalarySlipView(company,employee,doc); const rowCount=Math.max(view.earnings.length,view.deductions.length,1);
  return <Page size={{width:PDF_A4_WIDTH,height:PDF_A4_HEIGHT}} style={styles.salaryPage} wrap={false}>
    <PdfLetterhead company={company}/>
    <View style={styles.salaryHead}><Text style={styles.salaryCompany}>{view.companyName}</Text><Text style={styles.salaryTitle}>{view.title}</Text></View>
    <View style={styles.salaryTable}>{view.employeeRows.map((r,i)=><View style={styles.salaryRow} key={i}><Text style={styles.salaryLabel}>{r[0]}</Text><Text style={styles.salaryValue}>{r[1]}</Text><Text style={styles.salaryLabel}>{r[2]}</Text><Text style={styles.salaryValue}>{r[3]}</Text></View>)}</View>
    <View style={[styles.salaryTable,{marginTop:8}]}>
      <View style={styles.salaryRow}><Text style={styles.salaryHeadCellLabel}>Earnings</Text><Text style={styles.salaryHeadCellAmount}>{view.amountColumnTitle}</Text><Text style={styles.salaryHeadCellLabel}>Deductions</Text><Text style={styles.salaryHeadCellAmount}>{view.amountColumnTitle}</Text></View>
      {Array.from({length:rowCount},(_,i)=>{const e=view.earnings[i];const d=view.deductions[i];return <View style={styles.salaryRow} key={i}><Text style={styles.salaryEarnLabel}>{e?.label||''}</Text><Text style={styles.salaryAmount}>{e?.amount||''}</Text><Text style={styles.salaryEarnLabel}>{d?.label||''}</Text><Text style={styles.salaryAmount}>{d?.amount||''}</Text></View>})}
      <View style={styles.salaryRow}><Text style={styles.salaryTotalLabel}>Gross Earnings</Text><Text style={styles.salaryTotalAmount}>{view.grossAmount}</Text><Text style={styles.salaryTotalLabel}>Total Deductions</Text><Text style={styles.salaryTotalAmount}>{view.deductionAmount}</Text></View>
    </View>
    <View style={styles.salaryNet}><Text>Net Pay Amount</Text><PdfMoney currencyCode={view.currencyCode} currencySymbol={view.currencySymbol} amountValue={view.netAmountValue} formatted={view.netAmount}/></View>
    <View style={styles.salaryWords}><Text style={styles.salaryWordsLabel}>Net Pay Amount (in words)</Text><Text style={styles.salaryWordsValue}>{view.amountInWords}</Text></View>
    {(()=>{const auth=buildAuthorizationView(company,doc);return auth.showStamp&&auth.stampDataUrl?<View wrap={false} style={[styles.authLeft,{marginTop:10}]}><Image src={auth.stampDataUrl} style={[styles.authStamp,{width:Math.min(100,Math.max(45,auth.stampWidth*0.72))}]}/></View>:null})()}
    <Text style={styles.salarySystemFooter}>{view.systemFooter}</Text>
  </Page>;
}

function PdfLetter({company,employee,doc,template}:{company:CompanyData;employee:EmployeeData;doc:DocumentData;template:TemplateData}){
  const values=placeholderMap(company,employee,doc);
  const rendered=renderPlaceholders(doc.customBodyHtml||template.bodyHtml,values);
  const blocks=htmlBlocks(rendered);
  const layout=pdfLetterLayout(rendered);
  return <Page size={{width:PDF_A4_WIDTH,height:PDF_A4_HEIGHT}} style={[styles.page,{fontSize:layout.fontSize,lineHeight:layout.lineHeight}]} wrap={false}>
    <PdfLetterhead company={company}/>
    {blocks.map((block,i)=>block.kind==='spacer'
      ?<View key={i} style={{height:Math.max(12,layout.fontSize*layout.lineHeight*(block.gapLines||1))}}/>
      :<Text key={i} style={block.kind==='heading'
        ?[styles.heading,{textAlign:block.align,fontSize:layout.headingSize,marginBottom:layout.headingGap}]
        :[styles.p,{textAlign:block.align,marginBottom:layout.paragraphGap}]
      }>{(block.runs?.length?block.runs:[{text:block.text}]).map((run,runIndex)=><Text key={runIndex} style={{fontWeight:run.bold?700:400,fontStyle:run.italic?'italic':'normal',textDecoration:run.underline?'underline':'none'}}>{run.text}</Text>)}</Text>)}
    <PdfAuthorization company={company} doc={doc} compact/>
  </Page>;
}

function PdfOffer({company,employee,doc,template}:{company:CompanyData;employee:EmployeeData;doc:DocumentData;template:TemplateData}){
  const m=resolveOfferLetter(company,employee,doc,template);
  return <Page size="A4" wrap style={{paddingTop:88,paddingBottom:68,paddingHorizontal:54,fontSize:10.5,fontFamily:'Helvetica',lineHeight:1.35,color:'#111'}}>
    <PdfLetterhead company={company} offer/>
    {m.blocks.map((b,i)=>{
      if(b.kind==='header')return <View key={i} style={{flexDirection:'row',justifyContent:'space-between',marginBottom:10}}><Text style={{fontWeight:700}}>ID- {m.employeeId}</Text><Text style={{fontWeight:700}}>Date:- {m.offerDate}</Text></View>;
      if(b.kind==='signature')return <View key={i} wrap={false} style={{flexDirection:'row',alignItems:'center',marginBottom:4,gap:10}}>{m.signature&&<Image src={m.signature} style={{width:102,height:37,objectFit:'contain'}}/>}{m.stamp&&<Image src={m.stamp} style={{width:54,height:54,objectFit:'contain'}}/>}</View>;
      if(b.kind==='spacer')return <View key={i} style={{height:14.2}}/>;
      return <View key={i} style={{marginBottom:b.listGroup!==undefined?1:5,flexDirection:'row',paddingLeft:b.listGroup!==undefined?8:0}}>
        {b.listGroup!==undefined&&<Text style={{width:15}}>{b.bullet?'•':b.listIndex+'.'}</Text>}
        <Text style={{flex:1,textAlign:b.align,fontSize:b.kind==='heading'?11:10.5}}>{b.runs.map((r,j)=><Text key={j} style={{fontWeight:r.bold||b.kind==='heading'?700:400,fontStyle:r.italic?'italic':'normal',textDecoration:r.underline?'underline':'none'}}>{r.text}</Text>)}</Text>
      </View>;
    })}
  </Page>;
}

function PdfDoc(props:{company:CompanyData;employee:EmployeeData;doc:DocumentData;template:TemplateData}){
  return <Document>{props.doc.type==='salary-slip'?<PdfSalary company={props.company} employee={props.employee} doc={props.doc}/>:props.doc.type==='offer-letter'?<PdfOffer {...props}/>:<PdfLetter {...props}/>}</Document>;
}

export async function downloadPdf(company:CompanyData,employee:EmployeeData,doc:DocumentData,template:TemplateData){
  if(doc.type==='offer-letter'){const errors=validateForExport(company,employee,doc,template);if(errors.length)throw new Error(errors.join('; '));}
  const offer=doc.type==='offer-letter';
  const [logo,signature,stamp]=await Promise.all([normalizeExportImage(offer?undefined:company.logoDataUrl),normalizeExportImage(offer&&company.offerSignatureEnabled===false?undefined:company.signatureDataUrl),normalizeExportImage(offer&&(company.stampEnabled===false||doc.includeStamp===false)?undefined:company.stampDataUrl)]);
  const exportCompany={...company,logoDataUrl:logo?.dataUrl,signatureDataUrl:signature?.dataUrl,stampDataUrl:stamp?.dataUrl};
  const blob=await pdf(<PdfDoc company={exportCompany} employee={employee} doc={doc} template={template}/>).toBlob();
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob);
  a.download=`${safeFilename(doc.type==='offer-letter'?(doc.offerEmployeeName??employee.fullName):employee.fullName)}_${safeFilename(doc.type.replaceAll('-','_'))}${doc.type==='salary-slip'&&doc.salaryMonth?`_${doc.salaryMonth}_${doc.salaryYear}`:''}.pdf`;
  a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}

const border={style:BorderStyle.SINGLE,size:4,color:'555555'} as const;
const tableBorders={top:border,bottom:border,left:border,right:border,insideHorizontal:border,insideVertical:border};
const noBorder={style:BorderStyle.NIL,size:0,color:'FFFFFF'} as const;
const noTableBorders={top:noBorder,bottom:noBorder,left:noBorder,right:noBorder,insideHorizontal:noBorder,insideVertical:noBorder};
function docxCell(text:string,{bold=false,align=AlignmentType.LEFT,width}:{bold?:boolean;align?:typeof AlignmentType[keyof typeof AlignmentType];width:number}){
  return new TableCell({width:{size:width,type:WidthType.PERCENTAGE},children:[new Paragraph({alignment:align,children:[new TextRun({text,bold,size:18})]})]});
}
function employeeDocxRow(row:SalarySlipPairRow){
  return new TableRow({children:[docxCell(row[0],{bold:true,width:18}),docxCell(row[1],{width:32}),docxCell(row[2],{bold:true,width:18}),docxCell(row[3],{width:32})]});
}
function docxAlignment(value:CompanyData['stampAlignment']){ return value==='left'?AlignmentType.LEFT:value==='center'?AlignmentType.CENTER:AlignmentType.RIGHT; }

async function buildDocxLetterhead(company:CompanyData,offer=false){
  const details=getLetterheadDetails(company);
  const logo=await makeDocxImageRun(offer?OFFER_WORDMARK_DATA_URL:documentLogoDataUrl(company),offer?220:145,offer?56:44);
  const watermark=await makeDocxWatermarkRun(offer);
  const headerChildren:Paragraph[]=[new Paragraph({alignment:AlignmentType.LEFT,children:logo?[logo]:[]})];
  if(watermark) headerChildren.push(new Paragraph({children:[watermark]}));
  const header=new Header({children:headerChildren});
  const footer=new Footer({children:[
    new Table({width:{size:100,type:WidthType.PERCENTAGE},borders:noTableBorders,rows:[new TableRow({children:[
      new TableCell({width:{size:30,type:WidthType.PERCENTAGE},children:[new Paragraph({alignment:AlignmentType.LEFT,children:[new TextRun({text:details.website,bold:true,size:offer?18:17,color:LETTERHEAD.brandColor.replace('#',''),underline:{type:UnderlineType.SINGLE}})]})]}),
      new TableCell({width:{size:45,type:WidthType.PERCENTAGE},children:[new Paragraph({alignment:AlignmentType.CENTER,children:[new TextRun({text:details.legalName,bold:true,size:offer?18:17,color:'30343A'})]})]}),
      new TableCell({width:{size:25,type:WidthType.PERCENTAGE},children:[new Paragraph({alignment:AlignmentType.RIGHT,children:[new TextRun({text:details.phone,bold:true,size:offer?18:17,color:'30343A'})]})]}),
    ]})]}),
    new Paragraph({alignment:AlignmentType.CENTER,spacing:{before:70},children:[new TextRun({text:details.address,bold:true,size:offer?18:17,color:'30343A'})]}),
  ]});
  return {header,footer};
}

async function appendDocxAuthorization(children:(Paragraph|Table)[],company:CompanyData,doc:DocumentData,compact=false){
  const view=buildAuthorizationView(company,doc);
  const align=docxAlignment(view.stampAlignment);
  const sigAlign=docxAlignment(view.signatureAlignment);
  const addStamp=async(keepNext:boolean)=>{if(view.showStamp){const image=await makeDocxImageRun(view.stampDataUrl,Math.min(compact?105:125,Math.max(55,view.stampWidth)),Math.min(compact?105:125,Math.max(55,view.stampWidth)));if(image)children.push(new Paragraph({alignment:align,keepNext,children:[image],spacing:{before:compact?20:50,after:0}}));}};
  children.push(new Paragraph({alignment:align,keepNext:true,children:[new TextRun({text:`For ${view.companyName}`,size:compact?17:19})],spacing:{before:compact?100:180,after:20}}));
  if(view.showSignature){const image=await makeDocxImageRun(view.signatureDataUrl,Math.min(compact?125:145,Math.max(55,view.signatureWidth)),compact?42:50);if(image)children.push(new Paragraph({alignment:sigAlign,keepNext:true,children:[image],spacing:{after:0}}));}
  if(compact&&!view.showSignature)await addStamp(true);
  children.push(new Paragraph({alignment:align,keepNext:true,children:[new TextRun({text:view.signatoryName,bold:true,size:compact?17:19})],spacing:{after:0}}));
  if(view.signatoryDesignation)children.push(new Paragraph({alignment:align,keepNext:true,children:[new TextRun({text:view.signatoryDesignation,size:compact?16:18})],spacing:{after:0}}));
  if(!compact||view.showSignature)await addStamp(false);
}

async function appendOfferDocx(children:(Paragraph|Table)[],company:CompanyData,employee:EmployeeData,doc:DocumentData,template:TemplateData){
  const m=resolveOfferLetter(company,employee,doc,template);
  const groups=new Set<number>();
  for(const b of m.blocks){
    if(b.kind==='header'){
      children.push(new Table({width:{size:100,type:WidthType.PERCENTAGE},borders:noTableBorders,rows:[new TableRow({children:[
        new TableCell({width:{size:50,type:WidthType.PERCENTAGE},children:[new Paragraph({children:[new TextRun({text:'ID- '+m.employeeId,bold:true,size:21})]})]}),
        new TableCell({width:{size:50,type:WidthType.PERCENTAGE},children:[new Paragraph({alignment:AlignmentType.RIGHT,children:[new TextRun({text:'Date:- '+m.offerDate,bold:true,size:21})]})]})
      ]})]}));continue;
    }
    if(b.kind==='signature'){
      const images=await Promise.all([makeDocxImageRun(m.signature,136,49),makeDocxImageRun(m.stamp,72,72)]);
      const runs=images.filter((x):x is ImageRun=>!!x);
      if(runs.length)children.push(new Paragraph({children:runs,spacing:{after:80},keepNext:true}));
      continue;
    }
    if(b.kind==='spacer'){children.push(new Paragraph({children:[new TextRun({text:' ',size:21})],spacing:{line:324,after:0}}));continue;}
    if(b.listGroup!==undefined&&!b.bullet)groups.add(b.listGroup);
    const runs=b.runs.flatMap(r=>r.text.split('\n').map((line,j)=>new TextRun({text:line,break:j?1:undefined,font:'Arial',size:b.kind==='heading'?22:21,bold:!!r.bold||b.kind==='heading',italics:!!r.italic,underline:r.underline?{type:UnderlineType.SINGLE}:undefined})));
    children.push(new Paragraph({alignment:b.align==='center'?AlignmentType.CENTER:b.align==='right'?AlignmentType.RIGHT:b.align==='justify'?AlignmentType.JUSTIFIED:AlignmentType.LEFT,children:runs,spacing:{line:324,after:b.listGroup!==undefined?20:100},keepLines:true,numbering:b.listGroup!==undefined&&!b.bullet?{reference:'offer-list-'+b.listGroup,level:0}:undefined,bullet:b.bullet?{level:0}:undefined}));
  }
  return Array.from(groups).map(group=>({reference:'offer-list-'+group,levels:[{level:0,format:LevelFormat.DECIMAL,text:'%1.',alignment:AlignmentType.LEFT,style:{paragraph:{indent:{left:360,hanging:240}}}}]}));
}

export async function downloadDocx(company:CompanyData,employee:EmployeeData,doc:DocumentData,template:TemplateData){
  if(doc.type==='offer-letter'){const errors=validateForExport(company,employee,doc,template);if(errors.length)throw new Error(errors.join('; '));}
  const values=placeholderMap(company,employee,doc); const rendered=renderPlaceholders(doc.customBodyHtml||template.bodyHtml,values); const blocks=htmlBlocks(rendered); const letterLayout=docxLetterLayout(rendered); const children:(Paragraph|Table)[]=[];
  const offer=doc.type==='offer-letter';
  const offerNumbering=offer?await appendOfferDocx(children,company,employee,doc,template):[];
  if(offer){/* canonical offer blocks already appended */}else if(doc.type==='salary-slip'){
    const view=buildSalarySlipView(company,employee,doc); const rowCount=Math.max(view.earnings.length,view.deductions.length,1);
    children.push(new Paragraph({alignment:AlignmentType.CENTER,children:[new TextRun({text:view.companyName,bold:true,size:26})]}));
    children.push(new Paragraph({alignment:AlignmentType.CENTER,children:[new TextRun({text:view.title,bold:true,size:20})],spacing:{after:110}}));
    children.push(new Table({width:{size:100,type:WidthType.PERCENTAGE},borders:tableBorders,rows:view.employeeRows.map(employeeDocxRow)}));
    const salaryRows=[new TableRow({children:[docxCell('Earnings',{bold:true,align:AlignmentType.CENTER,width:34}),docxCell(view.amountColumnTitle,{bold:true,align:AlignmentType.CENTER,width:16}),docxCell('Deductions',{bold:true,align:AlignmentType.CENTER,width:34}),docxCell(view.amountColumnTitle,{bold:true,align:AlignmentType.CENTER,width:16})]})];
    for(let i=0;i<rowCount;i++){const e=view.earnings[i];const d=view.deductions[i];salaryRows.push(new TableRow({children:[docxCell(e?.label||'',{width:34}),docxCell(e?.amount||'',{align:AlignmentType.RIGHT,width:16}),docxCell(d?.label||'',{width:34}),docxCell(d?.amount||'',{align:AlignmentType.RIGHT,width:16})]}));}
    salaryRows.push(new TableRow({children:[docxCell('Gross Earnings',{bold:true,width:34}),docxCell(view.grossAmount,{bold:true,align:AlignmentType.RIGHT,width:16}),docxCell('Total Deductions',{bold:true,width:34}),docxCell(view.deductionAmount,{bold:true,align:AlignmentType.RIGHT,width:16})]}));
    children.push(new Paragraph({text:'',spacing:{after:70}}));
    children.push(new Table({width:{size:100,type:WidthType.PERCENTAGE},borders:tableBorders,rows:salaryRows}));
    children.push(new Table({width:{size:100,type:WidthType.PERCENTAGE},borders:tableBorders,rows:[new TableRow({children:[docxCell('Net Pay Amount',{bold:true,width:70}),docxCell(view.netAmount,{bold:true,align:AlignmentType.RIGHT,width:30})]}),new TableRow({children:[docxCell('Net Pay Amount (in words)',{bold:true,width:34}),docxCell(view.amountInWords,{width:66})]})]}));
    const salaryAuth=buildAuthorizationView(company,doc);
    if(salaryAuth.showStamp&&salaryAuth.stampDataUrl){const stamp=await makeDocxImageRun(salaryAuth.stampDataUrl,Math.min(140,Math.max(60,salaryAuth.stampWidth)),Math.min(140,Math.max(60,salaryAuth.stampWidth)));if(stamp)children.push(new Paragraph({alignment:AlignmentType.LEFT,children:[stamp],spacing:{before:140}}));}
    children.push(new Paragraph({alignment:AlignmentType.CENTER,children:[new TextRun({text:view.systemFooter,bold:true,size:16})],spacing:{before:100}}));
  } else {
    blocks.forEach(block=>{
      if(block.kind==='spacer'){
        children.push(new Paragraph({children:[new TextRun({text:' ',size:letterLayout.bodySize})],spacing:{line:260,after:0,before:0}}));
        return;
      }
      children.push(new Paragraph({
        alignment:block.align==='center'?AlignmentType.CENTER:block.align==='right'?AlignmentType.RIGHT:block.align==='left'?AlignmentType.LEFT:AlignmentType.JUSTIFIED,
        children:(block.runs?.length?block.runs:[{text:block.text}]).map(run=>new TextRun({
          text:run.text,
          size:block.kind==='heading'?letterLayout.headingSize:letterLayout.bodySize,
          bold:block.kind==='heading'||!!run.bold,
          italics:!!run.italic,
          underline:run.underline?{type:UnderlineType.SINGLE}:undefined,
        })),
        spacing:{after:block.kind==='heading'?letterLayout.headingAfter:letterLayout.paragraphAfter,line:260},
        keepLines:true,
      }));
    });
    await appendDocxAuthorization(children,company,doc,true);
  }
  const {header,footer}=await buildDocxLetterhead(company,offer);
  const out=new DocxDocument({numbering:offer?{config:offerNumbering}:undefined,sections:[{
    properties:{page:{size:{width:11906,height:16838},margin:offer?{top:1760,bottom:1360,left:1077,right:1077,header:680,footer:360}:{top:1120,bottom:960,left:950,right:950,header:300,footer:300}}},
    headers:{default:header},
    footers:{default:footer},
    children,
  }]});
  const blob=await Packer.toBlob(out); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=`${safeFilename(doc.type==='offer-letter'?(doc.offerEmployeeName??employee.fullName):employee.fullName)}_${safeFilename(doc.type.replaceAll('-','_'))}.docx`; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
