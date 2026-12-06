import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
const load=async name=>(await WebAssembly.instantiate(await readFile(new URL('../public/'+name+'.wasm',import.meta.url)),{wasi_snapshot_preview1:{proc_exit:(n)=>{throw Error(String(n))}}})).instance.exports;
const probe=await load('probe');assert.equal(probe.probe(731,1000000)>>>0,2707602198);
const k=await load('world');k._initialize?.();
const view=(p,n)=>new Float32Array(k.memory.buffer,p,n),n=k.grid_size();
function run(seed,count){
 const placed=k.generate(seed,108,.55,count,9);assert.equal(placed,count);
 const positions=view(k.position_data(),n*n*3),normals=view(k.normal_data(),n*n*3),trees=view(k.tree_data(),count*16);
 for(let i=0;i<placed;i++){const m=trees.subarray(16*i,16*i+16);assert(Math.abs(k.ground_y(m[12],m[14])-m[13])<.002);assert(m[5]>0&&m[15]===1);}
 assert(Math.abs(Math.hypot(...normals.subarray(210,213))-1)<1e-5);
 const hash=createHash('sha256');for(const v of [positions,normals,trees])hash.update(new Uint8Array(v.buffer,v.byteOffset,v.byteLength));
 return hash.digest('hex');
}
const a=run(731,100);assert.equal(a,run(731,100));assert.notEqual(a,run(1506,100));run(731,0);run(731,5000);
console.log('C++ smoke, deterministic mesh/placement, normals, grounding, and 0–5000 instances passed.',a);
