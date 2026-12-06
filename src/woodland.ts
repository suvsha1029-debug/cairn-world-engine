import type {WorldArrays} from './world';
import {createPineCards} from './forest';

const B = BABYLON;
export const species = ['Scots pine', 'Silver birch', 'Norway spruce', 'Oak', 'Larch', 'Swiss stone pine'];
export type Season = 'summer' | 'autumn' | 'late';
type Plant = {kind:number; x:number; y:number; z:number; height:number; mesh:BABYLON.Mesh; slot:number; matrix:Float32Array; fallen:boolean};

function randomAt(x:number,z:number,seed:number) {
  let h=Math.imul(Math.round(x*37),73856093)^Math.imul(Math.round(z*37),19349663)^seed;
  h=Math.imul(h^(h>>>16),0x7feb352d);
  return ((h^(h>>>15))>>>0)/4294967296;
}

function textureSettings(texture:BABYLON.BaseTexture) {
  texture.hasAlpha=true;
  texture.wrapU=texture.wrapV=B.Texture.CLAMP_ADDRESSMODE;
}

// Build seasonal mipmapped textures once on demand. The mask follows foliage colour
// so the birch's white bark and the oak's trunk stay visible as their leaves thin.
function seasonalSheet(scene:BABYLON.Scene, image:HTMLImageElement, season:Season) {
  const w=1024, h=1024;
  const texture=new B.DynamicTexture('Woodland '+season,{width:w,height:h},scene,true,B.Texture.TRILINEAR_SAMPLINGMODE);
  const ctx=texture.getContext();
  ctx.drawImage(image,0,0,w,h);
  const pixels=ctx.getImageData(0,0,w,h), data=pixels.data;
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const i=(y*w+x)*4;
    if(!data[i+3] || (x>=w/2 && y<h/2)) continue;
    const r=data[i],g=data[i+1],b=data[i+2];
    const foliage=Math.min(1,Math.max(0,(g-b-5)/24))*Math.min(1,Math.max(0,(g-r+15)/18));
    if(!foliage) continue;
    const oak=y>=h/2 && x<w/2, larch=y>=h/2 && !oak;
    const lum=.28*r+.58*g+.14*b;
    const amount=foliage*(season==='late'?1:.89);
    data[i]=r+(lum*(oak?1.52:1.7)-r)*amount;
    data[i+1]=g+(lum*(oak?.85:larch?1.16:1.34)-g)*amount;
    data[i+2]=b+(lum*(oak?.42:.31)-b)*amount;
    if(season==='late'){
      const cluster=randomAt(Math.floor(x/4),Math.floor(y/4),41);
      if(cluster<foliage*(oak?.69:.89)) data[i+3]=0;
    }
  }
  ctx.putImageData(pixels,0,0);
  textureSettings(texture);
  texture.update(true);
  return texture;
}

export async function createWoodland(scene:BABYLON.Scene, ground:(x:number,z:number)=>number) {
  const image=new Image();
  image.src='./forest/woodland.png';
  await image.decode();
  const summer=new B.Texture(image.src,scene);
  textureSettings(summer);
  const sheets=new Map<Season,BABYLON.BaseTexture>([['summer',summer]]);
  const pine=createPineCards(scene);
  const templates=[pine];
  const materials=[pine.material as BABYLON.StandardMaterial];
  for(let kind=1;kind<=4;kind++){
    const m=pine.clone(species[kind]+' cards');
    m.makeGeometryUnique();
    const material=materials[0].clone(species[kind]+' foliage');
    material.diffuseTexture=summer;
    const uv=Float32Array.from(m.getVerticesData(B.VertexBuffer.UVKind)!);
    const col=(kind-1)%2, row=Math.floor((kind-1)/2);
    for(let i=0;i<uv.length;i+=2){
      uv[i]=col*.5+.002+uv[i]*.496;
      uv[i+1]=(1-row)*.5+.002+uv[i+1]*.496;
    }
    m.setVerticesData(B.VertexBuffer.UVKind,uv);
    m.material=material;
    m.setEnabled(false);
    materials.push(material);templates.push(m);
  }
  const stone=pine.clone('Swiss stone pine cards');
  const stoneMaterial=materials[0].clone('stone pine needles');
  const stoneTexture=new B.Texture('./forest/stone-pine.png',scene);
  textureSettings(stoneTexture);
  stoneMaterial.diffuseTexture=stoneTexture;stone.material=stoneMaterial;stone.setEnabled(false);
  templates.push(stone);materials.push(stoneMaterial);
  const batches:BABYLON.Mesh[]=[];
  for(let region=0;region<4;region++) for(const template of templates){
    const mesh=template.clone(template.name+' '+region);
    mesh.makeGeometryUnique();
    mesh.isPickable=false; mesh.receiveShadows=true;
    batches.push(mesh);
  }
  let plants:Plant[]=[], deciduous:Plant[]=[];
  let falling:{plant:Plant; started:number; axis:BABYLON.Vector3; angle:number} | undefined;
  const counts=species.map(()=>0);
  function populate(model:WorldArrays,seed:number,mixed:boolean) {
    const buffers=batches.map(()=>({matrices:[] as number[],colors:[] as number[]}));
    plants=[]; deciduous=[]; falling=undefined; counts.fill(0);
    for(let i=0;i<model.count;i++){
      const j=i*16,matrix=model.trees.slice(j,j+16),x=matrix[12],z=matrix[14];
      const sample=mixed?randomAt(x,z,seed):0;
      const kind=sample<.34?0:sample<.54?1:sample<.74?2:sample<.82?3:sample<.94?4:5;
      const region=(x>=0?1:0)+(z>=0?2:0);
      const target=buffers[region*species.length+kind];
      const heightScale=[1,.91,1.10,.80,1.04,.77][kind];
      matrix[5]*=heightScale;
      if(kind){
        const widthScale=heightScale*(kind===5?1.12:1/.66);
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
  function season(value:Season){
    let texture=sheets.get(value);
    if(!texture){texture=seasonalSheet(scene,image,value);sheets.set(value,texture);}
    for(const material of materials.slice(1,5)) material.diffuseTexture=texture as BABYLON.Texture;
  }
  function tint(value:number){
    for(const i of [0,2,4,5]){
      materials[i].diffuseColor.set(.68+.36*value,.81+.33*value,.63+.16*value);
      materials[i].emissiveColor.set(.024*value,.047*value,.013*value);
    }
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
    plant.mesh.thinInstanceSetMatrixAt(plant.slot,tipped,true);
    if(progress>=1){plant.mesh.thinInstanceRefreshBoundingInfo(true);falling=undefined;return "settled";}
    return true;
  }
  return {batches,season,tint,updateFall,counts,fellAhead,animateTree,populate(model:WorldArrays,seed:number,mixed:boolean){
    fall.stop();fall.reset();lastX=Infinity;populate(model,seed,mixed);
  }};
}
