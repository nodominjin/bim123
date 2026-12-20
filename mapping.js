'use strict';
const mapTypes={id:'객체 식별값',item:'공종명',code:'내역코드',spec:'규격',unit:'단위',qty:'분개수량',rate:'단가',amount:'금액'};
function configure(input) {
  const sheets=input.sheets;
  const candidates=sheets.map(s=>Ledger.detect(s));
  let sheetNo=input.sheetNo??candidates.reduce((a,x,i)=>x.score>candidates[a].score?i:a,0);
  let sheet=sheets[sheetNo],m;
  const idx=Ledger.makeIndex(model.objects);
  const props=Array.from(idx.keys()).filter(k=>k.startsWith('p:')).sort(sort);
  const modes=[['auto','자동 · 고유값만'],['guid','GlobalId (GUID)'],['tag','객체 코드 (Tag)'],['express','Express ID (#)'],['name','객체명 (Name)'],...props.map(k=>[k,k.slice(2)])];
  const option=(k,v,selected)=>'<option value="'+html(k)+'" '+(String(k)===String(selected)?'selected':'')+'>'+html(v)+'</option>';
  const field=(label,body,double=false)=>'<label class="'+(double?'double':'')+'">'+label+body+'</label>';
  const select=(id,items,value)=>'<select id="'+id+'">'+items.map(([k,v])=>option(k,v,value)).join('')+'</select>';
  const integer=(id,v,max)=>'<input type="number" id="'+id+'" min="1" max="'+max+'" step="1" value="'+v+'">';
  const countCols=()=>sheet.rows.slice(m.header,m.header+100).reduce((max,row)=>Math.max(max,row?.length||0),1);
  function reset(header=candidates[sheetNo].header){
    const row=sheet.rows[header]||[];
    const g=Ledger.guess(row);
    const name=Ledger.key(row[g.id]);
    let mode=/guid|globalid/.test(name)?'guid':/tag/.test(name)?'tag':/express/.test(name)?'express':'auto';
    m={...g,mode,header,wide:g.id<0&&g.qty<0&&g.item>=0,start:header+2,left:Math.max(0,g.unit+1,g.rate+1),right:0,columns:[]};
    const last=countCols()-1;
    if(m.wide){
      const next=sheet.rows[header+1]||[];
      for(let k=m.left;k<=last;k++)if(Ledger.clean(next[k])&&!/^(?:규격|단위|수량|당초수량|변경수량|합계|증감)$/.test(Ledger.key(next[k]))){m.left=k;break;}
    }
    m.right=last;
    if(m.wide){
      const next=sheet.rows[header+1]||[];
      for(let k=m.left;k<=last;k++){
        if(/^(합계|합게|소계|증감|총계)$/.test(Ledger.key(row[k]))){m.right=Math.max(m.left,k-1);break;}
      }
      while(m.right>m.left&&!Ledger.clean(row[m.right])&&!Ledger.clean(next[m.right]))m.right--;
    }
  }
  if(input.map)m=structuredClone(input.map);else reset();
  function matrixColumns(){
    const prior=new Map(m.columns.map(c=>[c.col,c]));
    const list=[];
    for(let col=m.left;col<=m.right;col++){
      if(prior.has(col)){list.push(prior.get(col));continue;}
      const parts=[];
      for(let r=m.header;r<m.start;r++){
        let val=sheet.rows[r]?.[col];
        if(val==null){
          const merge=sheet.merges.find(a=>a.r===r&&a.from<=col&&a.to>=col);
          if(merge)val=sheet.rows[r]?.[merge.from];
        }
        if(Ledger.clean(val))parts.push(Ledger.clean(val));
      }
      const label=parts.join(' · ')||Book.letter(col);
      const candidate=[parts.join(' '),parts.join('-'),parts.join(''),...(parts.length===1?parts:[])].find(v=>Ledger.resolve(idx,v,m.mode).object);
      list.push({col,label,id:candidate||parts.join(' '),skip:parts.length===0||/^(?:합계|소계|계|증감|총계)$/.test(Ledger.key(parts.at(-1)))});
    }
    m.columns=list;
  }
  function show(){
    const n=countCols();
    if(n>1000){dialog('엑셀 열 확인','<p>열이 1,000개를 넘는 시트입니다. 수량분개 영역을 별도 시트로 복사해 등록하세요.</p>');return;}
    const columnOptions=Array.from({length:n},(_,k)=>[k,Book.letter(k)+' · '+(Ledger.clean(sheet.rows[m.header]?.[k]).slice(0,42)||'제목 없음')]);
    const displayed=m.wide?['item','spec','unit','rate','code']:Object.keys(mapTypes);
    let body='<div class="mapGrid">'+field('시트',select('sheetNo',sheets.map((s,i)=>[i,s.name]),sheetNo),true)+field('제목 행',integer('titleRow',m.header+1,sheet.rows.length))+field('내역 형식',select('layout',[['long','세로형 · 한 행씩'],['wide','가로형 · 부재별 열']],m.wide?'wide':'long'))+'</div>';
    body+='<div class="preview"><table><thead><tr><th>행</th>'+columnOptions.map(([i])=>'<th>'+Book.letter(i)+'</th>').join('')+'</tr></thead><tbody>'+Array.from({length:Math.min(sheet.rows.length-m.header,5)},(_,i)=>'<tr><td>'+(m.header+i+1)+'</td>'+columnOptions.map(([j])=>'<td>'+html(sheet.rows[m.header+i]?.[j])+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
    body+='<div class="mapGrid">'+field('IFC 연결 기준',select('modeKey',modes,m.mode),true);
    if(m.wide){
      body+=field('첫 데이터 행',integer('beginRow',m.start+1,sheet.rows.length))+field('부재 시작 열',select('fromCol',columnOptions,m.left))+field('부재 종료 열',select('toCol',columnOptions,m.right));
    }
    for(const k of displayed)body+=field((k==='id'||k==='qty'?'<b>'+mapTypes[k]+' *</b>':mapTypes[k]),select('col_'+k,[[-1,'선택 안 함'],...columnOptions],m[k]));
    body+='</div>';
    if(m.wide){
      matrixColumns();
      body+='<p>각 열의 수량을 연결할 IFC 값으로 수정하세요. 합계 열은 해제하세요. 단가가 없으면 수량만 집계합니다.</p><div class="preview"><table><thead><tr><th>사용</th><th>열</th><th>원본 부재명</th><th>IFC 식별값</th><th>상태</th></tr></thead><tbody>'+
        m.columns.map(({col,label,id,skip},i)=>'<tr><td><input type="checkbox" aria-label="'+Book.letter(col)+'열 사용" data-skip="'+i+'" '+(skip?'':'checked')+'></td><td>'+Book.letter(col)+'</td><td>'+html(label)+'</td><td><input aria-label="'+Book.letter(col)+'열 객체" data-assign="'+i+'" value="'+html(id)+'" list="idOptions"></td><td id="m_'+i+'"></td></tr>').join('')+'</tbody></table></div>';
      body+='<datalist id="idOptions">'+model.objects.slice(0,1500).map(o=>{
        const value=m.mode==='auto'?(o.guid||'#'+o.express):m.mode.startsWith('p:')?o.props[m.mode.slice(2)]:o[m.mode];
        return value?'<option value="'+html(value)+'">'+html(o.name+' '+o.tag)+'</option>':'';
      }).join('')+'</datalist>';
    }
    body+='<div class="note" id="matchInfo"></div><p style="margin:8px 0 0">금액 열을 우선 적용하며 빈칸은 수량 × 단가로 계산합니다. 수식은 저장된 결과를 읽습니다. 등록하면 기존 내역을 교체합니다.</p>';
    dialog('수량분개 내역 연결',body,action('dismissMap','취소')+action('applyMap','등록하기',true),true);
    $('dismissMap').onclick=closeDialog;
    $('sheetNo').onchange=e=>{sheetNo=+e.target.value;sheet=sheets[sheetNo];reset();show();};
    $('titleRow').onchange=e=>{const row=Math.max(0,Math.min(sheet.rows.length-1,Math.floor(+e.target.value||1)-1));reset(row);show();};
    $('layout').onchange=e=>{m.wide=e.target.value==='wide';if(m.wide)m.columns=[];show();};
    for(const k of displayed)$('col_'+k).onchange=e=>{m[k]=+e.target.value;preview();};
    $('modeKey').onchange=e=>{m.mode=e.target.value;if(m.wide)show();else preview();};
    if(m.wide){
      $('beginRow').onchange=e=>{m.start=Math.max(m.header+1,Math.min(m.header+10,sheet.rows.length-1,Math.floor(+e.target.value)-1));m.columns=[];show();};
      $('fromCol').onchange=e=>{m.left=+e.target.value;m.right=Math.max(m.right,m.left);show();};
      $('toCol').onchange=e=>{m.right=+e.target.value;m.left=Math.min(m.right,m.left);show();};
      document.querySelectorAll('[data-assign]').forEach(el=>el.onchange=()=>{m.columns[+el.dataset.assign].id=el.value.trim();preview();});
      document.querySelectorAll('[data-skip]').forEach(el=>el.onchange=()=>{m.columns[+el.dataset.skip].skip=!el.checked;preview();});
    }
    $('applyMap').onclick=()=>{
      const result=preview();if(!result)return;
      try{
        const candidate={name:input.name,sheets,sheetNo,sheet:sheet.name,map:m,mode:m.mode,rows:result.rows};
        Ledger.reconcile(model.objects,result.rows,m.mode);
        book=candidate;
        closeDialog();
        const first=result.first;
        if(first&&!result.bound.has(selected.express))selected=first;
        query='';$('search').value='';filter='all';tab=first?'selected':'issues';folded.delete(selected.group);
        updateBook();notice(fmt(report.hits)+'행 연결 · '+fmt(report.issues)+'행 검토 필요');
      }catch(e){$('matchInfo').textContent=e.message;}
    };
    preview();
  }
  function preview(){
    const target=$('matchInfo');
    const invalid=msg=>{target.textContent=msg;target.className='warning';$('applyMap').disabled=true;return null;};
    if(m.wide)m.columns.forEach((c,i)=>{$('m_'+i).textContent=c.skip?'제외':(Ledger.resolve(idx,c.id,m.mode).error||'연결');});
    if(!m.wide&&(m.id<0||m.qty<0))return invalid('객체 식별값 열과 분개수량 열을 선택하세요.');
    const cols=(m.wide?['rate','unit','code','item','spec']:Object.keys(mapTypes)).map(k=>m[k]).filter(v=>v>=0);
    if(new Set(cols).size!==cols.length)return invalid('서로 다른 항목에 같은 열이 지정됐습니다.');
    if(m.wide&&m.columns.some(c=>!c.skip&&cols.includes(c.col)))return invalid('부재 열과 단가·공종 등 공통 열이 겹칩니다. 부재 범위를 조정하세요.');
    const rows=Ledger.extract(sheet,m);
    if(!rows.length)return invalid('등록할 내역 행이 없습니다. 시트와 제목 행을 확인하세요.');
    let hits=0,first=null;const bound=new Set();
    for(const r of rows){
      const o=Ledger.resolve(idx,r.id,m.mode).object;
      if(o){hits++;bound.add(o.express);first??=o;}
    }
    target.textContent='총 '+fmt(rows.length)+'행 중 '+fmt(hits)+'행 연결 · 객체 '+fmt(bound.size)+'개 · 미연결 '+fmt(rows.length-hits)+'행'+(!hits?'  |  연결 기준과 엑셀 식별값을 확인하세요.':'')+(m.rate<0&&(m.wide||m.amount<0)?'  |  수량만 등록됩니다.':'');
    target.className=hits===rows.length?'note':'warning';
    $('applyMap').disabled=false;
    return {rows,first,bound};
  }
  show();
}
async function processBook(file){
  try{
    if(!file||loading||!model)return;
    busy('엑셀 내역을 읽는 중');
    const sheets=await Book.read(file);
    busy();configure({name:file.name,sheets});
  }catch(e){fail(e);}
}
const headers=['GlobalId','객체명','객체코드','내역코드','공종명','규격','단위','분개수량','단가','금액'];
function sampleFile(){
  saveSheets([{name:'수량분개',rows:[headers,...example.rows.map(r=>[r.id,r.name,r.tag,r.code,r.item,r.spec,r.unit,r.qty,r.rate,r.amount])]}],'한울철교_수량분개.xlsx');
}
function exportData(){
  const rows=[['GlobalId','객체명','객체코드','ExpressID','IFC 유형','연결 내역 수','합산 금액(원)','단위별 수량','상태']];
  for(const a of report.byId.values()){
    const o=a.object;
    rows.push([o.guid,o.name,o.tag,'#'+o.express,o.type,a.rows.length,a.priced?a.total:null,Array.from(a.units,([k,v])=>fmt(v)+' '+k).join(' / '),a.warnings?'검토 필요':a.rows.length?'연결':'미연결']);
  }
  const lines=[['원본 시트','원본 행','원본 부재 열','식별값','GlobalId','객체명','내역코드','공종명','규격','단위','원본 수량','원본 단가','원본 금액','계산 금액','합산 금액','확인 사항']];
  for(const r of report.rows)lines.push([book.sheet||'수량분개',r.line,r.column,r.id,r.object?.guid,r.object?.name,r.code,r.item,r.spec,r.unit,r.raw.qty,r.raw.rate,r.raw.amount,r.calc,r.used?r.amount:null,r.reason.join(', ')||'연결']);
  saveSheets([{name:'객체별 집계',rows},{name:'연결 내역',rows:lines},{name:'검토 필요',rows:[lines[0],...lines.slice(1).filter(r=>r.at(-1)!=='연결')]}],model.name+'_수량분개_검토.xlsx');
}
$('openBook').onclick=()=>$('bookFile').click();
$('openIfc').onclick=()=>$('ifcFile').click();
$('editMap').onclick=()=>book?.sheets?configure(book):$('bookFile').click();
$('template').onclick=()=>{
  const rows=[headers,...model.objects.map(o=>[o.guid,o.name,o.tag,'','','','','','',''])];
  saveSheets([{name:'수량분개',rows},{name:'작성 안내',rows:[['항목','작성 방법'],['객체 식별값','GlobalId 유지. 한 객체에 여러 공종이 있으면 같은 ID로 행 복사'],['수량·단위','각 행에 한 공종의 배분수량과 단위 입력'],['금액','비어 있으면 수량 × 단가를 원 단위로 반올림'],['중복 검토','같은 객체의 완전 중복 내역은 첫 번째 행만 합산'],['수식','수식이 있다면 Excel에서 계산한 후 저장']]}],model.name+'_수량분개_양식.xlsx');
};
$('export').onclick=exportData;
$('bookFile').onchange=e=>{processBook(e.target.files[0]);e.target.value='';};
$('ifcFile').onchange=e=>{if(e.target.files[0])loadModel(e.target.files[0]);e.target.value='';};
$('examples').onclick=()=>{
  dialog('예제 파일','<h3>한울철교 · 복선철도</h3><p>가상의 3경간 철도교와 연습용 단가입니다. 예제 모델을 열고 수량분개 엑셀을 등록해 보세요. S3 방호벽·난간은 미연결 상태를 확인할 수 있게 비워 두었습니다.</p><div class="note">예제 보기를 누르면 현재 모델과 내역이 교체됩니다. 필요하면 결과를 먼저 저장하세요.</div>',action('demoIFC','IFC 받기')+action('demoXLSX','엑셀 받기')+action('restore','예제 보기',true));
  $('demoIFC').onclick=()=>download(new Blob([example.ifc],{type:'application/octet-stream'}),'한울철교.ifc');
  $('demoXLSX').onclick=sampleFile;
  $('restore').onclick=()=>{closeDialog();loadModel();};
};
$('help').onclick=()=>dialog('수량분개 관리 사용법',
 '<h3>1. IFC 열기</h3><p>로컬 .ifc 파일을 선택하면 형상이 있는 객체를 불러옵니다. 다른 모델을 열면 기존 엑셀 연결은 초기화됩니다. 파일 두 개를 함께 끌어 놓아도 됩니다.</p>'+
 '<h3>2. 엑셀 등록</h3><p>엑셀 양식은 현재 모델의 객체 목록을 담습니다. 같은 객체에 여러 공종을 배분할 때는 같은 GlobalId를 반복 입력하세요. 기존 .xlsx, .xlsm, .csv, .tsv 파일도 등록할 수 있습니다.</p>'+
 '<p>세로형은 식별값과 분개수량 열을 지정합니다. 가로형은 제목 행과 첫 데이터 행, 부재 열 범위를 정하고 각 열에 해당하는 객체값을 입력합니다. 소계·합계 열은 제외하세요.</p>'+
 '<p>연결 기준은 GlobalId를 권장합니다. 자동은 GlobalId, Tag, Express ID, 객체명의 대소문자를 구분해 정확히 일치하는 한 객체만 연결합니다. 속성값은 해당 IFC 속성을 직접 선택합니다. 설정은 객체 상세 상단에서 변경할 수 있습니다.</p>'+
 '<h3>3. 모델과 금액 확인</h3><p>드래그로 회전, 마우스 휠로 확대, 오른쪽 드래그로 이동합니다. 객체를 두 번 누르면 확대됩니다. 미연결 객체는 왼쪽에서, 엑셀 오류는 검토 필요 탭에서 찾습니다.</p>'+
 '<p>엑셀 금액을 우선 사용하고 빈칸은 수량 × 단가를 원 단위로 반올림합니다. 단위별 수량은 따로 모읍니다. 객체 미연결, 수량 오류, 두 번째부터의 동일 내역은 합계에서 제외합니다. 동일 내역은 객체·코드·공종·규격·단위·수량·단가·금액이 같은 행입니다. 금액이 없으면 수량만 집계합니다.</p>'+
 '<div class="note">자료는 현재 브라우저 메모리에서 처리합니다. 종료 전에 결과를 저장하세요. 수식은 엑셀의 저장된 결과만 사용합니다. 형상 기준 집계이므로 설계·도급 내역과의 일치 여부는 별도 검토가 필요합니다.</div>'+
 '<details><summary>오픈소스 정보</summary><p>Three.js r160 및 OrbitControls (MIT), JSZip (MIT), That Open Company web-ifc 0.0.82 (MPL 2.0), Manifold (Apache 2.0). 라이선스와 소스 안내는 실행본 및 소스 패키지에 포함됩니다.</p></details>');
let dragDepth=0;
window.addEventListener('dragenter',e=>{if(e.dataTransfer.types.includes('Files')&&!$('dialog').open&&!loading){e.preventDefault();dragDepth++;$('drop').hidden=false;}});
window.addEventListener('dragover',e=>e.preventDefault());
window.addEventListener('dragleave',()=>{if(--dragDepth<=0){dragDepth=0;$('drop').hidden=true;}});
window.addEventListener('drop',async e=>{
  e.preventDefault();$('drop').hidden=true;dragDepth=0;
  if(loading||$('dialog').open)return;
  const files=Array.from(e.dataTransfer.files);
  const ifc=files.filter(f=>/\.ifc$/i.test(f.name)),xls=files.filter(f=>/\.(xlsx|xlsm|csv|tsv|xls)$/i.test(f.name));
  if(ifc.length>1||xls.length>1||(!ifc.length&&!xls.length))return notice('IFC와 엑셀을 각각 한 파일씩 선택하세요.');
  const prev=model;if(ifc.length)await loadModel(ifc[0]);
  if(ifc.length&&model===prev)return;
  if(xls.length)await processBook(xls[0]);
});
loadModel();

