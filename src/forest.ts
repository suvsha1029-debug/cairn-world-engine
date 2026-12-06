import type {WorldArrays} from './world';
const B = BABYLON;

export function forestFloor(scene: BABYLON.Scene, mesh: BABYLON.Mesh, positions: Float32Array) {
  const uv = new Float32Array(positions.length / 3 * 2);
  for (let i = 0; i < positions.length / 3; i++) {
    uv[i * 2] = positions[i * 3] / 2.8;
    uv[i * 2 + 1] = positions[i * 3 + 2] / 2.8;
  }
  mesh.setVerticesData(B.VertexBuffer.UVKind, uv);
  const soil = new B.StandardMaterial('pine litter and moss', scene);
  soil.diffuseTexture = new B.Texture('./forest/floor-color.jpg', scene);
  soil.diffuseTexture.anisotropicFilteringLevel = 8;
  soil.bumpTexture = new B.Texture('./forest/floor-normal.jpg', scene);
  soil.bumpTexture.level = 0.42;
  soil.specularColor = B.Color3.Black();
  soil.backFaceCulling = false;
  mesh.material = soil;
  return soil;
}

export function blueSky(scene: BABYLON.Scene, dome: BABYLON.Mesh) {
  const sky = new B.ShaderMaterial('clear summer sky', scene, {
    vertexSource: `precision highp float;
      attribute vec3 position;
      uniform mat4 worldViewProjection;
      varying vec3 ray;
      void main(){ ray=position; gl_Position=worldViewProjection*vec4(position,1.0); }`,
    fragmentSource: `precision highp float;
      varying vec3 ray;
      uniform vec3 towardSun;
      uniform float blue;
      void main(){
        vec3 direction=normalize(ray);
        float height=max(direction.y,0.0);
        vec3 horizon=mix(vec3(.68,.85,.99),vec3(.37,.70,.94),blue);
        vec3 midday=mix(vec3(.35,.68,.93),vec3(.035,.30,.79),blue);
        vec3 sky=mix(horizon,midday,smoothstep(0.0,.48,height));
        sky=mix(sky,mix(vec3(.21,.54,.87),vec3(.02,.16,.53),blue),smoothstep(.32,1.0,height));
        float alignment=max(dot(direction,towardSun),0.0);
        sky+=vec3(.17,.14,.075)*pow(alignment,24.0);
        sky=mix(sky,vec3(1.0,.97,.83),smoothstep(.99992,.99998,alignment));
        gl_FragColor=vec4(sky,1.0);
      }`
  }, {attributes:['position'], uniforms:['worldViewProjection','towardSun','blue']});
  sky.backFaceCulling = false;
  sky.disableDepthWrite = true;
  dome.material = sky;
  return sky;
}

export function canopyFloorColors(model: WorldArrays) {
  const colors = model.colours.slice();
  const side = Math.sqrt(colors.length/4);
  const step = 512/(side-1);
  const shade = new Float32Array(side*side);
  for(let i=0;i<model.count;i++){
    const x=model.trees[16*i+12], z=model.trees[16*i+14], radius=model.trees[16*i+5]*.46;
    const cx=(x+256)/step, cz=(z+256)/step, r=radius/step;
    for(let row=Math.max(0,Math.floor(cz-r));row<=Math.min(side-1,cz+r);row++){
      for(let col=Math.max(0,Math.floor(cx-r));col<=Math.min(side-1,cx+r);col++){
        const f=Math.max(0,1-((col-cx)**2+(row-cz)**2)/(r*r));
        const idx=row*side+col;
        shade[idx]=Math.max(shade[idx],f*f);
      }
    }
  }
  for(let i=0;i<shade.length;i++){
    const j=4*i, under=shade[i];
    colors[j]=(.51+colors[j]*.90)*(1-.56*under);
    colors[j+1]=(.45+colors[j+1])*(1-.72*under);
    colors[j+2]=(.48+colors[j+2]*.83)*(1-.69*under);
  }
  return colors;
}
