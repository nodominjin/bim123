'use strict';
const $=id=>document.getElementById(id);
const html=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const fmt=(v,digits=6)=>Number.isFinite(v)?v.toLocaleString('ko-KR',{maximumFractionDigits:digits}):'—';
const amount=(v,n)=>n?fmt(v)+'원':'미산정';
const badge=(txt,kind='ok')=>'<span class="tag '+kind+'">'+html(txt)+'</span>';
const empty=s=>'<div class="blank">'+s+'</div>';
const typeNames={IFCCOLUMN:'기둥',IFCFOOTING:'기초',IFCBEAM:'보·거더',IFCMEMBER:'선형 부재',IFCSLAB:'슬래브',IFCWALL:'벽체',IFCWALLSTANDARDCASE:'표준 벽체',IFCPLATE:'강판',IFCPILE:'말뚝',IFCREINFORCINGBAR:'철근',IFCBUILDINGELEMENTPROXY:'기타 부재',IFCRAILING:'난간',IFCWINDOW:'창호',IFCDOOR:'문',IFCROOF:'지붕',IFCSTAIR:'계단',IFCBEARING:'받침',IFCRAIL:'레일',IFCPIPESEGMENT:'배관',IFCROAD:'도로',IFCPAVEMENT:'포장'};
const sort=(a,b)=>a.localeCompare(b,'ko',{numeric:true});
const example=makeSample();
let model=null,selected=null,book=null,report,stage;
let query='',filter='all',tab='selected',page=0,groups=[],folded=new Set(),expanded=new Map();
let activeWorker=null,loading=false,noticeTimer;
function notice(message,delay=3800){
  clearTimeout(noticeTimer);$('toast').textContent=message;$('toast').hidden=false;
  noticeTimer=setTimeout(()=>$('toast').hidden=true,delay);
}
function busy(s){loading=!!s;$('loading').hidden=!s;$('loadingText').textContent=s||'';$('cancel').hidden=!activeWorker;}
function action(id,label,primary=false){return '<button id="'+id+'"'+(primary?' class="primary"':'')+'>'+label+'</button>';}
function dialog(title,body,foot='',wide=false){
  $('dialogTitle').textContent=title;$('dialogBody').innerHTML=body;
  $('dialogFoot').innerHTML=foot||action('done','확인',true);
  $('dialog').classList.toggle('wide',wide);
  if(!$('dialog').open)$('dialog').showModal();
  $('dialogBody').scrollTop=0;
  if($('done'))$('done').onclick=closeDialog;
}
function closeDialog(){$('dialog').close();}
$('close').onclick=closeDialog;
function fail(e){busy();dialog('파일 처리 안내','<p>'+html(e?.message||e)+'</p>');}
function download(file,name) {
  const url=URL.createObjectURL(file),a=document.createElement('a');
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
async function saveSheets(sheets,name){
  try{busy('엑셀 파일 작성 중');download(await Book.write(sheets),name);busy();}
  catch(e){fail(e);}
}
async function assets(){
  const compressed=$('engine');
  if(!compressed&&location.protocol==='file:')throw Error('소스 폴더의 index.html은 웹 서버에서 실행하세요. 직접 열 때는 Hanul_BIM_Viewer.html을 사용하세요.');
  const get=async p=>{const r=await fetch(p);if(!r.ok)throw Error('IFC 엔진을 불러올 수 없습니다.');return r.arrayBuffer();};
  const zip=compressed?await JSZip.loadAsync(compressed.textContent.trim(),{base64:true}):await JSZip.loadAsync(await get('vendor/ifc-runtime.zip'));
  const worker=compressed?Uint8Array.from(atob($('workerCode').textContent.trim()),c=>c.charCodeAt(0)):get('geometry.js');
  return Promise.all([zip.file('web-ifc-api-iife.js').async('arraybuffer'),worker,zip.file('web-ifc.wasm').async('arraybuffer')]);
}
let engineCache=null;
async function parseModel(bytes){
  const [lib,logic,wasm]=engineCache??=await assets();
  const src=URL.createObjectURL(new Blob([lib,'\n',logic],{type:'text/javascript'}));
  try {
    return await new Promise((resolve,reject)=>{
      const worker=activeWorker=new Worker(src);
      $('cancel').hidden=false;
      $('cancel').onclick=()=>reject(Error('모델 불러오기를 취소했습니다.'));
      worker.onerror=e=>{e.preventDefault();reject(Error('IFC 엔진 시작 오류 · '+(e.message||'최신 Chrome 또는 Edge에서 다운로드한 실행본을 열어 주세요.')));};
      worker.onmessage=({data})=>{
        if(data.progress)busy('3D 형상 읽는 중 · '+fmt(data.progress)+'개');
        else if(data.error)reject(Error(data.error));
        else resolve(data);
      };
      worker.postMessage({bytes,wasm},[bytes]);
    });
  }finally{activeWorker?.terminate();activeWorker=null;URL.revokeObjectURL(src);$('cancel').hidden=true;}
}
async function loadModel(file){
  const demo=!file;
  if(loading)return;
  busy('IFC 모델 읽는 중');
  try{
    if(file&&!/\.ifc$/i.test(file.name))throw Error('STEP 형식의 .ifc 모델을 선택해 주세요.');
    const data=await parseModel(file?await file.arrayBuffer():new TextEncoder().encode(example.ifc).buffer);
    busy('3D 화면 구성 중');
    await new Promise(r=>setTimeout(r,10));
    if(!stage)stage=new ModelView($('stage'),o=>selectObject(o));
    stage.load(data,demo);
    model={objects:data.objects,demo,name:demo?'한울철교 · 복선철도':file.name.replace(/\.ifc$/i,''),schema:data.schema,omitted:data.omitted};
    model.lookup=new Map(model.objects.map(o=>[o.express,o]));
    model.objects.sort((a,b)=>sort(a.name,b.name));
    const byType=new Map();
    for(const o of model.objects) {
      let group=typeNames[o.type]||o.type;
      if(demo)group=({'IFCCOLUMN':'교각 기둥','IFCBUILDINGELEMENTPROXY':'교량받침','IFCWALL':'교대','IFCBEAM':o.tag.endsWith('-H')?'코핑':'PSC 거더','IFCSLAB':o.tag.endsWith('-S')?'바닥판':'궤도 슬래브','IFCMEMBER':o.tag.endsWith('-D')?'침목':'레일'})[o.type]||group;
      o.group=group;o.search=[o.name,o.tag,o.guid,o.type,group,'#'+o.express].join(' ').toLowerCase();
      if(!byType.has(group))byType.set(group,[]);
      byType.get(group).push(o);
    }
    const order=['기초','교대','교각 기둥','코핑','교량받침','PSC 거더','바닥판','궤도 슬래브','침목','레일','난간'];
    groups=Array.from(byType,([label,items])=>({label,items}));
    groups.sort((a,b)=>demo?order.indexOf(a.label)-order.indexOf(b.label):sort(a.label,b.label));
    selected=demo?model.objects.find(o=>o.tag==='P1-C')||model.objects[0]:model.objects[0];
    folded=new Set(groups.filter((g,i)=>g.label!==selected.group&&(demo?!['기초','코핑'].includes(g.label):i>1)).map(g=>g.label));
    expanded.clear();$('mode').value='model';$('legend').hidden=true;
    query='';$('search').value='';filter='all';tab='selected';page=0;
    $('projectName').textContent=model.name;$('projectName').title=model.name;
    $('demoFlag').hidden=!demo;
    book=demo?{name:'한울철교_수량분개.xlsx',rows:example.rows,mode:'guid',demo:true}:null;
    updateBook();
    busy();
    if(!demo)notice(fmt(model.objects.length)+'개 객체를 읽었습니다. 엑셀 내역을 등록하세요.'+(model.omitted?' 일부 형상 '+model.omitted+'개 제외':''));
  }catch(e){fail(e);}
}
function updateBook(){
  report=Ledger.reconcile(model.objects,book?.rows||[],book?.mode);
  const count=model.objects.length,ratio=100*report.bound/count;
  $('countObj').innerHTML=fmt(count)+'<small>개</small>';
  $('countMatch').innerHTML=fmt(report.bound)+'<small>개</small><em>'+fmt(ratio,1)+'%</em>';
  $('meterBar').style.width=ratio+'%';
  $('totalMoney').innerHTML=(report.billed?fmt(report.total):'—')+'<small>원</small>';
  $('issues').innerHTML=fmt(report.issues)+'<small>건</small>';
  $('bookName').innerHTML=book?icon('sheet')+html(book.name)+(book.sheet?' · '+html(book.sheet):''):'엑셀 미등록';
  $('bookName').title=$('bookName').textContent;
  $('editMap').title=book?.sheets?'엑셀 연결 설정':'수량분개 엑셀 등록';
  page=0;renderTree();renderDetail();renderLines();paint();
}
function paint(){
  stage.paint(selected,report,stage.isolated,$('mode').value==='status');
  document.querySelector('[data-tool="isolate"]').classList.toggle('active',stage.isolated);
}
function selectObject(o,from='model'){
  if(!o)return;
  selected=o;page=0;
  if(from!=='table')tab='selected';
  if(from!=='tree'){
    query='';$('search').value='';filter='all';
    folded.delete(o.group);
    const at=groups.find(g=>g.label===o.group)?.items.indexOf(o);
    if(at>=100)expanded.set(o.group,at+30);
  }
  renderTree();renderDetail();renderLines();paint();
  if(from!=='tree'){
    const el=$('tree').querySelector('.entry.active');
    if(el){const r=el.getBoundingClientRect(),host=$('tree').getBoundingClientRect();if(r.top<host.top||r.bottom>host.bottom)$('tree').scrollTop+=r.top-host.top-80;}
  }
}
function renderTree(){
  const out=[];let total=0;
  for(const btn of $('filters').children)btn.classList.toggle('active',btn.dataset.filter===filter);
  groups.forEach(({label,items},i)=>{
    const relevant=items.filter(o=>(!query||o.search.includes(query))&&(filter==='all'||(filter==='bound')===!!report.byId.get(o.express).rows.length));
    if(!relevant.length)return;
    total+=relevant.length;
    const open=!folded.has(label);
    out.push('<button class="category" data-group="'+i+'" aria-expanded="'+open+'">'+icon(open?'down':'right')+icon('folder')+'<span>'+html(label)+'</span><small>'+fmt(relevant.length)+'</small></button>');
    if(!open)return;
    const limit=expanded.get(label)||100;
    for(const o of relevant.slice(0,limit)){
      const a=report.byId.get(o.express);
      out.push('<button data-ref="'+o.express+'" class="entry '+(o===selected?'active':'')+'" title="'+html(o.name+' · '+(o.tag||o.guid||'#'+o.express))+'">'+icon('cube')+'<span>'+html(o.name)+'</span><b class="dot '+(a.warnings?'warn':a.rows.length?'':'empty')+'"></b></button>');
    }
    if(relevant.length>limit)out.push('<button data-more="'+i+'" class="textbtn">'+fmt(relevant.length-limit)+'개 중 더 보기</button>');
  });
  $('tree').innerHTML=out.join('')||empty('조건에 맞는 객체가 없습니다.');
  $('treeFoot').innerHTML=fmt(total)+'개<span class="spacer"></span><i class="dot"></i>연결<i class="dot empty"></i>미연결';
  const all=folded.size>0;$('collapse').title=all?'모두 펼치기':'모두 접기';$('collapse').setAttribute('aria-label',$('collapse').title);
}
function renderDetail(){
  const o=selected,a=report.byId.get(o.express);
  const state=a.warnings?badge('검토 '+a.warnings,'warn'):a.rows.length?badge('연결됨'):badge('미연결','gray');
  let units=Array.from(a.units,([unit,q])=>'<div class="pair"><span>'+html(unit)+'</span><strong>'+fmt(q)+'</strong></div>').join('');
  const meta=(k,v)=>'<div class="meta"><span>'+html(k)+'</span><b>'+html(v||'—')+'</b></div>';
  $('details').innerHTML='<div><div class="row"><h3>'+html(o.name)+'</h3>'+state+'</div><div class="sub">'+html(o.type)+' &nbsp; · &nbsp; #'+o.express+'</div></div>'+
    meta('객체 코드',o.tag)+'<div class="amountBox">'+icon('won')+'연결 금액<strong>'+(a.priced?fmt(a.total)+'<small>원</small>':'미산정')+'</strong></div>'+
    '<div class="row"><h3>단위별 수량</h3><span class="sub">내역 '+fmt(a.rows.length)+'건</span></div><div class="qtyList">'+(units||'<p class="sub">집계할 수량이 없습니다.</p>')+'</div>'+
    '<div class="miniactions"><button id="only">'+icon('isolate')+(stage.isolated?'전체 보기':'단독 보기')+'</button><button id="focusObj">'+icon('focus')+'객체 확대</button></div>'+
    '<details class="props"><summary>IFC 속성 · '+html(model.schema)+'</summary><div class="meta"><span>GlobalId</span><button title="복사" id="copyId">'+html(o.guid||'—')+icon('copy')+'</button></div>'+Object.entries(o.props).map(([k,v])=>meta(k,v)).join('')+'</details>';
  $('details').scrollTop=0;
  $('only').onclick=toggleOnly;
  $('focusObj').onclick=()=>stage.focus(selected);
  $('copyId').onclick=async()=>{try{await navigator.clipboard.writeText(o.guid);notice('GlobalId를 복사했습니다.');}catch{dialog('GlobalId','<input style="width:100%" readonly value="'+html(o.guid)+'">');}};
}
function renderLines(){
  const selectedRows=report.byId.get(selected.express).rows;
  const labels={all:'전체',selected:'선택 객체',issues:'검토 필요'};
  for(const b of $('tabs').children){
    const t=b.dataset.tab;b.classList.toggle('active',t===tab);
    b.innerHTML=labels[t]+'<span>'+fmt(t==='all'?report.rows.length:t==='issues'?report.issues:selectedRows.length)+'</span>';
  }
  const rows=tab==='selected'?selectedRows:tab==='issues'?report.rows.filter(r=>r.reason.length):report.rows;
  const pages=Math.ceil(rows.length/100);
  page=Math.max(0,Math.min(page,pages-1));
  const field=(v,k='')=>'<td class="'+k+'" title="'+html(v)+'">'+html(v||'—')+'</td>';
  $('lines').innerHTML=rows.slice(page*100,page*100+100).map(r=>{
    const label=r.object?.name||r.id||'객체값 없음';
    const warning=r.reason.join(' · ');
    return '<tr tabindex="0" data-line="'+r.i+'" class="pickable '+(r.object===selected&&tab!=='selected'?'chosen':'')+'">'+
      field(label)+field(r.item||r.code)+field(r.spec)+field(r.unit)+field(fmt(r.qty),'num')+field(fmt(r.rate),'num')+
      '<td class="num"><strong>'+fmt(r.amount)+'</strong></td><td title="'+html(warning||'엑셀 '+r.line+'행')+'">'+(warning?badge(warning,'warn'):badge('연결'))+'</td></tr>';
  }).join('')||'<tr><td colspan="8" class="blank">'+(!book?'수량분개 엑셀을 등록해 주세요.':tab==='issues'?'검토가 필요한 행이 없습니다.':'이 객체에 연결된 내역이 없습니다.')+'</td></tr>';
  $('lines').parentElement.parentElement.scrollTop=0;
  let total=0,n=0;
  for(const r of rows)if(r.used&&r.amount!=null){total+=r.amount;n++;}
  const nav=pages>1?'<button id="prev" class="icon" aria-label="이전 목록" '+(!page?'disabled':'')+'>'+icon('left')+'</button>'+(page+1)+' / '+pages+'<button class="icon" id="next" aria-label="다음 목록" '+(page+1===pages?'disabled':'')+'>'+icon('right')+'</button>':'';
  $('summary').innerHTML='<span>내역 '+fmt(rows.length)+'건</span>'+nav+'<span class="spacer"></span><span>합산 '+fmt(n)+'건</span><b>'+amount(total,n)+'</b>';
  if($('prev')){$('prev').onclick=()=>{page--;renderLines();};$('next').onclick=()=>{page++;renderLines();};}
}
function toggleOnly(){
  stage.isolated=!stage.isolated;
  paint();if(!stage.isolated)stage.home();renderDetail();
}
function openRow(e){
  const tr=e.target.closest('[data-line]');if(!tr)return;
  const r=report.rows[+tr.dataset.line];
  if(r.object)selectObject(r.object,'table');
  if(r.reason.length||!r.object){
    dialog('원본 내역 확인','<h3>'+html(r.item||r.code||'내역')+' · 엑셀 '+r.line+'행</h3><div class="warning">'+html(r.reason.join(' · '))+'</div>'+
    '<p>객체값 &nbsp; '+html(r.id||'입력되지 않음')+'<br>분개수량 &nbsp; '+html(r.raw.qty??'—')+' '+html(r.unit)+'<br>단가 &nbsp; '+html(r.raw.rate??'—')+'<br>입력 금액 &nbsp; '+html(r.raw.amount??'—')+'<br>수량 × 단가 &nbsp; '+fmt(r.calc)+'원</p><p>'+(r.used&&r.amount!==null?'연결 금액에 '+fmt(r.amount)+'원을 반영했습니다.':'연결 금액에서 제외했습니다.')+' 원본을 수정한 경우 다시 등록하세요.</p>',(book?.sheets?action('remap','연결 설정'):'')+action('done','확인',true));
    if($('remap'))$('remap').onclick=()=>configure(book);
  }
}
$('tree').onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.ref)selectObject(model.lookup.get(+b.dataset.ref),'tree');
  if(b.dataset.group){
    const label=groups[+b.dataset.group].label;folded.has(label)?folded.delete(label):folded.add(label);renderTree();
  }
  if(b.dataset.more){const label=groups[+b.dataset.more].label;expanded.set(label,(expanded.get(label)||100)+150);renderTree();}
};
$('collapse').onclick=()=>{folded=new Set(folded.size?[]:groups.map(g=>g.label));renderTree();};
$('search').oninput=e=>{query=e.target.value.toLowerCase().trim();folded.clear();renderTree();};
$('filters').onclick=e=>{const b=e.target.closest('[data-filter]');if(b){filter=b.dataset.filter;folded.clear();renderTree();}};
$('tabs').onclick=e=>{const b=e.target.closest('[data-tab]');if(b){tab=b.dataset.tab;page=0;renderLines();}};
$('checkBtn').onclick=()=>{tab='issues';page=0;renderLines();$('lines').closest('.ledger').scrollIntoView({block:'nearest'});};
$('lines').onclick=openRow;
$('lines').onkeydown=e=>{if(e.key==='Enter')openRow(e);};
$('mode').onchange=()=>{$('legend').hidden=$('mode').value!=='status';paint();};
$('toolbox').onclick=e=>{
  const t=e.target.closest('button')?.dataset.tool;if(!t)return;
  if(t==='isolate')toggleOnly();
  else if(t==='focus')stage.focus(selected);
  else if(t==='minus'||t==='plus')stage.zoom(t==='plus'?1.3:1/1.3);
  else{if(t==='home'&&stage.isolated)toggleOnly();stage.home(t);}
};
$('full').onclick=()=>{
  const big=$('viewport').classList.toggle('big');
  $('full').innerHTML=icon(big?'close':'expand');$('full').title=big?'기본 크기':'모델 크게 보기';
  $('full').setAttribute('aria-label',$('full').title);
  setTimeout(()=>stage?.home(),50);
};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('dialog').open&&$('viewport').classList.contains('big'))$('full').click();});

