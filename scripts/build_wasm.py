import os,shutil,subprocess
from pathlib import Path
root=Path(__file__).resolve().parents[1]
sdk=Path(os.environ.get('EMSDK',Path(os.environ.get('LOCALAPPDATA',''))/'world-engine-tools/emsdk'))
compiler=shutil.which('em++') or str(sdk/'upstream/emscripten'/('em++.bat' if os.name=='nt' else 'em++'))
if not Path(compiler).is_file():raise SystemExit('Activate Emscripten 4.0.20 or set EMSDK to the portable SDK directory.')
env={**os.environ,'EMCC_CORES':'2','BINARYEN_CORES':'2'}
for name,exports in [('probe',['probe']),('world','generate grid_size position_data normal_data colour_data index_data tree_data tree_ends ground_y'.split())]:
    subprocess.run([compiler,'-std=c++20','-O3','-fno-exceptions','-fno-rtti','-ffp-contract=off','--no-entry','-sFILESYSTEM=0','-sINITIAL_MEMORY=8388608','-sSTACK_SIZE=65536','-sMALLOC=none',*[f'-Wl,--export={fn}' for fn in exports],str(root/'native'/(name+'.cpp')),'-o',str(root/'public'/(name+'.wasm'))],env=env,check=True)

