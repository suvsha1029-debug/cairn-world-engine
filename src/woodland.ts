import type {WorldArrays} from './world';
import {createTreeModel, species, type Season} from './tree-model';
export {species, type Season} from './tree-model';

const B = BABYLON;
export type Stand = 'pine' | 'mixed' | readonly number[];
type Planting = {kind:number; x:number; z:number; height:number; yaw:number};
type Plant = {kind:number; x:number; y:number; z:number; height:number; mesh:BABYLON.Mesh; slot:number; matrix:Float32Array; pose?:BABYLON.Matrix; manual?:boolean; fallen:boolean};

function randomAt(x:number,z:number,seed:number) {
  let h=Math.imul(Math.round(x*37),73856093)^Math.imul(Math.round(z*37),19349663)^seed;
  h=Math.imul(h^(h>>>16),0x7feb352d);
  return ((h^(h>>>15))>>>0)/4294967296;
}

// Shuffle the exact requested labels onto the deterministic terrain placements.
function labelsFor(counts:readonly number[],seed:number) {
  const labels=counts.flatMap((n,i)=>Array<number>(n).fill(i));
  for(let i=labels.length-1;i>0;i--){
    const j=Math.floor(randomAt(i,17,seed)*(i+1));
    [labels[i],labels[j]]=[labels[j],labels[i]];
  }
  return labels;
}

export function createWoodland(scene:BABYLON.Scene, ground:(x:number,z:number)=>number) {
  const models=species.map((_,kind)=>createTreeModel(kind,scene));
  const batches:BABYLON.Mesh[]=[];
  // Spatial batches keep distant crowns cheaper while nearby trees retain their detail.
  for(let region=0;region<17;region++)models.forEach((model,kind)=>{
    batches.push(model.batch(species[kind]+' grove '+region));
  });
  const manual:Planting[]=[];
  let currentSeason:Season='summer',needleTint=.65;
  let lodX=Infinity,lodZ=Infinity;
  function updateDetail(eye:BABYLON.Vector3){
    if(Math.hypot(eye.x-lodX,eye.z-lodZ)<12)return;
    lodX=eye.x;lodZ=eye.z;
    for(let region=0;region<16;region++){
      const dx=Math.max(0,Math.abs(eye.x-(-192+(region%4)*128))-64);
      const dz=Math.max(0,Math.abs(eye.z-(-192+Math.floor(region/4)*128))-64);
      const far=dx*dx+dz*dz>48*48;
      models.forEach((m,k)=>m.detail(batches[region*species.length+k],far));
    }
  }
  let plants:Plant[]=[], deciduous:Plant[]=[];
  let falling:{plant:Plant; started:number; axis:BABYLON.Vector3; angle:number} | undefined;
  const counts=species.map(()=>0);
  function populate(model:WorldArrays,seed:number,stand:Stand) {
    const labels=typeof stand==='string'?undefined:labelsFor(stand,seed);
    const buffers=batches.map(()=>({matrices:[] as number[],colors:[] as number[]}));
    plants=[]; deciduous=[]; falling=undefined; counts.fill(0);
    for(let i=0;i<model.count;i++){
      const j=i*16,matrix=model.trees.slice(j,j+16),x=matrix[12],z=matrix[14];
      const sample=stand==='pine'?0:randomAt(x,z,seed);
      const kind=labels?.[i] ?? (sample<.34?0:sample<.54?1:sample<.74?2:sample<.82?3:sample<.94?4:5);
      const region=Math.floor((x+256)/128)+4*Math.floor((z+256)/128);
      const target=buffers[region*species.length+kind];
      const heightScale=[1,.91,1.10,.80,1.04,.77][kind];
      matrix[5]*=heightScale;
      if(kind){
        const widthScale=heightScale;
        for(const n of [0,2,8,10]) matrix[n]*=widthScale;
      }
      counts[kind]++;
      const plant={kind,x,y:matrix[13],z,height:matrix[5],matrix,mesh:batches[region*species.length+kind],slot:target.matrices.length/16,fallen:false};
      plants.push(plant);
      target.matrices.push(...matrix);
      const tint=randomAt(x,z,seed+53);
      target.colors.push(.83+tint*.17,.88+tint*.12,.80+tint*.18,1);
      if(kind===1||kind===3||kind===4) deciduous.push(plant);
    }
    buffers.forEach(({matrices,colors},i)=>{
      const mesh=batches[i];
      mesh.setEnabled(matrices.length>0);
      if(!matrices.length) return;
      mesh.thinInstanceSetBuffer('matrix',new Float32Array(matrices),16,false);
      mesh.thinInstanceSetBuffer('color',new Float32Array(colors),4,true);
      mesh.thinInstanceRefreshBoundingInfo(true);
    });
  }
  function appearance(){models.forEach(m=>m.appearance(currentSeason,needleTint));}
  function season(value:Season){currentSeason=value;appearance();}
  function tint(value:number){needleTint=value;appearance();}

  function attachPlanting(entry:Planting){
    const {kind,x,z,height,yaw}=entry, y=ground(x,z);
    const mesh=batches[16*species.length+kind];
    const transform=B.Matrix.Compose(new B.Vector3(height,height,height),
      B.Quaternion.RotationAxis(B.Axis.Y,yaw),new B.Vector3(x,y,z));
    const plant:Plant={kind,x,y,z,height,mesh,slot:0,matrix:new Float32Array(transform.asArray()),manual:true,fallen:false};
    plants.push(plant);counts[kind]++;
    if(kind===1||kind===3||kind===4)deciduous.push(plant);
  }
  function uploadPlantings(kind:number){
    const group=plants.filter(p=>p.manual && p.kind===kind);
    const mesh=batches[16*species.length+kind];
    mesh.setEnabled(group.length>0);
    if(group.length){
      const matrices=new Float32Array(group.length*16);
      group.forEach((p,i)=>{p.slot=i;matrices.set(p.pose?.asArray()??p.matrix,16*i);});
      mesh.thinInstanceSetBuffer('matrix',matrices,16,false);
      mesh.thinInstanceRefreshBoundingInfo(true);
    }
    lastX=Infinity;
  }
  function plant(kind:number,x:number,z:number,height:number){
    const entry={kind,x,z,height,yaw:randomAt(x,z,kind)*Math.PI*2};
    manual.push(entry);attachPlanting(entry);uploadPlantings(kind);
  }
  function undoPlant(){
    const entry=manual.pop();
    if(!entry)return;
    const index=plants.map(p=>p.manual===true).lastIndexOf(true);
    const removed=plants.splice(index,1)[0];counts[removed.kind]--;
    deciduous=deciduous.filter(p=>p!==removed);
    if(falling?.plant===removed)falling=undefined;
    uploadPlantings(removed.kind);
  }
  // One bounded particle pool, emitted by nearby trees. Larch needles are narrower
  // than broad leaves. The same texture supplies their tapered silhouette.
  const leaf=new B.DynamicTexture('falling leaf',{width:32,height:32},scene,false);
  const ctx=leaf.getContext();
  ctx.fillStyle='#ffffff';ctx.beginPath();ctx.moveTo(16,1);
  ctx.quadraticCurveTo(30,19,16,31);ctx.quadraticCurveTo(3,18,16,1);ctx.fill();leaf.update();
  const fall=new B.ParticleSystem('falling leaves and needles',180,scene);
  fall.particleTexture=leaf;fall.emitter=B.Vector3.Zero();
  fall.blendMode=B.ParticleSystem.BLENDMODE_STANDARD;
  fall.gravity=new B.Vector3(.07,-.40,.02);fall.direction1=new B.Vector3(.16,-.35,-.18);
  fall.direction2=new B.Vector3(.55,-.75,.25);fall.minAngularSpeed=-1.6;fall.maxAngularSpeed=1.6;
  fall.colorDead=new B.Color4(.51,.30,.065,0);fall.emitRate=12;fall.minLifeTime=2;fall.maxLifeTime=4;
  let nearby:Plant[]=[],lastX=Infinity,lastZ=Infinity;
  fall.startPositionFunction=(_matrix,pos,p)=>{
    const tree=nearby[Math.floor(Math.random()*nearby.length)];
    if(!tree){pos.set(0,-1000,0);return;}
    const angle=Math.random()*Math.PI*2,r=tree.height*(.06+.15*Math.random());
    pos.set(tree.x+Math.cos(angle)*r,tree.y+tree.height*(.40+.32*Math.random()),tree.z+Math.sin(angle)*r);
    p.scale.set(tree.kind===4?.12:.65,1);
    p.size=tree.kind===4?.12:.16;
    p.color.set(1,tree.kind===3?.48:.75,.12,1);
  };
  fall.minSize=.10;fall.maxSize=.17;
  fall.color1=new B.Color4(.95,.57,.09,1);fall.color2=new B.Color4(.85,.72,.12,1);
  function updateFall(eye:BABYLON.Vector3,enabled:boolean){
    if(!enabled){if(fall.isStarted())fall.stop();lastX=Infinity;return;}
    if(Math.hypot(eye.x-lastX,eye.z-lastZ)>5){
      nearby=deciduous.filter(t=>!t.fallen && (t.x-eye.x)**2+(t.z-eye.z)**2<32**2);
      lastX=eye.x;lastZ=eye.z;
    }
    if(nearby.length && !fall.isStarted()) fall.start();
    if(!nearby.length && fall.isStarted()) fall.stop();
  }
  function fellAhead(eye:BABYLON.Vector3, forward:BABYLON.Vector3) {
    if(falling) return 'Tree is falling';
    let nearest:Plant|undefined, best=Infinity;
    for(const tree of plants){
      const dx=tree.x-eye.x,dz=tree.z-eye.z,dist=Math.hypot(dx,dz);
      const facing=(dx*forward.x+dz*forward.z)/Math.max(.01,dist);
      if(tree.fallen || dist>55 || facing<.72) continue;
      const score=dist*(2-facing);
      if(score<best){nearest=tree;best=score;}
    }
    if(!nearest) return 'Face a tree within 55 m';
    const tree=nearest, dir=new B.Vector3(tree.x-eye.x,0,tree.z-eye.z).normalize();
    let slope=-.8;
    for(const fraction of [.25,.5,.75,1]){
      const reach=tree.height*fraction;
      slope=Math.max(slope,(ground(tree.x+dir.x*reach,tree.z+dir.z*reach)-tree.y)/reach);
    }
    tree.fallen=true;lastX=Infinity;
    falling={plant:tree,started:performance.now(),axis:new B.Vector3(dir.z,0,-dir.x),angle:Math.PI/2-Math.atan(slope)-.04};
    return species[tree.kind]+' falling';
  }
  function animateTree(now:number){
    if(!falling) return false;
    const {plant,started,axis,angle}=falling;
    const progress=Math.min(1,(now-started)/1600);
    const local=B.Matrix.FromArray(plant.matrix);
    local.setTranslationFromFloats(0,0,0);
    const tipped=local.multiply(B.Matrix.RotationAxis(axis,angle*progress*progress));
    tipped.setTranslationFromFloats(plant.x,plant.y,plant.z);
    plant.pose=tipped;
    plant.mesh.thinInstanceSetMatrixAt(plant.slot,tipped,true);
    if(progress>=1){plant.mesh.thinInstanceRefreshBoundingInfo(true);falling=undefined;return "settled";}
    return true;
  }
  return {batches,season,tint,updateDetail,updateFall,counts,fellAhead,animateTree,plant,undoPlant,manualCount:()=>manual.length,
    generatedCounts:()=>counts.map((n,kind)=>n-manual.filter(p=>p.kind===kind).length),populate(model:WorldArrays,seed:number,stand:Stand){
    fall.stop();fall.reset();lastX=Infinity;populate(model,seed,stand);
    manual.forEach(attachPlanting);
    if(manual.length)species.forEach((_,i)=>uploadPlantings(i));
  }};
}
