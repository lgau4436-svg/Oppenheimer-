# KHR_materials_pbrSpecularGlossiness → pbrMetallicRoughness (three.js не читает spec-gloss): 
# diffuseFactor/diffuseTexture → baseColor, glossiness → roughness = 1 − g, metallic = 0.
# Использование: python3 tools/glb_specgloss.py in.glb out.glb   (BIN-чанк не трогается)
import json, struct, sys
src, dst = sys.argv[1], sys.argv[2]
d = open(src, 'rb').read()
jl = struct.unpack_from('<I', d, 12)[0]
js = json.loads(d[20:20 + jl])
pj = (jl + 3) & ~3
bin_hdr = 20 + pj
bin_len, bin_type = struct.unpack_from('<II', d, bin_hdr)
assert bin_type == 0x004E4942, 'second chunk must be BIN'
bin_data = d[bin_hdr + 8: bin_hdr + 8 + bin_len]
EXT = 'KHR_materials_pbrSpecularGlossiness'
n = 0
for m in js['materials']:
    exts = m.get('extensions') or {}
    sg = exts.pop(EXT, None)
    if sg is None: continue
    n += 1
    pbr = {'metallicFactor': 0.0, 'roughnessFactor': round(max(0.05, 1.0 - float(sg.get('glossinessFactor', 0.5))), 4)}
    if 'diffuseFactor' in sg: pbr['baseColorFactor'] = sg['diffuseFactor']
    if 'diffuseTexture' in sg: pbr['baseColorTexture'] = sg['diffuseTexture']
    m['pbrMetallicRoughness'] = pbr
    if not exts: m.pop('extensions', None)
for key in ('extensionsUsed', 'extensionsRequired'):
    if key in js:
        js[key] = [e for e in js[key] if e != EXT]
        if not js[key]: del js[key]
out = json.dumps(js, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
out += b' ' * ((-len(out)) % 4)
glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(out) + 8 + len(bin_data))
glb += struct.pack('<II', len(out), 0x4E4F534A) + out
glb += struct.pack('<II', len(bin_data), 0x004E4942) + bin_data
open(dst, 'wb').write(glb)
print(f'converted {n} materials; {len(glb)/1e6:.1f} MB')
for m in js['materials']:
    print(' ', m.get('name'), json.dumps({k: v for k, v in m.items() if k in ('alphaMode', 'alphaCutoff', 'emissiveFactor', 'doubleSided', 'extensions')}), json.dumps(m.get('pbrMetallicRoughness'))[:140])
