// сравнить ring2/light3/center в двух GLB (matrixWorld, bbox) через GLTFLoader — без рендера
import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 320, height: 240 } });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 300)));
await page.goto('http://127.0.0.1:8100/tools/bhtest.html?cmp=1', { waitUntil: 'load' });
await page.waitForTimeout(1500);
const r = await page.evaluate(async () => {
  const THREE = window.__three; if (!THREE) return 'no __three';
  const { GLTFLoader } = await import('/vendor/addons/loaders/GLTFLoader.js');
  const { MeshoptDecoder } = await import('/vendor/addons/libs/meshopt_decoder.module.js');
  const out = {};
  for (const f of ['bh_full', 'bh_mid']) {
    const gl = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/models/' + f + '.glb?v=' + Date.now());
    gl.scene.updateMatrixWorld(true);
    const res = {};
    gl.scene.traverse((o) => { if (!o.isMesh) return; const m = o.material.name; if (!/ring2|light3|center/.test(m)) return; const key = m + ':' + (o.name || '?'); const g = o.geometry; g.computeBoundingBox(); const bb = g.boundingBox; const e = new THREE.Matrix4().elements; const mw = o.matrixWorld.elements.slice(); res[key] = { n: g.attributes.position.count, type: g.attributes.position.array.constructor.name + g.attributes.position.itemSize + (g.attributes.position.normalized ? 'n' : ''), bb: [bb.min.x.toFixed(0), bb.min.y.toFixed(0), bb.min.z.toFixed(0), bb.max.x.toFixed(0), bb.max.y.toFixed(0), bb.max.z.toFixed(0)], mw: mw.map((v) => +v.toFixed(2)).join(',') , parentChain: (() => { let p = o.parent, s = []; while (p) { s.push(p.name + '[' + p.scale.toArray().map((v) => +v.toFixed(2)).join('/') + ']'); p = p.parent; } return s.join(' < '); })() }; });
    out[f] = res;
  }
  return out;
});
console.log(JSON.stringify(r, null, 1));
await browser.close();
