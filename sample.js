/* Synthetic, deterministic IFC4 railway viaduct and corresponding line items.
   Coordinates below are in metres, in the IFC frame (Z up). */
(function(root){
'use strict';
function bridge() {
  let n=0, serial=0;
  const statements=[],products=[],ids=[],rows=[],groups={};
  const put=s=>{statements.push('#'+(++n)+'='+s+';');return '#'+n;};
  const guid=()=> '2HnBimDemo9KxZ3jN'+String(++serial).padStart(5,'0');
  const word=s=>"'"+String(s).replace(/'/g,"''").replace(/[^\x20-\x7e]+/g,t=>'\\X2\\'+Array.from(t,c=>c.charCodeAt(0).toString(16).padStart(4,'0')).join('').toUpperCase()+'\\X0\\')+"'";
  const fmt=x=>Number(x.toFixed(5)).toString()+(Number.isInteger(+x.toFixed(5))?'.':'');
  const point=(...a)=>put('IFCCARTESIANPOINT(('+a.map(fmt).join(',')+'))');
  const z=put('IFCDIRECTION((0.,0.,1.))'),x=put('IFCDIRECTION((1.,0.,0.))'),y=put('IFCDIRECTION((0.,1.,0.))');
  const place=(a,b,c,axis=z,ref=x)=>put('IFCAXIS2PLACEMENT3D('+point(a,b,c)+','+axis+','+ref+')');
  const identity=place(0,0,0);
  const base=put('IFCLOCALPLACEMENT($,'+identity+')');
  const ctx=put("IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,"+identity+",$)");
  const units=put('IFCUNITASSIGNMENT(('+put('IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)')+','+put('IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)')+','+put('IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)')+'))');
  const project=put('IFCPROJECT('+word(guid())+',$,'+word('한울철교 예제')+',$,$,$,$,('+ctx+'),'+units+')');
  const site=put('IFCSITE('+word(guid())+",$,'Demo',$,$,"+base+',$,$,.ELEMENT.,$,$,$,$,$)');
  put('IFCRELAGGREGATES('+word(guid())+',$,$,$,'+project+',('+site+'))');
  const rgb={pier:[.70,.75,.80],girder:[.36,.49,.64],slab:[.81,.85,.89],seat:[.22,.32,.44],rail:[.21,.28,.36],bed:[.50,.56,.62],edge:[.91,.94,.96],base:[.57,.64,.71]};
  const material={};
  for(const [k,c] of Object.entries(rgb)){
    const color=put('IFCCOLOURRGB($, '+c.map(fmt).join(',')+')');
    const shade=put('IFCSURFACESTYLESHADING('+color+',0.)');
    material[k]=put("IFCSURFACESTYLE('"+k+"',.BOTH.,("+shade+'))');
  }
  const profiles=new Map();
  function profile(w,d) {
    const key=w+','+d;
    if(!profiles.has(key))profiles.set(key,put('IFCRECTANGLEPROFILEDEF(.AREA.,$,$,'+fmt(w)+','+fmt(d)+')'));
    return profiles.get(key);
  }
  function prism(pos,p,h) {return put('IFCEXTRUDEDAREASOLID('+p+','+pos+','+z+','+fmt(h)+')');}
  function box(a,b,c,w,d,h) {return prism(place(a,b,c),profile(w,d),h);}
  function along(a,b,c,L,verts){
    const pts=verts.map(t=>point(...t));pts.push(pts[0]);
    const p=put('IFCARBITRARYCLOSEDPROFILEDEF(.AREA.,$,'+put('IFCPOLYLINE(('+pts.join()+'))')+')');
    return prism(place(a,b,c,x,y),p,L);
  }
  function entity(type,tag,name,color,solids,items) {
    const id=guid();
    for(const solid of solids)put('IFCSTYLEDITEM('+solid+',('+material[color]+'),$)');
    const rep=put("IFCSHAPEREPRESENTATION("+ctx+",'Body','SweptSolid',("+solids.join()+'))');
    const shape=put('IFCPRODUCTDEFINITIONSHAPE($,$,('+rep+'))');
    const product=put(type+'('+word(id)+',$,'+word(name)+',$,$,'+base+','+shape+','+word(tag)+',.NOTDEFINED.)');
    products.push(product);ids.push({id,tag,name,express:+product.slice(1)});
    for(const [code,item,spec,unit,qty,rate] of items)rows.push({line:rows.length+2,id,tag,name,code,item,spec,unit,qty,rate,amount:Math.round(qty*rate)});
    groups[tag]=id;
  }
  const concrete=(q,a,b)=>[['C-101','콘크리트 타설','30-27-150','m³',q,126500],['R-201','철근 가공·조립','SD400','t',a,1260000],['F-101','거푸집 설치','유로폼','m²',b,53200]];
  const spans=[-33,-11,11,33];
  for(const [i,pos] of spans.entries()) {
    const tag=['A1','P1','P2','A2'][i],pier=i===1||i===2;
    entity('IFCFOOTING',tag+'-F',tag+' 기초','base',[box(pos,0,0,5.7,9.6,1.1),box(pos,0,1.1,5.2,9.1,.33)],concrete(75.76,8.17,56.3));
    if(pier) {
      const shaft=[box(pos,0,1.43,2.45,4.3,6.15)];
      for(const j of [-1,1]){
        const round=put('IFCCIRCLEPROFILEDEF(.AREA.,$,$,1.225)');
        shaft.push(prism(place(pos,j*2.15,1.43),round,6.15));
      }
      entity('IFCCOLUMN',tag+'-C',tag+' 교각 기둥','pier',shaft,concrete(i===1?93.8:93.7,i===1?12.48:12.33,100.2));
      entity('IFCBEAM',tag+'-H',tag+' 코핑','pier',[along(pos-1.74,0,7.58,3.48,[[-3.2,0],[3.2,0],[5.9,1],[5.9,1.85],[-5.9,1.85],[-5.9,1]])],concrete(66.57,9.67,81.3));
    }else{
      const side=i===0?-1:1;
      const ab=[box(pos,0,1.43,2.8,11.8,8),box(pos+side*1.12,0,9.43,.55,11.8,2.7)];
      for(const j of [-1,1]) ab.push(box(pos+side*2.55,j*5.65,1.43,2.3,.5,10.7));
      entity('IFCWALL',tag+'-W',tag+' 교대 벽체','pier',ab,concrete(306.5,24.6,223));
    }
    const pads=[];
    for(const j of [-4.4,-2.2,0,2.2,4.4]) for(const k of (pier?[-.65,.65]:[i===0?.65:-.65]))pads.push(box(pos+k,j,9.43,.9,1.1,.34));
    entity('IFCBUILDINGELEMENTPROXY',tag+'-B',tag+' 교량받침','seat',pads,[['B-401','탄성받침 설치','2,000 kN','개',pads.length,1870000]]);
  }
  for(let i=0;i<3;i++){
    const L=21.86,pos=spans[i]+11, tag='S'+(i+1);
    const girder=[];
    for(const j of [-4.4,-2.2,0,2.2,4.4]){
      girder.push(along(pos-10.85,j,9.77,21.7,[[-.53,0],[.53,0],[.53,.24],[.16,.47],[.16,1.58],[.85,1.83],[.85,2.02],[-.85,2.02],[-.85,1.83],[-.16,1.58],[-.16,.47],[-.53,.24]]));
    }
    for(const off of [-9.63,0,9.63])girder.push(box(pos+off,0,10.14,.38,8.9,1.55));
    entity('IFCBEAM',tag+'-G',tag+' PSC 거더','girder',girder,[['G-201','거더 제작 및 거치','L=21.7 m','본',5,31800000]]);
    entity('IFCSLAB',tag+'-S',tag+' 바닥판','slab',[box(pos,0,11.79,L,11.9,.48)],concrete(124.86,18.56,261.83));
    entity('IFCSLAB',tag+'-T',tag+' 궤도 슬래브','bed',[-2.45,2.45].map(y=>box(pos,y,12.27,L,3.55,.21)),[['T-011','궤도 콘크리트','모델 구간','m³',32.59,176800]]);
    const ties=[],rails=[],edges=[];
    for(const j of [-1,1]){
      for(let k=0;k<33;k++)ties.push(box(pos-10.65+k*2/3,j*2.45,12.48,.25,2.52,.13));
      for(const m of [-.7175,.7175])rails.push(box(pos,j*2.45+m,12.61,L,.13,.16));
      edges.push(box(pos,j*5.76,12.27,L,.36,.56),box(pos,j*5.76,13.22,L,.095,.095));
      for(let k=0;k<13;k++)edges.push(box(pos-10+k*5/3,j*5.76,12.83,.09,.09,.39));
    }
    entity('IFCMEMBER',tag+'-D',tag+' 침목','slab',ties,[['T-023','콘크리트 침목','교량용','개',66,127000]]);
    entity('IFCMEMBER',tag+'-R',tag+' 레일','rail',rails,[['T-012','레일 부설','60 kg/m','m',87.44,105500]]);
    entity('IFCRAILING',tag+'-E',tag+' 방호벽·난간','edge',edges,i===2?[]:[['A-013','난간 설치','H=1.05 m','m',43.72,213000]]);
  }
  put('IFCRELCONTAINEDINSPATIALSTRUCTURE('+word(guid())+',$,$,$,('+products.join()+'),'+site+')');
  const header=["ISO-10303-21;","HEADER;","FILE_DESCRIPTION(('ViewDefinition [CoordinationView]'),'2;1');","FILE_NAME('Hanul_Demo.ifc','2026-01-01T00:00:00',('BIM'),('Demo'),'Viewer','IFC4','');","FILE_SCHEMA(('IFC4'));","ENDSEC;","DATA;"];
  const ifc=[...header,...statements,'ENDSEC;','END-ISO-10303-21;'].join('\n');
  return {ifc,rows,ids,groups};
}
if(typeof module==='object')module.exports=bridge;else root.makeSample=bridge;
})(globalThis);

