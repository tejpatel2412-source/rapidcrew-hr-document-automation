function preserveRepeatedSpaces(text:string){
  return text.replace(/ {2,}/g,(run)=>'\u00A0'.repeat(Math.max(1,run.length-1))+' ');
}
// Remove escaped or truncated block-tag text without touching real HTML tags.
export function cleanOrphanMarkup(input:string){
  return input
    .replace(/(?:&lt;|&#60;|&#x3c;|&amp;lt;)\s*\/?(?:p|div|li|h[1-6])(?=\s|>|&gt;|&#62;|&#x3e;|&amp;gt;)(?:(?!<|>|&gt;|&#62;|&#x3e;|&amp;gt;)[\s\S])*?(?:>|&gt;|&#62;|&#x3e;|&amp;gt;)/gi,'')
    .replace(/(^|[\s>]|&nbsp;|&#160;)\/?(?:p|div|li|h[1-6])(?:\s+(?:style|class|align|dir|id|data-[\w-]+)\s*=\s*(?:(?!<|>|&gt;|&#62;|&#x3e;|&amp;gt;)[\s\S])*?)?(?:>|&gt;|&#62;|&#x3e;|&amp;gt;)/gi,'$1');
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
  const tokenRe=/<[^>]*>|[^<]+|</g;
  for(const match of html.matchAll(tokenRe)){
    const token=match[0];
    if(/^<br\b/i.test(token)){runs.push({text:'\n',bold:bold>0,italic:italic>0,underline:underline>0});continue;}
    if(/^<\/?strong\b/i.test(token)||/^<\/?b\b/i.test(token)){bold+=/^<\//.test(token)?-1:1;bold=Math.max(0,bold);continue;}
    if(/^<\/?em\b/i.test(token)||/^<\/?i\b/i.test(token)){italic+=/^<\//.test(token)?-1:1;italic=Math.max(0,italic);continue;}
    if(/^<\/?u\b/i.test(token)){underline+=/^<\//.test(token)?-1:1;underline=Math.max(0,underline);continue;}
    if(/^<[^>]*>$/.test(token))continue;
    const text=decodeInlineText(token);
    if(text)runs.push({text,bold:bold>0,italic:italic>0,underline:underline>0});
  }
  return runs;
}
export function htmlBlocks(html:string):ExportBlock[]{
  html=cleanOrphanMarkup(html);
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
