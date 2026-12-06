export type WorldSettings={seed:number;elevation:number;roughness:number;density:number;treeHeight:number};
export interface WorldArrays { positions:Float32Array; normals:Float32Array; colours:Float32Array; indices:Uint16Array; trees:Float32Array; ends:Uint32Array; count:number; generationMs:number }
type Kernel={memory:WebAssembly.Memory;_initialize?:()=>void;generate:(seed:number,height:number,rough:number,count:number,treeHeight:number)=>number;grid_size:()=>number;ground_y:(x:number,z:number)=>number} & Record<'position_data'|'normal_data'|'colour_data'|'index_data'|'tree_data'|'tree_ends',()=>number>;
export async function loadWorld(){
 const response=await fetch('./world.wasm');if(!response.ok)throw Error('Could not load world.wasm');
 const {instance}=await WebAssembly.instantiate(await response.arrayBuffer(),{wasi_snapshot_preview1:{proc_exit:(n:number)=>{throw Error('Wasm exit '+n)}}});
 const k=instance.exports as unknown as Kernel;k._initialize?.();
 const n=k.grid_size(),mem=k.memory.buffer, float=(ptr:number,count:number)=>new Float32Array(mem,ptr,count);
 const positions=float(k.position_data(),n*n*3),normals=float(k.normal_data(),n*n*3),colours=float(k.colour_data(),n*n*4);
 const indices=new Uint16Array(mem,k.index_data(),(n-1)*(n-1)*6),ends=new Uint32Array(mem,k.tree_ends(),16);
 return {ground:k.ground_y,generate(s:WorldSettings):WorldArrays{
   const t=performance.now(),count=k.generate(s.seed>>>0,s.elevation,s.roughness,s.density,s.treeHeight),generationMs=performance.now()-t;
   return {positions,normals,colours,indices,ends,trees:float(k.tree_data(),16*count),count,generationMs};
 }};
}
