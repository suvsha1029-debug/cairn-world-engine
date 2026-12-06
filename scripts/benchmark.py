"""Run on the local Windows host with Playwright and installed Chrome; run Vite first."""
from pathlib import Path
import json, math, time, statistics, sys
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
rows=[]
base=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:5176'
def pct(values,p):return sorted(values)[math.ceil(len(values)*p)-1]
with sync_playwright() as pw:
    for requested in ('webgpu','webgl2'):
        # Fresh process per backend, no GPU selection flags.
        browser=pw.chromium.launch(channel='chrome')
        page=browser.new_page(viewport={'width':1920,'height':1080},device_scale_factor=1)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m:errors.append(m.text[:300]) if (m.type=='error' or 'GPUValidationError' in m.text) and len(errors)<4 else None)
        try:
            page.goto(base+'/?bench=1&backend='+requested,timeout=90000)
            page.wait_for_function('!!window.cairn',timeout=90000)
            backend=page.evaluate('cairn.backend')
            if backend.lower().replace(' ','')!=requested:raise RuntimeError('Active backend '+backend+' differs from requested '+requested)
            for count in [100,500,1000,5000]:
                if count==5000 and any(r.get('fps',0)<45 or r.get('p95Ms',999)>33.4 or r.get('errors') for r in rows if r.get('requested')==requested):
                    rows.append(dict(requested=requested,trees=count,skipped='Earlier run below 45 FPS, p95 above 33.4 ms, or runtime error.'));break
                generation=page.evaluate('(n)=>cairn.regenerate(n)',count)
                page.evaluate('()=>cairn.ready()')
                page.wait_for_timeout(1500)
                sample=page.evaluate("""()=>new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('Timed out sampling frames')),12000);const deltas=[];let last=0,start=0,f=cairn.frame();
                function sample(t){const current=cairn.frame();if(current!==f){if(last)deltas.push(t-last);if(!start)start=t;last=t;f=current;}
                if(start&&t-start>=3500){clearTimeout(timeout);resolve(deltas);}else requestAnimationFrame(sample)}requestAnimationFrame(sample)})""")
                if len(sample)<2:raise RuntimeError('Insufficient rendered frames')
                stat=page.evaluate('cairn.stats()')
                assert stat['width']==1920 and stat['height']==1080 and stat['trees']==count
                row=dict(requested=requested,active=backend,trees=count,frames=len(sample),fps=round(1000/statistics.mean(sample),2),p50Ms=round(pct(sample,.50),2),p95Ms=round(pct(sample,.95),2),p99Ms=round(pct(sample,.99),2),generationMs=round(generation['ms'],2),memory=page.evaluate('cairn.memory()'),stats=stat,errors=errors[:])
                rows.append(row);print(json.dumps(row),flush=True)
                if errors or row['fps']<12:break
        except Exception as e:
            rows.append(dict(requested=requested,error=str(e),message=page.locator('#message').inner_text(timeout=2000),errors=errors))
            print(rows[-1],flush=True)
        finally:
            browser.close()
            (root/'benchmark.json').write_text(json.dumps(rows,indent=2))

