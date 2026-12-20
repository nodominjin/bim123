/* Runs in a disposable Web Worker with the bundled WebIFC build. */
'use strict';
function buildGeometry(api,model,W,progress) {
  const objects=[], meshes=new Map(), transfers=[], propLinks=new Map();
  let omitted=0;
  // Index occurrence-level property sets once, keeping named scalar values.
  const sets=new Map();
  const scalar=v=>v?.value??'';
  try {
    const refs=api.GetLineIDsWithType(model,W.IFCRELDEFINESBYPROPERTIES);
    for(let i=0;i<refs.size();i++) {
      try{
        const ref=api.GetLine(model,refs.get(i));
        const pset=ref.RelatingPropertyDefinition?.value;
        if(!pset)continue;
        for(const link of (ref.RelatedObjects||[])){
          if(!propLinks.has(link.value))propLinks.set(link.value,[]);
          propLinks.get(link.value).push(pset);
        }
      }catch{}
    }
  }catch{}
  function getSet(id){
    if(sets.has(id))return sets.get(id);
    const out=Object.create(null);
    try{
      const pset=api.GetLine(model,id);
      for(const link of (pset?.HasProperties||[])){
        const prop=api.GetLine(model,link.value);
        const val=String(scalar(prop?.NominalValue)).trim();
        if(val&&val.length<=255&&scalar(prop.Name))out[(scalar(pset.Name)||'Pset')+'.'+scalar(prop.Name)]=val;
      }
    }catch{}
    sets.set(id,out);
    return out;
  }
  api.StreamAllMeshes(model, flat=>{
    const express=flat.expressID, parts=[];
    for(let j=0;j<flat.geometries.size();j++){
      const p=flat.geometries.get(j),id=p.geometryExpressID;
      if(!meshes.has(id)){
        let g;
        try{
          g=api.GetGeometry(model,id);
          const v=api.GetVertexArray(g.GetVertexData(),g.GetVertexDataSize());
          const ix=api.GetIndexArray(g.GetIndexData(),g.GetIndexDataSize());
          if(!v.length||!ix.length){omitted++;continue;}
          meshes.set(id,{v,ix});transfers.push(v.buffer,ix.buffer);
        }catch{omitted++;continue;}finally{g?.delete();}
      }
      parts.push({id,m:p.flatTransformation,c:[p.color.x,p.color.y,p.color.z,p.color.w]});
    }
    if(!parts.length)return;
    let info;
    try{info=api.GetLine(model,express);}catch{}
    const props=Object.create(null);
    for(const id of (propLinks.get(express)||[]))Object.assign(props,getSet(id));
    const type=info?api.GetNameFromTypeCode(info.type):'IFCELEMENT';
    const tag=String(scalar(info?.Tag)),guid=String(scalar(info?.GlobalId));
    objects.push({express,type,guid,tag,name:String(scalar(info?.Name)||tag||type+' #'+express),props,parts});
    if(objects.length%500===0)progress(objects.length);
  });
  if(!objects.length)throw Error('표시할 수 있는 3D 형상이 없습니다. IFC 내보내기 옵션과 모델을 확인해 주세요.');
  return {data:{objects,meshes,schema:api.GetModelSchema(model),omitted},transfers};
}
if(typeof module==='object'&&module.exports)module.exports=buildGeometry;
else self.onmessage=async function({data:{bytes,wasm}}) {
  const engine=new WebIFC.IfcAPI();
  const url=URL.createObjectURL(new Blob([wasm],{type:'application/wasm'}));
  let mid;
  try {
    await engine.Init(()=>url,true);
    mid=engine.OpenModel(new Uint8Array(bytes),{COORDINATE_TO_ORIGIN:true});
    if(mid<0)throw Error('IFC 파일 형식이나 버전을 확인해 주세요.');
    const {data,transfers}=buildGeometry(engine,mid,WebIFC,n=>self.postMessage({progress:n}));
    engine.CloseModel(mid);mid=undefined;
    self.postMessage(data,transfers);
  }catch(e){self.postMessage({error:e.message||'IFC를 열지 못했습니다. 모델의 형식과 메모리 용량을 확인해 주세요.'});}
  finally{URL.revokeObjectURL(url);}
};

