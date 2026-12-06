const B = BABYLON;
export const species = ['Scots pine', 'Silver birch', 'Norway spruce', 'Oak', 'Larch', 'Swiss stone pine'];
export type Season = 'summer' | 'autumn' | 'late';
type RGB = [number, number, number];
const green: RGB[] = [[.22,.40,.22],[.39,.57,.22],[.13,.32,.23],[.26,.46,.17],[.39,.59,.24],[.20,.39,.31]];
const autumn: RGB[] = [green[0],[.93,.68,.13],green[2],[.72,.36,.13],[.88,.58,.12],green[5]];
const bark: RGB[] = [[.43,.28,.18],[.82,.80,.72],[.34,.26,.19],[.36,.29,.22],[.46,.31,.20],[.39,.32,.24]];

// Normalized to a metre. Trunk, limbs and foliage all have depth in three axes.
export function createTreeModel(kind:number, scene:BABYLON.Scene) {
  const positions:number[]=[], colors:number[]=[], indices:number[]=[], sparse:number[]=[], foliage:number[]=[];
  const distant:number[]=[], distantSparse:number[]=[];
  let visibleAtDistance=true;
  let seed=(kind+1)*13579;
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const vec=(x:number,y:number,z:number)=>new B.Vector3(x,y,z);
  function vertex(p:BABYLON.Vector3, color:RGB, light:number, leaf=false){
    positions.push(p.x,p.y,p.z);
    colors.push(color[0]*light,color[1]*light,color[2]*light,1);
    foliage.push(leaf?light:0);
    return foliage.length-1;
  }
  function face(a:number,b:number,c:number,retain=true){
    indices.push(a,b,c);
    if(retain)sparse.push(a,b,c);
    if(visibleAtDistance){distant.push(a,b,c);if(retain)distantSparse.push(a,b,c);}
  }
  function limb(a:BABYLON.Vector3,b:BABYLON.Vector3,r1:number,r2:number,sides:number){
    const axis=b.subtract(a).normalize();
    const right=B.Vector3.Cross(axis,Math.abs(axis.y)>.90?B.Axis.X:B.Axis.Y).normalize();
    const front=B.Vector3.Cross(axis,right);
    const first=foliage.length;
    for(let ring=0;ring<2;ring++) for(let i=0;i<sides;i++){
      const angle=i*2*Math.PI/sides, radius=ring?r2:r1;
      const p=(ring?b:a).add(right.scale(Math.cos(angle)*radius)).add(front.scale(Math.sin(angle)*radius));
      vertex(p,bark[kind],.76+.24*rand());
    }
    for(let i=0;i<sides;i++){
      const a=first+i,b=first+(i+1)%sides;
      face(a,a+sides,b);face(b,a+sides,b+sides);
    }
  }
  // Closed, irregular radial clusters. Wide forked boughs carry broadleaf crowns;
  // evergreen boughs carry flattened, pointed sprays along their local direction.
  function cluster(center:BABYLON.Vector3, length:number, width:number, height:number, yaw:number){
    const broad=kind===1||kind===3;
    const palette=green[kind], tone=.78+.32*rand(), cy=Math.cos(yaw), sy=Math.sin(yaw);
    const point=(x:number,y:number,z:number)=>center.add(vec(cy*x-sy*z,y,sy*x+cy*z));
    function spray(root:BABYLON.Vector3,tip:BABYLON.Vector3,halfWidth:number,ridge:number){
      const axis=tip.subtract(root);
      const across=vec(-axis.z,0,axis.x).normalize().scale(halfWidth);
      const middle=root.add(axis.scale(.54)), keep=rand()<(kind===3?.24:.10);
      const shade=tone*(.82+.28*rand());
      const a=vertex(root,palette,shade*.73,true);
      const left=vertex(middle.add(across),palette,shade*.89,true);
      const right=vertex(middle.subtract(across),palette,shade*.94,true);
      const crest=vertex(middle.add(vec(0,ridge,0)),palette,shade*1.14,true);
      const end=vertex(tip,palette,shade*1.03,true);
      const underside=vertex(middle.subtract(vec(0,ridge*.42,0)),palette,shade*.75,true);
      face(a,left,crest,keep);face(a,crest,right,keep);face(left,end,crest,keep);face(crest,end,right,keep);
      face(a,underside,left,keep);face(a,right,underside,keep);face(left,underside,end,keep);face(underside,right,end,keep);
    }
    if(broad){
      // Leaves fan out along several short twigs in an airy, asymmetric crown.
      for(let twig=0;twig<5;twig++){
        const a=twig*2.40+rand()*.55, dx=Math.cos(a), dz=Math.sin(a);
        const y=(rand()-.36)*height;
        for(let n=0;n<4;n++){
          visibleAtDistance=n%2===twig%2;
          const f=.24+.18*n,side=n%2?1:-1;
          const start=point(dx*f*length,y*f,dz*f*width);
          const end=point(dx*(f+.39)*length-dz*.38*side*length,
            y*f+height*(kind===1?-.30:.15)+(rand()-.5)*height*.42,
            dz*(f+.39)*width+dx*.38*side*width);
          spray(start,end,width*(.22+.12*rand()),height*.10);
        }
      }
    }else{
      // A central needle spray and paired lateral fans give each bough a feathered outline.
      spray(point(-length*.91,0,0),point(length,height*.31,0),width*.32,height*.34);
      for(let n=0;n<5;n++){
        const f=n/5;
        for(const sign of [-1,1]){
          visibleAtDistance=n%2===0;
          const x=(-.97+1.54*f)*length, span=width*(1.23-.64*f)*(.78+.38*rand());
          const start=point(x,-height*.14,sign*.04*width);
          const end=point(x+length*(.46+.22*rand()),height*(kind===2?-.39:.28)+.014*(rand()-.5),sign*span);
          spray(start,end,width*(.24+.05*rand()),height*.34);
        }
      }
    }
    visibleAtDistance=true;
  }
  const broad=kind===1||kind===3, oak=kind===3, spruce=kind===2, larch=kind===4;
  const stone=kind===5;
  const base=vec(0,0,0), mid=vec(.008,.42,-.008), upper=vec(-.013,.78,.014), tip=vec(.003,.98,-.002);
  const girth=oak?.036:kind===1?.014:.023;
  limb(base,mid,girth,girth*.70,8);limb(mid,upper,girth*.70,girth*.34,7);limb(upper,tip,girth*.34,.002,5);
  if(broad){
    const limbs=oak?14:15;
    for(let i=0;i<limbs;i++){
      const t=i/(limbs-1), y=(oak?.27:.37)+t*.48+(rand()-.5)*.035;
      const yaw=i*2.40+.4*rand(),dx=Math.cos(yaw),dz=Math.sin(yaw);
      const spread=(oak?.33:.19)*(.54+.46*Math.sin(Math.PI*(.17+.75*t)))*(1-.28*t);
      const from=vec(0,y,0), elbow=vec(dx*spread*.43,y+.08,dz*spread*.43);
      limb(from,elbow,girth*(.43-.15*t),.005,5);
      for(const fork of [-1,1]){
        const a=yaw+fork*(.20+.35*rand()),r=spread*(.80+.24*rand());
        const end=vec(Math.cos(a)*r,y+.15+.06*rand(),Math.sin(a)*r);
        limb(elbow,end,.006,.0018,4);
        cluster(end,oak?.125:.081,oak?.105:.069,oak?.16:.20,a);
      }
    }
    cluster(tip,.083,.073,.11,.8);
  }else{
    const tiers=spruce?9:larch?8:7;
    const bottom=spruce?.09:larch?.18:stone?.23:.40;
    for(let tier=0;tier<tiers;tier++){
      const t=tier/tiers,y=bottom+t*(1-bottom)+(rand()-.5)*.025;
      const radius=(spruce?.25:larch?.23:stone?.29:.30)*(spruce||larch?(1-.90*t):(.68+.34*Math.sin(t*Math.PI))*(1-.62*t));
      const arms=spruce?7:5;
      for(let j=0;j<arms;j++){
        const yaw=(j+.32*rand())*Math.PI*2/arms+tier*2.4, r=radius*(.77+.32*rand());
        const dx=Math.cos(yaw),dz=Math.sin(yaw);
        const end=vec(dx*r,y+(spruce?-.026:.044)+.022*rand(),dz*r);
        limb(vec(0,y,0),end,.008*(1-.65*t),.0015,4);
        cluster(vec(dx*r*.72,end.y+.012,dz*r*.72),r*.47,r*(spruce?.44:.34),spruce?.079:stone?.12:.074,yaw);
      }
    }
    cluster(tip,.046,.043,.11,.6);
  }
  const normals:number[]=[];
  B.VertexData.ComputeNormals(positions,indices,normals);
  const data=new B.VertexData();Object.assign(data,{positions,normals,colors,indices});
  const material=new B.StandardMaterial(species[kind],scene);
  material.specularColor=B.Color3.Black();material.backFaceCulling=false;
  let active:Season='summer';
  const meshes:BABYLON.Mesh[]=[];
  const farMeshes=new Set<BABYLON.Mesh>();
  function topology(mesh:BABYLON.Mesh,season:Season){
    const thin=season==='late' && (broad||larch);
    return farMeshes.has(mesh)?(thin?distantSparse:distant):(thin?sparse:indices);
  }
  return {
    batch(name:string){
      const mesh=new B.Mesh(name,scene);
      data.applyToMesh(mesh,true);mesh.material=material;
      mesh.receiveShadows=true;mesh.isPickable=false;mesh.setEnabled(false);meshes.push(mesh);
      return mesh;
    },
    detail(mesh:BABYLON.Mesh,far:boolean){
      if(far===farMeshes.has(mesh))return;
      if(far)farMeshes.add(mesh);else farMeshes.delete(mesh);
      mesh.setIndices(topology(mesh,active));
    },
    appearance(season:Season,tint:number){
      const palette=season==='summer'?green[kind]:autumn[kind];
      const needle=kind!==1 && kind!==3;
      const shaded=new Float32Array(colors);
      for(let i=0;i<foliage.length;i++)if(foliage[i]){
        for(let c=0;c<3;c++)shaded[4*i+c]=palette[c]*foliage[i]*(needle?.74+.40*tint:1);
      }
      for(const mesh of meshes){
        mesh.updateVerticesData(B.VertexBuffer.ColorKind,shaded);
        if((active==='late')!==(season==='late') && (broad||larch))mesh.setIndices(topology(mesh,season));
      }
      active=season;
    }
  };
}
