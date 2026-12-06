const out=document.querySelector('#results'),btn=document.querySelector('#run');
async function check(){
 const result={agent:navigator.userAgent,logicalProcessors:navigator.hardwareConcurrency,secure:isSecureContext};
 const gl=document.createElement('canvas').getContext('webgl2');
 if(gl){const ext=gl.getExtension('WEBGL_debug_renderer_info');result.webgl2={renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),maxTexture:gl.getParameter(gl.MAX_TEXTURE_SIZE)};gl.getExtension('WEBGL_lose_context')?.loseContext();}
 try{
  const {instance:{exports:e}}=await WebAssembly.instantiate(await(await fetch('./probe.wasm')).arrayBuffer());
  const fn=(x,n)=>{for(let i=0;i<n;i++){x^=x>>>15;x=Math.imul(x,0x2c1b3c6d);x^=x>>>12;x=Math.imul(x,0x297a2d39);}return x>>>0;};
  const timed=f=>{f(731,10000);const runs=[];let value;for(let i=0;i<5;i++){const t=performance.now();value=f(731,1000000)>>>0;runs.push(performance.now()-t);}return {medianMs:runs.sort((a,b)=>a-b)[2],checksum:value};};
  result.cpuJS=timed(fn);result.wasm=timed(e.probe);result.equal=result.wasm.checksum===result.cpuJS.checksum;
  const head=[0,97,115,109,1,0,0,0,1,5,1,96,0,1,127,3,2,1,0,7,5,1,1,102,0,0];
  const code=[0,253,12,42,...Array(15).fill(0),253,27,0,11];
  result.simd=(await WebAssembly.instantiate(Uint8Array.from([...head,10,code.length+2,1,code.length,...code]))).instance.exports.f()===42;
 }catch(e){result.wasmError=String(e);}
 try{
  const a=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});
  if(!a)throw Error('No WebGPU adapter');
  const d=await a.requestDevice(),info=a.info||{};
  result.webgpu={vendor:info.vendor,architecture:info.architecture,description:info.description,device:true,fallback:info.isFallbackAdapter};
  const buffer=d.createBuffer({size:4096,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC});
  const read=d.createBuffer({size:4096,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
  const module=d.createShaderModule({code:'@group(0) @binding(0) var<storage,read_write> data:array<u32>; @compute @workgroup_size(64) fn main(@builtin(global_invocation_id) p:vec3u){var x=p.x+1u;for(var i=0u;i<256u;i++){x=(x^(x>>13u))*1664525u+1013904223u;}data[p.x]=x;}'});
  const pipeline=await d.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'main'}});
  const group=d.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer}}]});
  const run=async()=>{const e=d.createCommandEncoder(),p=e.beginComputePass();p.setPipeline(pipeline);p.setBindGroup(0,group);p.dispatchWorkgroups(16);p.end();e.copyBufferToBuffer(buffer,0,read,0,4096);const t=performance.now();d.queue.submit([e.finish()]);await read.mapAsync(GPUMapMode.READ);const ms=performance.now()-t;result.webgpu.firstWord=new Uint32Array(read.getMappedRange())[0];read.unmap();return ms;};
  await run();result.webgpu.submitToReadbackMs=await run();buffer.destroy();read.destroy();d.destroy();
 }catch(e){result.webgpuError=String(e);}
 return result;
}
btn.onclick=async()=>{btn.disabled=true;out.textContent='Running…';try{const r=await check();out.textContent=JSON.stringify(r,null,2);out.dataset.done='1';}finally{btn.disabled=false;}};

