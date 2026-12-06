const B = BABYLON;
const spacing = .85;
const chunkCells = 6;
const radiusCells = 32;

// Rebuild only when crossing a chunk. World-cell hashes keep overlapping tufts stationary.
function randomForCell(x: number, z: number, seed: number) {
  let state = (Math.imul(x, 73856093) ^ Math.imul(z, 19349663) ^ seed) >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function createGrass(scene: BABYLON.Scene, ground: (x:number,z:number)=>number) {
  const mesh = new B.Mesh('nearby grass', scene);
  mesh.isPickable = false;
  const shader = new B.ShaderMaterial('wind through grass', scene, {
    vertexSource: `precision highp float;
      attribute vec3 position;
      attribute vec4 color;
      attribute vec2 uv;
      uniform mat4 viewProjection;
      #include<instancesDeclaration>
      uniform vec3 eye;
      uniform float time;
      uniform float painterly;
      uniform float autumn;
      varying vec3 bladeColor;
      void main(){
        #include<instancesVertex>
        vec3 p=(finalWorld*vec4(position,1.0)).xyz;
        float edge=1.0-smoothstep(18.0,26.0,distance(p.xz,eye.xz));
        float wave=sin(time*1.35+p.x*.26+p.z*.14);
        float ripple=sin(time*2.9+p.z*.83+p.x*.41);
        float gust=wave+.28*ripple;
        p.y-=uv.y*length(finalWorld[1].xyz)*(1.0-edge);
        p.x+=gust*(.05+.055*painterly)*uv.x*uv.x*edge;
        p.z+=gust*.035*uv.x*edge;
        float tint=fract(sin(dot(finalWorld[3].xz,vec2(12.89,4.73)))*472.3);
        vec3 natural=color.rgb*mix(.78,1.22,uv.x)*mix(.84,1.13,tint);
        float lightBand=.58*uv.x+.24*(.5+.5*wave)+.18*tint;
        vec3 base=mix(vec3(.16,.32,.17),vec3(.30,.33,.16),autumn);
        vec3 mid=mix(vec3(.36,.56,.22),vec3(.55,.51,.24),autumn);
        vec3 tip=mix(vec3(.69,.78,.36),vec3(.80,.69,.34),autumn);
        vec3 painted=mix(base,mid,smoothstep(.26,.42,lightBand));
        painted=mix(painted,tip,smoothstep(.69,.81,lightBand));
        bladeColor=mix(natural,painted,painterly);
        gl_Position=viewProjection*vec4(p,1.0);
      }`,
    fragmentSource: `precision mediump float;
      varying vec3 bladeColor;
      uniform float sunlight;
      void main(){gl_FragColor=vec4(bladeColor*sunlight,1.0);}`
  }, {attributes:['position','color','uv'],uniforms:['world','viewProjection','eye','time','sunlight','painterly','autumn']});
  shader.backFaceCulling = false;
  mesh.material = shader;
  let lastX = Infinity, lastZ = Infinity, lastSeed = -1;
  // One small tuft geometry is instanced across the visible patch.
  const positions: number[] = [], colors: number[] = [], uvs: number[] = [], indices: number[] = [];
  const blades=randomForCell(0,0,1234);
  for (let i=0;i<22;i++) {
    const angle=blades()*Math.PI*2;
    const radius=Math.sqrt(blades())*.50, x=Math.cos(angle)*radius, z=Math.sin(angle)*radius;
    const width=.012+blades()*.023, height=.18+blades()*.31, lean=.10+blades()*.22;
    const wx=-Math.sin(angle)*width, wz=Math.cos(angle)*width;
    const tx=Math.cos(angle)*lean, tz=Math.sin(angle)*lean;
    const j=positions.length/3;
    positions.push(x-wx,0,z-wz, x+wx,0,z+wz, x+tx*.3+wx*.5,height*.62,z+tz*.3+wz*.5,
                   x+tx*.3-wx*.5,height*.62,z+tz*.3-wz*.5, x+tx,height,z+tz);
    const tint=blades();
    for(let k=0;k<5;k++) colors.push(.29+tint*.12,.39+tint*.13,.13+tint*.06,1);
    uvs.push(0,0,0,0,.62,height*.62,.62,height*.62,1,height);
    indices.push(j,j+1,j+2,j,j+2,j+3,j+3,j+2,j+4);
  }
  const data=new B.VertexData();
  Object.assign(data,{positions,colors,uvs,indices});
  data.applyToMesh(mesh);
  const matrices=new Float32Array((radiusCells*2+1)**2*16);
  function rebuild(cellX: number, cellZ: number, seed: number) {
    let count=0;
    for(let z=cellZ-radiusCells;z<=cellZ+radiusCells;z++) {
      for(let x=cellX-radiusCells;x<=cellX+radiusCells;x++) {
        const random=randomForCell(x,z,seed);
        const cx=(x+random())*spacing,cz=(z+random())*spacing;
        if(Math.abs(cx)>255 || Math.abs(cz)>255) continue;
        const cy=ground(cx,cz),dx=ground(cx+.5,cz)-cy,dz=ground(cx,cz+.5)-cy;
        if(dx*dx+dz*dz>.13 || random()<.09) continue;
        const angle=random()*Math.PI*2, scale=.65+random()*.84;
        const c=Math.cos(angle)*scale,s=Math.sin(angle)*scale,j=count++*16;
        matrices[j]=c; matrices[j+1]=2*(dx*c-dz*s); matrices[j+2]=-s;
        matrices[j+5]=scale; matrices[j+8]=s; matrices[j+9]=2*(dx*s+dz*c); matrices[j+10]=c;
        matrices[j+12]=cx; matrices[j+13]=cy-.012; matrices[j+14]=cz; matrices[j+15]=1;
      }
    }
    mesh.thinInstanceSetBuffer('matrix',matrices,16,false);
    mesh.thinInstanceCount=count;
    mesh.thinInstanceRefreshBoundingInfo(true);
  }
  return {
    invalidate(){lastX=Infinity;},
    update(eye: BABYLON.Vector3, seed: number, time: number, enabled: boolean, sunlight: number, painterly:number, autumn:boolean) {
      const visible=enabled && eye.y-ground(eye.x,eye.z)<32;
      mesh.setEnabled(visible);
      if (!visible) return;
      const ix=Math.round(eye.x/(spacing*chunkCells))*chunkCells;
      const iz=Math.round(eye.z/(spacing*chunkCells))*chunkCells;
      if (ix!==lastX || iz!==lastZ || seed!==lastSeed) {
        rebuild(ix,iz,seed);
        lastX=ix; lastZ=iz; lastSeed=seed;
      }
      shader.setVector3('eye',eye);
      shader.setFloat('time',time);
      shader.setFloat('sunlight',sunlight);
      shader.setFloat('painterly',painterly);
      shader.setFloat('autumn',autumn?1:0);
    }
  };
}
