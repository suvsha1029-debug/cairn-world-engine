import {loadWorld,type WorldArrays,type WorldSettings} from './world';
import {conifer} from './pine';
import {blueSky, forestFloor, canopyFloorColors} from './forest';
import {createGrass} from './grass';
import {createWoodland,species,type Season} from './woodland';
const B=BABYLON;
const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const input=(id:string)=>el<HTMLInputElement>(id);
const val=(id:string)=>Number(input(id).value);
const msg=(s:string)=>{el('message').textContent=s;el('message').hidden=!s;};
const params=new URLSearchParams(location.search);
type WorldAPI={regenerate:(count:number)=>{ms:number;count:number}; backend:string; ready:()=>Promise<void>; frame:()=>number; memory:()=>unknown; stats:()=>unknown};
declare global{interface Window{cairn?:WorldAPI;}}
async function start(){
 const forest = (params.get('scene') ?? (params.has('bench') ? 'alpine' : 'pine')) === 'pine';
 const scenePicker = el<HTMLSelectElement>('scene');
 scenePicker.value = forest ? 'pine' : 'alpine';
 scenePicker.onchange = () => {
   const url = new URL(location.href);
   url.searchParams.set('scene', scenePicker.value);
   location.assign(url.href);
 };
 if (forest) {
   input('height').value='32';
   input('trees').value='1350';
   input('tree-height').value='15';
   input('rough').value='36';
   el('place').textContent='Mixed woodland';
 }
 el('forest-controls').hidden=!forest;
 el('sky-controls').hidden=!forest;
 const canvas=el<HTMLCanvasElement>('landscape'),world=await loadWorld();
 let engine:BABYLON.Engine|BABYLON.WebGPUEngine,backend='WebGL 2',fallback='';
 if(params.get('backend')!=='webgl2'){
  let candidate:BABYLON.WebGPUEngine|undefined;
  try{
   if(!await B.WebGPUEngine.IsSupportedAsync)throw Error('WebGPU adapter unavailable');
   candidate=new B.WebGPUEngine(canvas,{antialias:false,powerPreference:'high-performance',adaptToDeviceRatio:false});
   const vendorURL=(name:string)=>new URL('./vendor/'+name,document.baseURI).href;
   await candidate.initAsync({jsPath:vendorURL('glslang.js'),wasmPath:vendorURL('glslang.wasm')},
                            {jsPath:vendorURL('twgsl.js'),wasmPath:vendorURL('twgsl.wasm')});
   engine=candidate;backend='WebGPU';
  }catch(e){
   candidate?.dispose();fallback='WebGPU initialization failed: '+String(e);
   // A canvas already bound to a WebGPU context cannot acquire a WebGL context.
   const fresh=canvas.cloneNode() as HTMLCanvasElement;canvas.replaceWith(fresh);
   engine=new B.Engine(fresh,false,{powerPreference:'high-performance',stencil:true});
  }
 }else engine=new B.Engine(canvas,false,{powerPreference:'high-performance',stencil:true});
 if(engine instanceof B.Engine && engine.webGLVersion<2){engine.dispose();throw Error('WebGL 2 or WebGPU is required.');}
 const surface=el<HTMLCanvasElement>('landscape'),scene=new B.Scene(engine);
 scene.clearColor=new B.Color4(.66,.80,.85,1);
 scene.fogMode=B.Scene.FOGMODE_EXP2;scene.fogColor=new B.Color3(.71,.81,.82);scene.fogDensity=.00125;
 const camera=new B.FreeCamera('field-camera',new B.Vector3(-43,52,-178),scene);
 camera.minZ=.22;camera.maxZ=1900;camera.fov=.91;camera.inertia=0;
 camera.setTarget(new B.Vector3(-15,44,92));scene.activeCamera=camera;
 const hemi=new B.HemisphericLight('sky-fill',new B.Vector3(0,1,0),scene);hemi.intensity=.86;hemi.diffuse=new B.Color3(.88,.96,1);hemi.groundColor=new B.Color3(.34,.37,.25);
 const sun=new B.DirectionalLight('afternoon',new B.Vector3(.6,-.66,.43),scene);sun.intensity=1.55;sun.diffuse=new B.Color3(1,.89,.72);sun.shadowMinZ=1;sun.shadowMaxZ=930;sun.shadowOrthoScale=.04;
 const sky=B.MeshBuilder.CreateSphere('sky',{diameter:1750,segments:24,sideOrientation:B.Mesh.BACKSIDE},scene);
 sky.infiniteDistance=true;sky.isPickable=false;sky.applyFog=false;
 let summerSky: BABYLON.ShaderMaterial | undefined;
 if (forest) {
   summerSky=blueSky(scene,sky);
   scene.fogColor=new B.Color3(.52,.78,.96);
   hemi.intensity=.96; sun.intensity=1.25;
 } else {
 const skyMat=new B.StandardMaterial('atmosphere',scene);
 const skyTex=new B.DynamicTexture('sky-gradient',{width:32,height:256},scene,false);
 const ctx=skyTex.getContext(),gradient=ctx.createLinearGradient(0,0,0,256);
 gradient.addColorStop(0,'#588bb6');gradient.addColorStop(.33,'#8bbad5');gradient.addColorStop(.48,'#bbd4e1');gradient.addColorStop(.55,'#93bed9');gradient.addColorStop(.72,'#5b97c4');gradient.addColorStop(1,'#4685b7');
 ctx.fillStyle=gradient;ctx.fillRect(0,0,32,256);skyTex.update();
 skyMat.disableLighting=true;skyMat.emissiveTexture=skyTex;skyMat.backFaceCulling=false;skyMat.disableDepthWrite=true;sky.material=skyMat;
 }
 const terrain=new B.Mesh('terrain',scene);terrain.isPickable=forest;terrain.receiveShadows=true;
 const earth=new B.StandardMaterial('alpine-ground',scene);earth.specularColor=B.Color3.Black();earth.backFaceCulling=false;terrain.material=earth;
 const grass = forest ? createGrass(scene,world.ground) : undefined;
 let placedSeed=0;
 const woodland=forest ? createWoodland(scene,world.ground) : undefined;
 const patches:BABYLON.Mesh[]=woodland?.batches ?? [];
 if(!woodland){
   const template=conifer(scene);
   for(let i=0;i<16;i++){
     const m=template.clone('grove-'+i);
     m.makeGeometryUnique();m.isPickable=false;m.receiveShadows=true;patches.push(m);
   }
 }
 function tint(){woodland?.tint(val('needles')/100);}
 input('needles').oninput=tint;tint();
 const season=()=>input('season').value as Season;
 let shadow:BABYLON.ShadowGenerator;
 function shadows(){shadow?.dispose();shadow=new B.ShadowGenerator(Number(input('shadow').value),sun);
  shadow.usePercentageCloserFiltering=true;shadow.filteringQuality=B.ShadowGenerator.QUALITY_LOW;shadow.bias=.0015;shadow.normalBias=.22;shadow.setDarkness(.17);
  for(const m of [terrain,...patches])shadow.addShadowCaster(m);
  if(forest) {
    const map=shadow.getShadowMap();
    if(map) map.refreshRate=B.RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
  }
 }
 shadows();
 const meter=new B.SceneInstrumentation(scene);
 let model:WorldArrays,first=true,frames=0,triangles=0,calls=0;
 function settings():WorldSettings{return {seed:val('seed'),elevation:val('height'),roughness:val('rough')/100,density:val('trees'),treeHeight:val('tree-height')};}
 let quotas:number[]|undefined;
 let planting=false;
 const countInputs=species.map((name,i)=>{
   el<HTMLSelectElement>('plant-kind').add(new Option(name,String(i)));
   const field=document.createElement('input');
   field.type='number';field.min='0';field.max='5000';field.step='1';field.value='0';
   const label=document.createElement('label');
   label.append(name,field);el('mix-fields').append(label);
   return field;
 });
 function refreshTreeCounts(){
   if(!woodland)return;
   const total=woodland.counts.reduce((sum,n)=>sum+n,0);
   el('count').textContent=String(total);
   el<HTMLButtonElement>('undo-plant').disabled=woodland.manualCount()===0;
   const list=el('species-list');
   list.replaceChildren(...species.flatMap((name,i)=>{
     if(!woodland.counts[i]) return [];
     const item=document.createElement('li');
     const count=document.createElement('span');
     count.textContent=String(woodland.counts[i]);
     item.append(name,count);
     return [item];
   }));
 }
 function populateStand(){
   if(!woodland)return;
   const preset=input('stand').value;
   woodland.populate(model,placedSeed,preset==='custom' && quotas?quotas:preset==='pine'?'pine':'mixed');
   if(preset!=='custom'){
     const generated=woodland.generatedCounts();
     countInputs.forEach((field,i)=>field.value=String(generated[i]));
   }
   refreshTreeCounts();
 }
 function setPlantMode(on:boolean){
   planting=on;
   el('plant-one').setAttribute('aria-pressed',String(on));
   el('plant-one').textContent=on?'Cancel planting':'Plant one tree';
   surface.style.cursor=on?'crosshair':'';
   msg(on?'Click the ground to plant '+species[val('plant-kind')]+'. Esc cancels.':'');
 }
 el('plant-one').onclick=()=>setPlantMode(!planting);
 input('plant-kind').onchange=()=>{if(planting)setPlantMode(true);};
 el('undo-plant').onclick=()=>{
   woodland?.undoPlant();refreshTreeCounts();shadow.getShadowMap()?.resetRefreshCounter();
 };
 el('clear-mix').onclick=()=>countInputs.forEach(field=>field.value='0');
 el('apply-mix').onclick=()=>{
   const counts=countInputs.map(field=>Number(field.value||0));
   if(counts.some(n=>!Number.isInteger(n)||n<0) || counts.reduce((sum,n)=>sum+n,0)>5000){
     msg('Choose whole counts totalling up to 5,000 generated trees.');return;
   }
   quotas=counts;input('stand').value='custom';
   input('trees').value=String(counts.reduce((sum,n)=>sum+n,0));input('trees').readOnly=true;
   setPlantMode(false);generate();clampCam();el('place').textContent='Custom woodland';
 };
 function generate(){
  const values=settings();
  model=world.generate(values);
  placedSeed=values.seed;
  grass?.invalidate();
  // Retain the heightmap's broad colour variation under the scanned ground detail.
  const terrainColors=forest ? canopyFloorColors(model) : model.colours;
  if(first){
   const data=new B.VertexData();data.positions=model.positions;data.normals=model.normals;data.colors=terrainColors;data.indices=model.indices;data.applyToMesh(terrain,true);
   if(forest) forestFloor(scene,terrain,model.positions);
   first=false;
  }else{
   terrain.updateVerticesData(B.VertexBuffer.PositionKind,model.positions,true);
   terrain.updateVerticesData(B.VertexBuffer.NormalKind,model.normals);
   terrain.updateVerticesData(B.VertexBuffer.ColorKind,terrainColors);
  }
  if(woodland){
    msg('');
    populateStand();
  }else{
    let begin=0;
    model.ends.forEach((end,i)=>{
      const m=patches[i];m.setEnabled(end>begin);
      if(end>begin){m.thinInstanceSetBuffer('matrix',model.trees.subarray(begin*16,end*16),16,true);m.thinInstanceRefreshBoundingInfo(true);}
      begin=end;
    });
  }
  shadow.getShadowMap()?.resetRefreshCounter();
  if(!woodland)el('count').textContent=String(model.count);
  el('gen').textContent=model.generationMs.toFixed(1)+' ms';
  return {ms:model.generationMs,count:model.count};
 }
 generate();
 function applySeason(){
   woodland?.season(season());
   shadow.getShadowMap()?.resetRefreshCounter();
 }
 input('season').onchange=applySeason;
 el('fell').onclick=()=>{
   if(woodland) msg(woodland.fellAhead(camera.position,camera.getForwardRay().direction));
 };
 input('stand').onchange=()=>{
   setPlantMode(false);input('trees').readOnly=false;quotas=undefined;
   populateStand();
   el('place').textContent=input('stand').value==='mixed'?'Mixed woodland':'Scots pine forest';
   shadow.getShadowMap()?.resetRefreshCounter();
 };
 if(forest){
   camera.position.set(-43,world.ground(-43,-178)+2.25,-178);
   camera.setTarget(camera.position.add(new B.Vector3(.13,.065,1)));
 }
 const pressed=new Set<string>();
 const walk=()=>input('mode').value==='walk';
 function clampCam(){
  const p=camera.position;p.x=Math.max(-251,Math.min(251,p.x));p.z=Math.max(-251,Math.min(251,p.z));
  const floor=world.ground(p.x,p.z)+1.8;
  p.y=walk()?floor:Math.max(floor,Math.min(370,p.y));
 }
 function key(e:KeyboardEvent,down:boolean){
  if(e.target!==surface)return;
  if(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','ShiftLeft','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)){e.preventDefault();if(down)pressed.add(e.code);else pressed.delete(e.code);}
 }
 window.addEventListener('keydown',e=>key(e,true));window.addEventListener('keyup',e=>{pressed.delete(e.code);});surface.onblur=()=>pressed.clear();
 let drag:{x:number;y:number;startX:number;startY:number;moved:boolean;pointerId:number}|null=null;
 surface.onpointerdown=e=>{
   if(!e.isPrimary||e.button!==0)return;
   surface.focus();surface.setPointerCapture(e.pointerId);
   drag={x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,moved:false,pointerId:e.pointerId};
 };
 surface.onpointermove=e=>{
   if(!drag||drag.pointerId!==e.pointerId)return;
   if(Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)>4) drag.moved=true;
   if(!planting||drag.moved){
     camera.rotation.y+=(e.clientX-drag.x)*.003;
     camera.rotation.x=Math.max(-1.48,Math.min(1.48,camera.rotation.x+(e.clientY-drag.y)*.003));
   }
   drag.x=e.clientX;drag.y=e.clientY;
 };
 surface.onpointerup=e=>{
   if(!drag||drag.pointerId!==e.pointerId)return;
   const place=planting&&!drag.moved;
   drag=null;
   if(!place||!woodland)return;
   const rect=surface.getBoundingClientRect();
   const hit=scene.pick(e.clientX-rect.left,e.clientY-rect.top,m=>m===terrain)?.pickedPoint;
   if(!hit){msg('Aim at the ground to plant the tree.');return;}
   const kind=val('plant-kind');
   woodland.plant(kind,hit.x,hit.z,val('tree-height'));
   setPlantMode(false);refreshTreeCounts();shadow.getShadowMap()?.resetRefreshCounter();
   msg(species[kind]+' planted.');
 };
 surface.onlostpointercapture=surface.onpointercancel=()=>{drag=null;};
 window.addEventListener('keydown',e=>{if(e.key==='Escape'&&planting)setPlantMode(false);});
 function travel(dt:number){
  const v=dt*(walk()?6:27)*(pressed.has('ShiftLeft')?3:1),yaw=camera.rotation.y,p=camera.position;
  const forward=Number(pressed.has('KeyW')||pressed.has('ArrowUp'))-Number(pressed.has('KeyS')||pressed.has('ArrowDown'));
  const right=Number(pressed.has('KeyD')||pressed.has('ArrowRight'))-Number(pressed.has('KeyA')||pressed.has('ArrowLeft'));
  p.x+=v*(Math.sin(yaw)*forward+Math.cos(yaw)*right);p.z+=v*(Math.cos(yaw)*forward-Math.sin(yaw)*right);
  if(!walk())p.y+=v*(Number(pressed.has('KeyE'))-Number(pressed.has('KeyQ'))-Math.sin(camera.rotation.x)*forward);
  clampCam();
 }
 function range(id:string,unit:string){const update=()=>{el(id+'-value').textContent=input(id).value+unit;};input(id).addEventListener('input',update);update();}
 for(const [id,unit] of [['height',' m'],['rough','%'],['tree-height',' m'],['sun','°'],['fog','%'],['scale','%'],['needles','%'],['sky-blue','%'],['grass-style','%']])range(id,unit);
 function light(){const a=val('sun')*Math.PI/180;sun.direction.set(Math.sin(a),-.86,Math.cos(a)).normalize();sun.position.copyFrom(sun.direction).scaleInPlace(-430);scene.fogDensity=.00035+val('fog')*.000033;}
 function atmosphere(){
   light();
   summerSky?.setVector3('towardSun',sun.direction.scale(-1));
   shadow.getShadowMap()?.resetRefreshCounter();
 }
 function shadeSky(){
   const blue=val('sky-blue')/100;
   summerSky?.setFloat('blue',blue);
   if(forest) scene.fogColor.set(.68-.31*blue,.85-.15*blue,.99-.05*blue);
 }
 input('sky-blue').oninput=shadeSky;shadeSky();
 input('sun').oninput=input('fog').oninput=atmosphere;atmosphere();
 function resolution(){engine.setHardwareScalingLevel(100/val('scale'));engine.resize();el('scale-value').textContent=val('scale')+'%';}
 input('scale').oninput=resolution;input('shadow').onchange=shadows;
 input('quality').onchange=()=>{const q=input('quality').value;input('scale').value=q==='Low'?'70':q==='High'?'125':'100';input('shadow').value=q==='Low'?'512':q==='High'?'2048':'1024';shadows();resolution();msg('');};
 input('mode').onchange=()=>{clampCam();el('keys').textContent=walk()?'Drag to look · WASD walk · Shift to run':'Drag to look · WASD move · Q / E descend / climb';surface.focus();};
 el('controls').onsubmit=e=>{e.preventDefault();generate();clampCam();};
 el('collapse').onclick=()=>{const hidden=!el('editor').hidden;el('editor').hidden=hidden;el('collapse').setAttribute('aria-expanded',String(!hidden));el('collapse').textContent=hidden?'Show editor':'Hide editor';};
 el('backend').textContent=backend;el('backend').title=fallback;window.addEventListener('resize',()=>engine.resize());resolution();
 await scene.whenReadyAsync();msg('');
 let last=performance.now(),sum=0,n=0,slow=0;
 engine.runRenderLoop(()=>{
  const now=performance.now(),dt=now-last;last=now;
  if(document.hidden)return;
  if(pressed.size||walk()) travel(Math.min(.08,dt/1000));
  grass?.update(camera.position,placedSeed,now/1000,input('grass').checked,1+sun.direction.x*.10,val('grass-style')/100,season()!=='summer');
  woodland?.updateDetail(camera.position);
  const treeMotion=woodland?.animateTree(now);
  if(treeMotion) shadow.getShadowMap()?.resetRefreshCounter();
  if(treeMotion==='settled') msg('');
  woodland?.updateFall(camera.position,season()!=='summer');
  scene.render();frames++;
  sum+=dt;n++;
  if(sum>=650){const ms=sum/n;
   triangles=terrain.getTotalIndices()/3;
   const active=scene.getActiveMeshes();for(let i=0;i<active.length;i++){const m=active.data[i] as BABYLON.Mesh;if(m.hasThinInstances)triangles+=m.getTotalIndices()/3*m.thinInstanceCount;}
   calls=meter.drawCallsCounter.current;
   el('triangles').textContent=Math.round(triangles).toLocaleString();el('calls').textContent=String(calls);
   el('fps').textContent=(1000/ms).toFixed(0);el('frame').textContent=ms.toFixed(1)+' ms';
   slow=ms>20?slow+1:0;if(slow===5&&input('quality').value!=='Low'&&!params.has('bench'))msg('For smoother movement, choose Low under View.');
   sum=0;n=0;
  }
 });
 window.cairn={backend,regenerate(count){input('trees').value=String(count);return generate();},ready:()=>scene.whenReadyAsync(),frame:()=>frames,
  memory:()=>({wasmBytes:model.positions.buffer.byteLength,jsHeapBytes:(performance as Performance & {memory?:{usedJSHeapSize:number}}).memory?.usedJSHeapSize??null}),
  stats:()=>({triangles,calls,trees:model.count+(woodland?.manualCount()??0),planted:woodland?.manualCount()??0,width:engine.getRenderWidth(),height:engine.getRenderHeight(),species:woodland?.counts.slice(),camera:[camera.position.x,camera.position.y,camera.position.z],fallback})};
}
window.addEventListener('load',()=>start().catch(e=>{msg('Landscape could not start. '+String(e));console.error(e);}),{once:true});

