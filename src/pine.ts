// One branched conifer template, shared by spatial batches of thin instances.
const B=BABYLON;
export function conifer(scene:BABYLON.Scene){
 const p:number[]=[],idx:number[]=[],c:number[]=[];
 function vertex(x:number,y:number,z:number,r:number,g:number,b:number){p.push(x,y,z);c.push(r,g,b,1);return p.length/3-1;}
 for(let j=0;j<7;j++){
  const a=j*Math.PI*2/7,b=(j+1)*Math.PI*2/7;
  const A=vertex(.021*Math.cos(a),0,.021*Math.sin(a),.26,.18,.12);
  vertex(.021*Math.cos(b),0,.021*Math.sin(b),.31,.23,.16);vertex(.004*Math.cos(b),.94,.004*Math.sin(b),.38,.28,.16);vertex(.004*Math.cos(a),.94,.004*Math.sin(a),.35,.25,.15);
  idx.push(A,A+2,A+1,A,A+3,A+2);
 }
 for(let tier=0;tier<8;tier++){
  const t=tier/8,base=.14+.84*t,limbs=7+(tier%2);
  for(let i=0;i<limbs;i++){
   const a=i*2*Math.PI/limbs+tier*2.401,rad=(.21*(1-t)+.033)*(1+.16*Math.sin(3*a+tier));
   const x=Math.cos(a),z=Math.sin(a),side=rad*.42,shade=.80+.15*Math.cos(a)+.16*t;
   const v=(d:number,y:number,w:number,k:number)=>vertex(x*d-z*w,y,z*d+x*w,.14*k*shade,.31*k*shade,.228*k*shade);
   const root=v(0,base+.105,0,1.02),left=v(rad*.63,base-.005,-side,.83),
     middle=v(rad*.64,base+.045,0,1.16),right=v(rad*.59,base-.016,side,.75),tip=v(rad,base-.043,0,.88);
   idx.push(root,middle,left,root,right,middle,left,middle,tip,middle,right,tip);
   // Smaller sprays leave an irregular silhouette between adjacent branches.
   for(const sign of [-1,1]){
    const branch=v(rad*.87,base-.035,sign*side*.94,.91);
    idx.push(middle,branch,sign>0?right:left);
   }
  }
 }
 const mesh=new B.Mesh('pine-template',scene),n:number[]=[];B.VertexData.ComputeNormals(p,idx,n);
 const data=new B.VertexData();data.positions=p;data.indices=idx;data.normals=n;data.colors=c;data.applyToMesh(mesh);
 const mat=new B.StandardMaterial('evergreen',scene);mat.specularColor=B.Color3.Black();mat.backFaceCulling=false;mat.twoSidedLighting=true;mesh.material=mat;
 mesh.setEnabled(false);return mesh;
}
