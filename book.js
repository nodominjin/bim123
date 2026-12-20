/* Local OOXML / CSV adapter for the interactive viewer. Macros and formulas never execute. */
const Book=(()=>{
  'use strict';
  const text=(e,tag)=>e.getElementsByTagNameNS('*',tag)[0]?.textContent??'';
  const all=(e,tag)=>Array.from(e.getElementsByTagNameNS('*',tag));
  const strings=e=>all(e,'t').map(t=>t.textContent).join('');
  const letter=i=>i<26?String.fromCharCode(65+i):letter(Math.floor(i/26)-1)+letter(i%26);
  const col=s=>Array.from(s.match(/^[A-Z]+/i)?.[0]?.toUpperCase()||'').reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)-1;
  function csv(s) {
    s=s.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
    const delim=s.slice(0,s.indexOf('\n')).includes('\t')?'\t':',';
    let cell='',line=[],quote=false;const rows=[];
    for(let i=0;i<s.length;i++) {
      const c=s[i];
      if(c==='"') {
        if(quote&&s[i+1]==='"'){cell+='"';i++;}else quote=!quote;
      }else if(!quote&&(c===delim||c==='\n')) {
        line.push(cell);cell='';if(c==='\n'){rows.push(line);line=[];}
      }else cell+=c;
    }
    if(quote)throw Error('CSV의 따옴표가 닫히지 않았습니다.');
    if(line.length||cell)rows.push([...line,cell]);
    return [{name:'CSV',rows,merges:[]}];
  }
  async function read(file) {
    const data=await file.arrayBuffer();
    if(/\.(csv|tsv)$/i.test(file.name)){
      let s;try{s=new TextDecoder('utf-8',{fatal:true}).decode(data);}catch{s=new TextDecoder('euc-kr').decode(data);}
      return csv(s);
    }
    if(/\.xls$/i.test(file.name))throw Error('이전 형식(.xls)은 Excel에서 .xlsx로 저장해 주세요.');
    const zip=await JSZip.loadAsync(data).catch(()=>{throw Error('엑셀을 열지 못했습니다. 암호가 없는 .xlsx 또는 CSV를 선택해 주세요.');});
    let budget=250000000;
    async function xml(path) {
      const f=zip.file(path); if(!f)throw Error('엑셀에서 필요한 시트를 읽을 수 없습니다. Excel에서 다시 저장해 주세요.');
      const s=await f.async('string');budget-=s.length;
      if(budget<0)throw Error('내역서가 큽니다. 사용할 시트만 별도로 저장해 주세요.');
      if(/<!DOCTYPE/i.test(s))throw Error('지원하지 않는 XML 형식입니다.');
      const doc=new DOMParser().parseFromString(s,'application/xml');
      if(doc.querySelector('parsererror'))throw Error('엑셀 시트가 손상되었습니다.');
      return doc;
    }
    const wb=await xml('xl/workbook.xml'), rel=await xml('xl/_rels/workbook.xml.rels');
    const links=new Map(all(rel,'Relationship').filter(r=>r.getAttribute('Type')?.endsWith('/worksheet')&&r.getAttribute('TargetMode')!=='External').map(r=>[r.getAttribute('Id'),r.getAttribute('Target')]));
    const ss=zip.file('xl/sharedStrings.xml')?all(await xml('xl/sharedStrings.xml'),'si').map(strings):[];
    const styles=[];
    if(zip.file('xl/styles.xml')) {
      const style=await xml('xl/styles.xml');
      const custom=new Map(all(style,'numFmt').map(t=>[t.getAttribute('numFmtId'),t.getAttribute('formatCode')]));
      for(const xf of all(style,'cellXfs')[0]?.children||[]) {
        const fmt=custom.get(xf.getAttribute('numFmtId'))||'';
        styles.push(/^0{2,}$/.test(fmt)?fmt.length:0);
      }
    }
    const sheets=[];
    for(const node of all(wb,'sheet')){
      const link=links.get(node.getAttribute('r:id')||node.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id'));
      if(!link)continue;
      const path=link.startsWith('/')?link.slice(1):'xl/'+link.replace(/^\.\//,'');
      const doc=await xml(path),rows=[],merges=[];
      let count=0;
      for(const cell of all(doc,'c')) {
        const ref=cell.getAttribute('r');if(!ref)continue;
        const r=parseInt(ref.match(/\d+/)?.[0],10)-1,c=col(ref);
        if(!Number.isInteger(r)||r<0||c<0||c>16383||r>1048575)continue;
        const type=cell.getAttribute('t');
        let v=text(cell,'v');
        if(type==='inlineStr')v=strings(cell);
        else if(v===''&&cell.getElementsByTagNameNS('*','f').length)v='#수식결과없음';
        else if(v==='')continue;
        else if(type==='s')v=ss[+v]??'';
        else if(!type||type==='n'){
          const pad=styles[+cell.getAttribute('s')];
          if(pad&&/^\d+$/.test(v))v=v.padStart(pad,'0');
          else if(Number.isFinite(+v))v=+v;
        }
        if(!rows[r])rows[r]=[];
        rows[r][c]=v;count++;
      }
      for(const range of all(doc,'mergeCell')){
        const [a,b]=range.getAttribute('ref').split(':');
        if(!b)continue;
        const r=Number(a.replace(/\D/g,''))-1,end=Number(b.replace(/\D/g,''))-1;
        const from=col(a),to=col(b);
        merges.push({r,end,from,to});
      }
      if(count)sheets.push({name:node.getAttribute('name'),rows,merges});
      await new Promise(r=>setTimeout(r,0));
    }
    if(!sheets.length)throw Error('데이터가 있는 시트가 없습니다.');
    return sheets;
  }
  const xmlSafe=v=>String(v??'').replace(/[\x00-\x08\x0B\x0C\x0E-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main', rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  // Build a new, value-only workbook. Never copy macros, formula links or executable cells.
  async function write(sheets) {
    const z=new JSZip();
    const add=(p,v)=>z.file(p,'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+v);
    const relations=v=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+v+'</Relationships>';
    const relationship=(id,type,target)=>'<Relationship Id="rId'+id+'" Type="'+rel+'/'+type+'" Target="'+target+'"/>';
    const o=(s,t)=>'<Override PartName="/xl/'+s+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.'+t+'+xml"/>';
    add('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+o('workbook','sheet.main')+o('styles','styles')+sheets.map((s,i)=>o('worksheets/sheet'+(i+1),'worksheet')).join('')+'</Types>');
    add('_rels/.rels',relations(relationship(1,'officeDocument','xl/workbook.xml')));
    add('xl/_rels/workbook.xml.rels',relations(sheets.map((s,i)=>relationship(i+1,'worksheet','worksheets/sheet'+(i+1)+'.xml')).join('')+relationship(sheets.length+1,'styles','styles.xml')));
    add('xl/workbook.xml','<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets>'+sheets.map((s,i)=>'<sheet name="'+xmlSafe(s.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>');
    add('xl/styles.xml','<styleSheet xmlns="'+ns+'"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.0#####"/></numFmts><fonts count="2"><font><sz val="10"/><name val="맑은 고딕"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="10"/><name val="맑은 고딕"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF193B5F"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" applyFill="1" applyFont="1" xfId="0"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="3" fontId="0" fillId="0" borderId="0" applyNumberFormat="1" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" applyNumberFormat="1" xfId="0"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
    sheets.forEach(({rows,name},i)=>{
      const widths=rows[0].map((h,c)=>Math.min(58,Math.max(14,...rows.slice(0,200).map(r=>String(r[c]??'').replace(/[^\x00-\xff]/g,'xx').length+5))));
      const cols=widths.map((w,j)=>'<col min="'+(j+1)+'" max="'+(j+1)+'" width="'+w+'" customWidth="1"/>').join('');
      const body=rows.map((r,j)=>'<row r="'+(j+1)+'" ht="'+(j?21:28)+'" customHeight="1">'+r.map((v,k)=>{
        const start='<c r="'+letter(k)+(j+1)+'"';
        if(v==null||v==='')return '';
        if(typeof v==='number'&&Number.isFinite(v))return start+' s="'+(Number.isInteger(v)?2:3)+'"><v>'+v+'</v></c>';
        return start+' s="'+(j?0:1)+'" t="inlineStr"><is><t xml:space="preserve">'+xmlSafe(v)+'</t></is></c>';
      }).join('')+'</row>').join('');
      add('xl/worksheets/sheet'+(i+1)+'.xml','<worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+cols+'</cols><sheetData>'+body+'</sheetData><autoFilter ref="A1:'+letter(widths.length-1)+rows.length+'"/></worksheet>');
    });
    return z.generateAsync({type:'blob',compression:'DEFLATE',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  }
  return {read,write,letter,csv};
})();

