'use strict';
const assert=require('node:assert/strict'),L=require('../ledger.js');
const a={express:5,guid:'AbC',tag:'A-01',name:'기초',props:{'코드.HMBS':'PIER_01'}};
const b={express:6,guid:'ABC',tag:'A-02',name:'기초',props:{}};
const items=[a,b],index=L.makeIndex(items);
assert.equal(L.resolve(index,'  AbC ').object,a);
assert.equal(L.resolve(index,'ABC').object,b);
assert.equal(L.resolve(index,'abc').error,'미연결');
assert.equal(L.resolve(index,'기초').error,'객체값 중복');
assert.equal(L.resolve(index,'#6').object,b);
assert.equal(L.resolve(index,'PIER_01','p:코드.HMBS').object,a);
assert.equal(L.resolve(L.makeIndex([a,{...b,tag:'5'}]),'5').error,'여러 객체 일치');
assert.equal(L.number('1,234.250'),1234.25);
assert.equal(L.number('(1,250)'),-1250);
assert.ok(Number.isNaN(L.number('1,2')));
assert.equal(L.won(1.005,100),101);
assert.equal(L.won(-1.005,100),-101);
const s={rows:[['수량분개 등록 예시'],['객체코드','공 종 명','단위','분개 수량','단가(원)','금액'],
 ['A-01','거푸집','m²',10,50,500],
 [undefined,'철근','t',4,600,2400],
 ['A-01','타설','m³',9,50,440],
 ['A-01','거푸집','m²',10,50,500],
 ['A-02','타설','m³',0,5],
 ['없는 ID','거푸집','m²',7,50],
 ['A-01','거푸집','m²',2],
 ['A-02','굴착','m³','입력 오류',50,300],
 ['','합 계','',100,0,10000],
 ['A-01','','','','','']
],merges:[{r:2,end:3,from:0,to:0}]};
const map=L.detect(s);assert.equal(map.header,1);
const result=L.reconcile(items,L.extract(s,map),'tag');
assert.equal(result.total,3340);
assert.equal(result.bound,2);
assert.equal(result.billed,4);assert.equal(result.issues,5);
assert.equal(result.byId.get(5).units.size,3);
assert.equal(result.byId.get(5).units.get('m²'),12);
assert.equal(result.rows[3].reason[0],'중복 의심');
assert.equal(result.rows[2].reason[0],'계산 차이');
assert.equal(result.rows[4].amount,0);
const wide={rows:[['공종명','단위','단가','교대','','합계'],['','','','A1','A2',''],['거푸집','m²',150,8.25,9.25,17.5],['철근','t',300,0,null,0]]};
const w=L.extract(wide,{header:0,item:0,unit:1,rate:2,wide:true,start:2,columns:[{col:3,id:'A-01'},{col:4,id:'A-02'},{col:5,skip:true}]});
assert.equal(w.length,3);
assert.equal(L.reconcile(items,w).total,2626);
console.log('PASS | Matching, ambiguity, duplicate rows, merged IDs, wide BOQ, rounding and validation.');

