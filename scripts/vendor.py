"""Fetch the pinned browser distribution instead of installing the full Babylon source tree."""
from pathlib import Path
from urllib.request import urlopen
from concurrent.futures import ThreadPoolExecutor
import hashlib,json
root=Path(__file__).resolve().parents[1]
base='https://cdn.jsdelivr.net/npm/babylonjs@8.30.0/'
files={'public/vendor/babylon.js':base+'babylon.js','types/babylon.d.ts':base+'babylon.d.ts','public/vendor/Babylon-LICENSE.md':base+'license.md'}
for component in ('glslang','twgsl'):
    for ext in ('js','wasm'):
        name=component+'.'+ext
        files['public/vendor/'+name]='https://cdn.babylonjs.com/'+component+'/'+name
manifest=root/'scripts/vendor-sha256.json'
expected=json.loads(manifest.read_text()) if manifest.exists() else {}
def get(entry):
    key,url=entry
    path=root/key
    data=path.read_bytes() if path.exists() else urlopen(url,timeout=90).read()
    digest=hashlib.sha256(data).hexdigest()
    if expected and expected.get(key)!=digest:raise ValueError('Unexpected content: '+key)
    if key.endswith('.wasm') and data[:4]!=b'\0asm':raise ValueError(key)
    if key.endswith(('.js','.ts')) and data.lstrip().startswith(b'<'):raise ValueError(key)
    path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(data)
    print(key,len(data),flush=True)
    return key,digest
with ThreadPoolExecutor(3) as ex: found=dict(ex.map(get,files.items()))
if not expected:manifest.write_text(json.dumps(found,indent=2)+'\n')

