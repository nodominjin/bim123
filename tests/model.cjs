// Runs the actual web-ifc WebAssembly build through its worker entry point under Node 22+.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const dir=path.resolve(__dirname,'..');
const sample=require('../sample.js')(),L=require('../ledger.js');
const read=p=>fs.readFileSync(path.join(dir,p));
async function run(bytes) {
  const zip=await require('../vendor/jszip.min.js').loadAsync(read('vendor/ifc-runtime.zip'),{checkCRC32:true});
  const source=await zip.file('web-ifc-api-iife.js').async('string')+'\n'+read('geometry.js');
  const wasm=await zip.file('web-ifc.wasm').async('uint8array');
  let result;
  const host={
    console, URL, Blob, fetch, Response, performance, setTimeout,clearTimeout,TextEncoder,TextDecoder,
    crypto:globalThis.crypto, WorkerGlobalScope:{},location:{href:'blob:worker'},
    navigator:{userAgent:'Test host'},postMessage:(data,transfers)=>{
      if(data.progress)return;
      if(data.error)throw Error(data.error);
      result=structuredClone(data,{transfer:transfers});
    }
  };
  host.self=host;
  vm.createContext(host,{codeGeneration:{strings:false,wasm:true}});
  vm.runInContext(source,host);
  await host.onmessage({data:{bytes,wasm}});
  assert.ok(result?.objects?.length);
  return result;
}
if(require.main===module)(async()=>{
  const m=await run(new TextEncoder().encode(sample.ifc));
  assert.equal(m.objects.length,32);
  assert.equal(m.schema,'IFC4');
  assert.equal(m.omitted,0);
  const report=L.reconcile(m.objects,sample.rows,'guid');
  assert.equal(report.bound,31);
  assert.equal(report.issues,0);
  assert.equal(report.billed,57);
  assert.equal(report.total,sample.rows.reduce((sum,r)=>sum+r.amount,0));
  const obj=m.objects.find(o=>o.tag==='P1-C');
  assert.equal(obj.name,'P1 교각 기둥');
  assert.equal(report.byId.get(obj.express).total,938*12650+1248*12600+1002*5320);
  console.log({model:m.schema,parts:m.objects.reduce((t,o)=>t+o.parts.length,0),objects:m.objects.length,linked:report.bound,rows:report.rows.length,total:report.total,pier:report.byId.get(obj.express).total});
  if(process.argv[2]){
    const real=await run(fs.readFileSync(process.argv[2]));
    console.log({external:real.schema,objects:real.objects.length,meshes:real.meshes.size,omitted:real.omitted,props:real.objects.filter(o=>Object.keys(o.props).length).length});
  }
})().catch(e=>{console.error(String(e.stack).slice(-1600));process.exitCode=1;});
module.exports=run;

