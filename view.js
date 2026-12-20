/* Three.js viewer. Draw only when something changes. Keep each object's
   triangles contiguous to support fast selection and isolation. */
class ModelView {
  constructor(host,pick) {
    const T=THREE;
    this.host=host;
    const canvas=document.createElement('canvas');
    canvas.setAttribute('aria-label','BIM 객체 선택과 회전이 가능한 3D 모델');
    canvas.tabIndex=0;
    host.prepend(canvas);this.canvas=canvas;
    try{
      this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
      this.renderer.shadowMap.enabled=true;
      this.renderer.shadowMap.type=T.PCFSoftShadowMap;
    }catch{
      this.fallback=canvas.getContext('2d');
      if(!this.fallback)throw Error('3D 화면을 생성하지 못했습니다. 브라우저의 하드웨어 가속을 켜 주세요.');
    }
    this.scene=new T.Scene();
    this.camera=new T.OrthographicCamera(-1,1,1,-1,.001,10000);
    this.camera.position.set(40,25,55);
    this.controls=new T.OrbitControls(this.camera,canvas);
    this.controls.screenSpacePanning=true;
    this.controls.zoomToCursor=true;
    this.controls.maxPolarAngle=Math.PI-.025;
    this.controls.addEventListener('change',()=>this.draw());
    const hemi=new T.HemisphereLight(0xf6faff,0xb8c9dd,1.52);
    this.sun=new T.DirectionalLight(0xfffcf4,1.93);
    this.sun.castShadow=true;
    this.sun.shadow.mapSize.set(2048,2048);
    this.sun.shadow.bias=-.00024;
    this.scene.add(hemi,this.sun,this.sun.target);
    const rim=new T.DirectionalLight(0xd6e7ff,.64);rim.position.set(-3,3,-2);this.scene.add(rim);
    this.root=new T.Group();this.scene.add(this.root);
    this.ray=new T.Raycaster();
    this.objects=[];
    this.batches=[];
    const observer=new ResizeObserver(()=>this.resize());observer.observe(host);
    let down=null;
    canvas.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY,e.button];});
    canvas.addEventListener('pointerup',e=>{
      if(!down||down[2]!==0||Math.hypot(e.clientX-down[0],e.clientY-down[1])>4)return;
      const obj=this.hit(e);
      if(obj)pick(obj);
    });
    canvas.addEventListener('dblclick',e=>{const o=this.hit(e);if(o)this.focus(o);});
    canvas.addEventListener('pointermove',e=>{
      if(e.buttons||this.triangles>160000)return;
      if(this.hoverFrame)return;
      this.hoverFrame=requestAnimationFrame(()=>{
        this.hoverFrame=0;const obj=this.hit(e);canvas.style.cursor=obj?'pointer':'grab';
        canvas.title=obj?.name||'드래그 회전 · 휠 확대 · 오른쪽 드래그 이동';
      });
    });
    this.resize();
  }
  resize(){
    const w=Math.max(1,this.host.clientWidth), h=Math.max(1,this.host.clientHeight);
    this.w=w;this.h=h;
    if(this.renderer)this.renderer.setSize(w,h,false);else{this.canvas.width=w;this.canvas.height=h;}
    const c=this.camera;
    c.left=-w/2;c.right=w/2;c.top=h/2;c.bottom=-h/2;
    if(this.zoomRatio)c.zoom*=Math.min(w,h)/this.zoomRatio;
    this.zoomRatio=Math.min(w,h);c.updateProjectionMatrix();
    if(this.bounds&&!this.moved)this.frame(this.isolated?this.selected.box:this.bounds);
    this.draw();
  }
  hit(e){
    const rect=this.canvas.getBoundingClientRect();
    this.ray.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},this.camera);
    const hit=this.ray.intersectObjects(this.batches.filter(b=>b.mesh.visible).map(b=>b.mesh),false)[0];
    if(!hit)return null;
    const spans=hit.object.userData.spans,idx=hit.faceIndex*3;
    let lo=0,hi=spans.length;
    while(lo<hi){const mid=(lo+hi)>>1;if(spans[mid].end<=idx)lo=mid+1;else hi=mid;}
    return spans[lo]?.o;
  }
  load({objects,meshes},demo) {
    const T=THREE;
    this.root.traverse(m=>{m.geometry?.dispose();m.material?.dispose();});
    this.root.clear();
    this.batches=[];this.objects=objects;this.selected=null;this.isolated=false;this.colored=false;
    this.bounds=new T.Box3();
    this.triangles=0;
    const mat=new T.Matrix4(),vec=new T.Vector3();
    const batch=(list,vc,ic)=>{
      const vertices=new Float32Array(vc*3),colors=new Float32Array(vc*3),indices=new Uint32Array(ic);
      let vi=0,ii=0;const spans=[];
      const c=new T.Color();
      for(const o of list){
        o.box=new T.Box3();
        const span={o,start:ii,v0:vi,ranges:[]};
        for(const p of o.parts){
          const {v,ix}=meshes.get(p.id);
          const base=vi;
          mat.fromArray(p.m);
          c.setRGB(p.c[0],p.c[1],p.c[2],T.SRGBColorSpace);
          if(!demo&&Math.min(...p.c.slice(0,3))>.93)c.setHex(0xc5d2e0);
          if(!demo&&c.r+c.g+c.b<.018)c.setHex(0x465c70);
          for(let j=0;j<v.length;j+=6){
            vec.fromArray(v,j).applyMatrix4(mat);
            o.box.expandByPoint(vec);
            vec.toArray(vertices,vi*3);
            c.toArray(colors,vi*3);vi++;
          }
          for(let j=0;j<ix.length;j++)indices[ii++]=ix[j]+base;
          span.ranges.push([base,vi,c.clone()]);
        }
        span.end=ii;span.v1=vi;spans.push(span);
        this.bounds.union(o.box);delete o.parts;
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.BufferAttribute(vertices,3));
      g.setAttribute('color',new T.BufferAttribute(colors,3));
      g.setIndex(new T.BufferAttribute(indices,1));
      const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.83,metalness:.04,flatShading:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});
      const mesh=new T.Mesh(g,material);
      mesh.castShadow=mesh.receiveShadow=true;
      mesh.userData.spans=spans;
      this.root.add(mesh);
      let lines;
      if(ic<135000&&objects.length<600) {
        lines=new T.LineSegments(new T.EdgesGeometry(g,32),new T.LineBasicMaterial({color:0x193753,transparent:true,opacity:.28}));
        this.root.add(lines);
      }
      this.batches.push({mesh,spans,lines});
      this.triangles+=ii/3;
    };
    let vc=0,ic=0,list=[];
    for(const o of objects){
      if(vc>380000){batch(list,vc,ic);list=[];ic=vc=0;}
      list.push(o);
      for(const p of o.parts){const b=meshes.get(p.id);vc+=b.v.length/6;ic+=b.ix.length;}
    }
    if(list.length)batch(list,vc,ic);
    meshes.clear();
    this.center=this.bounds.getCenter(new T.Vector3());
    const L=this.length=Math.max(.01,this.bounds.getSize(new T.Vector3()).length());
    const planeY=this.bounds.min.y-L*.001;
    const step=Math.pow(10,Math.floor(Math.log10(L/7)))*2;
    const grid=new T.GridHelper(step*120,120,0x9aafc2,0x9aafc2);
    grid.position.set(this.center.x,planeY,this.center.z);grid.material.transparent=true;grid.material.opacity=.26;
    grid.material.depthWrite=false;this.grid=grid;this.root.add(grid);
    const floor=new T.Mesh(new T.PlaneGeometry(L*4,L*4),new T.ShadowMaterial({opacity:.16,color:0x1e385f,depthWrite:false}));
    floor.receiveShadow=true;floor.rotation.x=-Math.PI/2;floor.position.set(this.center.x,planeY,this.center.z);this.root.add(floor);
    const sun=this.sun;
    sun.position.copy(this.center).addScaledVector(new T.Vector3(.42,1.3,.54),L);
    sun.target.position.copy(this.center);
    sun.castShadow=this.triangles<800000;
    Object.assign(sun.shadow.camera,{left:-L*.62,right:L*.62,top:L*.62,bottom:-L*.62,near:.01*L,far:3*L});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias=.00056*L;
    this.home();
  }
  frame(box) {
    const T=THREE,c=this.camera,center=box.getCenter(new T.Vector3());
    const dir=c.position.clone().sub(this.controls.target).normalize();
    const d=this.length*2;
    this.controls.target.copy(center);c.position.copy(center).addScaledVector(dir,d);
    c.near=d/10000;c.far=d*5;
    c.lookAt(center);c.updateMatrixWorld(true);
    const rect=box.clone().applyMatrix4(c.matrixWorldInverse),size=rect.getSize(new T.Vector3());
    c.zoom=Math.max(.00000001,Math.min((this.w-66)/Math.max(.001,size.x),(this.h-82)/Math.max(.001,size.y))*.96);
    c.updateProjectionMatrix();this.controls.update();this.draw();
  }
  home(direction='iso'){
    if(!this.bounds)return;
    this.moved=false;
    this.controls.target.copy(this.center);
    const dir=direction==='top'?[0,1,.0001]:direction==='side'?[0,.0001,1]:[.72,.56,1];
    this.camera.position.copy(this.center).add(new THREE.Vector3(...dir).normalize().multiplyScalar(this.length*2));
    this.frame(this.isolated&&this.selected?this.selected.box:this.bounds);
  }
  focus(o){if(o){this.moved=true;this.frame(o.box);}}
  zoom(factor){this.moved=true;this.camera.zoom=Math.min(1e9,Math.max(1e-9,this.camera.zoom*factor));this.camera.updateProjectionMatrix();this.draw();}
  paint(selected,report,only=false,status=false) {
    const T=THREE;
    this.selected=selected;this.isolated=!!(only&&selected);this.colored=status;
    const active=new T.Color(0x00b9bc),bound=new T.Color(0x6599db),bad=new T.Color(0xff9e43),missing=new T.Color(0x939fb2);
    for(const {mesh,spans,lines} of this.batches){
      const g=mesh.geometry, a=g.getAttribute('color');
      mesh.visible=!this.isolated;
      if(lines)lines.visible=!this.isolated;
      if(!this.isolated)g.setDrawRange(0,Infinity);
      for(const s of spans){
        const agg=report.byId.get(s.o.express),sel=s.o===selected;
        if(this.isolated&&sel){mesh.visible=true;g.setDrawRange(s.start,s.end-s.start);}
        const color=sel?active:status?(!agg.rows.length?missing:agg.warnings?bad:bound):null;
        if(s.lastColor===color?.getHex()&&s.visited)continue;
        s.lastColor=color?.getHex();s.visited=true;
        for(const [start,end,original] of s.ranges){
          const c=color||original;
          for(let k=start;k<end;k++) c.toArray(a.array,k*3);
        }
        a.needsUpdate=true;
      }
    }
    if(this.isolated)this.focus(selected);
    this.draw();
  }
  draw(){
    if(this.raf)return;
    this.raf=requestAnimationFrame(()=>{
      this.raf=0;
      this.camera.updateMatrixWorld();
      if(this.renderer)this.renderer.render(this.scene,this.camera);else this.drawCPU();
      const label=document.getElementById('pin'),obj=this.selected;
      label.hidden=true;
      if(obj&&!this.isolated){
        const v=obj.box.getCenter(new THREE.Vector3()).project(this.camera);
        const x=(v.x+1)*this.w/2,y=(1-v.y)*this.h/2;
        if(x>65&&x<this.w-85&&y>65&&y<this.h-33){
          label.hidden=false;label.style.left=x+'px';label.style.top=y+'px';document.getElementById('pinName').textContent=obj.name;
        }
      }
      const compass=document.getElementById('compass');
      if(compass)compass.style.transform='rotate('+(-this.controls.getAzimuthalAngle())+'rad)';
    });
  }
  // Software fallback for PCs without WebGL. Only draw detailed geometry on modest models.
  drawCPU(){
    const ctx=this.fallback,T=THREE;
    ctx.clearRect(0,0,this.w,this.h);
    const project=v=>{v.project(this.camera);return [(v.x+1)*this.w/2,(1-v.y)*this.h/2,v.z];};
    const light=new T.Vector3(.42,1.3,.54).normalize(),cross=new T.Vector3(),ab=new T.Vector3(),bc=new T.Vector3();
    // Rasterize against an orthographic depth buffer. Sorting by average depth
    // alone leaves gaps where long beams overlap short transverse elements.
    const w=this.w,h=this.h,frame=ctx.createImageData(w,h),pixels=frame.data;
    const depth=new Float32Array(w*h).fill(Infinity);
    const raster=(p,q,r,color)=>{
      const a=q[0]-p[0],b=q[1]-p[1],c=r[0]-p[0],d=r[1]-p[1],area=a*d-b*c;
      if(Math.abs(area)<.001)return;
      const left=Math.max(0,Math.floor(Math.min(p[0],q[0],r[0]))),right=Math.min(w,Math.ceil(Math.max(p[0],q[0],r[0])));
      const top=Math.max(0,Math.floor(Math.min(p[1],q[1],r[1]))),bottom=Math.min(h,Math.ceil(Math.max(p[1],q[1],r[1])));
      const red=color>>>16,green=(color>>8)&255,blue=color&255;
      for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
        const dx=x+.5-p[0],dy=y+.5-p[1],u=(dx*d-dy*c)/area,v=(dy*a-dx*b)/area;
        if(u<0||v<0||u+v>1)continue;
        const z=p[2]+u*(q[2]-p[2])+v*(r[2]-p[2]),k=y*w+x;
        if(z>=depth[k])continue;
        depth[k]=z;pixels[k*4]=red;pixels[k*4+1]=green;pixels[k*4+2]=blue;pixels[k*4+3]=255;
      }
    };
    const coarse=this.triangles>100000;
    document.getElementById('cpu').textContent=coarse?'간이 상자 표시 · WebGL 꺼짐':'소프트웨어 렌더링';
    for(const {mesh,spans} of this.batches){
      if(!mesh.visible)continue;
      const g=mesh.geometry,v=g.attributes.position,cols=g.attributes.color,ix=g.index.array;
      for(const s of spans) {
        if(this.isolated&&s.o!==this.selected)continue;
        const color=new T.Color();
        let a,b,c;
        const add=(k)=>{
          cross.crossVectors(ab.subVectors(b,a),bc.subVectors(c,a)).normalize();
          color.fromBufferAttribute(cols,k).multiplyScalar(.48+.77*Math.max(0,cross.dot(light)));
          const p=project(a),q=project(b),r=project(c);
          raster(p,q,r,color.getHex());
        };
        if(coarse){
          const box=s.o.box,h=new T.BoxGeometry(...box.getSize(new T.Vector3()).toArray());
          h.translate(...box.getCenter(new T.Vector3()).toArray());
          const at=i=>new T.Vector3().fromBufferAttribute(h.attributes.position,h.index.array[i]);
          for(let j=0;j<36;j+=3){a=at(j);b=at(j+1);c=at(j+2);add(s.v0);}
          h.dispose();
        }else{
          const at=i=>new T.Vector3().fromBufferAttribute(v,ix[i]);
          for(let j=s.start;j<s.end;j+=3){a=at(j);b=at(j+1);c=at(j+2);add(ix[j]);}
        }
      }
    }
    ctx.putImageData(frame,0,0);
  }
}

