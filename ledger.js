/* All totals are recalculated from the imported detail rows. No network or storage. */
(function (root) {
  'use strict';
  const clean = v => String(v ?? '').trim().normalize('NFC');
  const key = v => clean(v).toLowerCase().replace(/[\s._()（）/·\-:]/g,'');
  function number(v) {
    if (v == null || clean(v) === '') return null;
    if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
    let s = clean(v).replace(/^[₩￦]\s*|\s*원$/g,'').replace(/^\((.+)\)$/,'-$1');
    if (!/^[+-]?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s)) return NaN;
    const x = Number(s.replaceAll(',',''));
    return Number.isFinite(x) ? x : NaN;
  }
  const aliases = {
    id:['GlobalId','IfcGuid','GUID','IFCGlobalID','BIM GUID','객체GUID','IFC ID','객체ID','객체코드','부재코드','객체번호','객체키','객체식별자','모델코드','ElementId','ExpressID','Tag','ID','객체명','부재명','객체','ObjectID'],
    item:['품명','공종명','공종','세부공종','공사명','내역명','세부내역','명칭','품목','내역','산출항목','항목','item','description','work item'],
    code:['내역코드','공종코드','단가코드','복합단가코드','code','공사코드','BOQ코드'],
    spec:['규격','규격명','사양','spec','specification'],
    unit:['단위','unit','uom'],
    qty:['분개수량','수량분개','배분수량','객체수량','수량','물량','산출수량','설계수량','도급수량','수량합계','qty','quantity'],
    rate:['단가','복합단가','도급단가','설계단가','단가원','합계단가','계단가','unitprice','rate','price'],
    amount:['분개금액','배분금액','금액','합계금액','금액원','도급금액','공사비','객체금액','설계금액','totalcost','금액합계','amount','totalprice','cost']
  };
  function guess(row) {
    const norm = Array.from(row,key);
    const out={};
    for (const [k,arr] of Object.entries(aliases)) {
      out[k]=-1;
      for(const a of arr) {
        const at=norm.indexOf(key(a));
        if(at>=0){out[k]=at;break;}
      }
    }
    return out;
  }
  function detect(sheet) {
    let best = {header:0,score:-1};
    sheet.rows.slice(0,60).forEach((row,i)=>{
      const m=guess(row), score=Object.values(m).filter(c=>c>=0).length + 3*(m.id>=0) + 2*(m.qty>=0);
      if (score>best.score) best={header:i,score,...m};
    });
    return best;
  }
  const indexKeys=['guid','tag','express','name'];
  function makeIndex(objects) {
    const index = new Map();
    function insert(k,v,o) {
      v=clean(v); if (!v) return;
      if(!index.has(k)) index.set(k,new Map());
      const map=index.get(k);
      if(!map.has(v)) map.set(v,o);
      else if(map.get(v)!==o) map.set(v,null);
    }
    for(const o of objects) {
      for (const k of indexKeys) insert(k,o[k],o);
      for(const [k,v] of Object.entries(o.props||{})) insert('p:'+k,v,o);
    }
    return index;
  }
  function resolve(index,raw,mode='auto') {
    const id=clean(raw);
    if(!id) return {error:'객체값 없음'};
    const fields=mode==='auto'?indexKeys:[mode], hits=new Set();
    for(const k of fields) {
      const value=k==='express'? id.replace(/^#/,''):id;
      const result=index.get(k)?.get(value);
      if(result===null) return {error:'객체값 중복'};
      if(result) hits.add(result);
    }
    if(!hits.size) return {error:'미연결'};
    if(hits.size>1) return {error:'여러 객체 일치'};
    return {object:hits.values().next().value};
  }
  function extract(sheet,map) {
    const result=[];
    const h=map.header, wide=map.wide, rows=sheet.rows;
    // A merged ID or description can cover multiple lines. A merged amount
    // belongs to the top cell only, otherwise totals would be multiplied.
    const continued=new Map();
    const carry=new Set([map.id,map.item,map.code,map.spec,map.unit,map.rate]);
    for(const {r,end,from,to} of (sheet.merges||[])){
      if(from!==to||!carry.has(from)||r<=h||end-r>100000)continue;
      for(let i=r+1;i<=end;i++)if(rows[i])continued.set(i+':'+from,rows[r]?.[from]);
    }
    const first=wide?map.start:h+1;
    for(let i=first;i<rows.length;i++){
      const row=rows[i]; if(!row?.length)continue;
      const val=k=>map[k]>=0?(row[map[k]]??continued.get(i+':'+map[k])):undefined;
      const common={line:i+1,item:clean(val('item')),code:clean(val('code')),spec:clean(val('spec')),unit:clean(val('unit')),rate:val('rate')};
      if (/^(?:합계|소계|총계|총합계|계)$/.test(key(common.item)))continue;
      if(wide) {
        for(const c of map.columns) {
          if(!clean(row[c.col]) || c.skip) continue;
          result.push({...common,id:c.id,qty:row[c.col],column:c.label});
        }
      }else{
        if (![val('qty'),val('amount'),val('rate')].some(x=>clean(x)))continue;
        if(/^(?:합계|소계|총계|총합계|계)$/.test(key(val('id'))))continue;
        result.push({...common,id:clean(val('id')),qty:val('qty'),amount:val('amount')});
      }
    }
    return result;
  }
  // Round per line in won. Use the decimal string representation to avoid binary half-rounding errors.
  function won(...values) {
    let scale=0, product=1n;
    for(const n of values) {
      const [str,e]=String(n).toLowerCase().split('e');
      scale+=(str.split('.')[1]?.length||0)-Number(e||0);
      product*=BigInt(str.replace('.',''));
    }
    const sign=product<0n?-1n:1n;
    const d=10n**BigInt(Math.abs(scale));
    const result=scale>0?sign*((sign*product+d/2n)/d):product*d;
    return Number(result);
  }
  function reconcile(objects,raw,mode='auto') {
    const index=makeIndex(objects), seen=new Set();
    const byId=new Map(objects.map(o=>[o.express,{object:o,rows:[],units:new Map(),total:0,priced:0,warnings:0}]));
    let total=0, hits=0, issues=0, billed=0;
    const rows=raw.map((r,i)=>{
      const {object,error}=resolve(index,r.id,mode);
      const reason=[];
      if(error)reason.push(error);
      const qty=number(r.qty),rate=number(r.rate),input=number(r.amount);
      const good=Number.isFinite;
      if(!good(qty))reason.push(qty===null?'수량 없음':'수량 오류');
      if(!r.unit)reason.push('단위 없음');
      if(rate!==null&&!good(rate))reason.push('단가 오류');
      const calc=good(rate)&&good(qty)?won(qty,rate):null;
      let amount=input===null?calc:good(input)?won(input):null;
      if(input!==null&&!good(input))reason.push('금액 오류');
      else if(amount===null)reason.push('금액 미산정');
      else if(calc!==null&&amount!==calc)reason.push('계산 차이');
      if(amount!==null&&!Number.isSafeInteger(amount)){amount=null;reason.push('금액 범위 초과');}
      const signature=JSON.stringify([object?.express??r.id,r.code,r.item,r.spec,r.unit,qty,rate,amount]);
      const duplicate=seen.has(signature);
      seen.add(signature);
      if(duplicate)reason.push('중복 의심');
      const row={...r,i,qty,rate,amount,calc,raw:r,object,reason,duplicate,used:!!object&&!duplicate&&good(qty)};
      if(reason.length)issues++;
      if(object){
        hits++;
        const a=byId.get(object.express); a.rows.push(row);
        if(reason.length)a.warnings++;
        if(row.used) {
          const unit=r.unit||'단위 미지정';
          a.units.set(unit,(a.units.get(unit)||0)+qty);
          if(amount!==null) {
            a.total+=amount; total+=amount; a.priced++; billed++;
            if(!Number.isSafeInteger(total)||!Number.isSafeInteger(a.total)) throw Error('합산 금액이 정밀 연산 범위를 넘습니다. 내역을 나눠 주세요.');
          }
        }
      }
      return row;
    });
    const bound=Array.from(byId.values()).filter(a=>a.rows.length).length;
    return {rows,byId,total,hits,issues,bound,billed};
  }
  const mod={clean,key,guess,detect,number,won,makeIndex,resolve,extract,reconcile};
  if(typeof module==='object') module.exports=mod;
  else root.Ledger=mod;
})(globalThis);

