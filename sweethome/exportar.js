// Exporta o modelo mobiliado da experiência 3D:
//  - assets/modelo/residencia-kiver.glb  (site / visualizador / outros programas)
//  - sweethome/mobilia/<peça>/model.obj + model.mtl e sweethome/mobilia/tex/*  (mobiliário do Sweet Home)
// Uso: subir o servidor com KIVER_EXPORT=1 (PowerShell: $env:KIVER_EXPORT=1; node server.js), abrir experiencia.html?exp=1 (sem fundir as peças) e, no console,
//   const m = await import('./sweethome/exportar.js'); await m.exportar();
// Depois: node sweethome/gerar-sh3d.js
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

const save = async (p, body) => {
  const r = await fetch('/__save?p=' + encodeURIComponent(p), { method: 'POST', body });
  if (!r.ok) throw new Error('falha ao gravar ' + p);
  return p;
};
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const GROUPS = [['site', 'Terreno e quintal'], ['ground', 'Térreo'], ['slab', 'Laje'], ['upper', 'Pavimento superior'], ['roof', 'Cobertura']];
const UP = 3.7;

function withDayState(K, fn) {
  let fundido = false; K.scene.traverse((o) => { if (o.name === 'fundido') fundido = true; });
  if (fundido) throw new Error('Abra experiencia.html?exp=1 para exportar: na página normal as peças estão fundidas.');
  K.setNight(false, true);
  K.setFloors('completo');
  return fn();
}

// ------------------------------------------------------------------ GLB
export async function exportGLB() {
  const K = window.__kiver, g = K.house.groups;
  return withDayState(K, async () => {
    const hidden = [];
    Object.values(g).forEach((grp) => grp.traverse((o) => { if (o.userData.skip && o.visible) { o.visible = false; hidden.push(o); } }));
    const maps = new Set();
    Object.values(g).forEach((grp) => grp.traverse((o) => {
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      mats.forEach((m) => ['map', 'emissiveMap'].forEach((k) => m[k] && maps.add([m[k], m.transparent])));
    }));
    maps.forEach(([t, tr]) => { t.userData.mimeType = tr ? 'image/png' : 'image/jpeg'; });
    GROUPS.forEach(([k, n]) => { g[k].name = n; });
    try {
      const glb = await new GLTFExporter().parseAsync(GROUPS.map(([k]) => g[k]), { binary: true, onlyVisible: true, maxTextureSize: 1024 });
      await save('assets/modelo/residencia-kiver.glb', new Blob([glb]));
      return glb.byteLength;
    } finally {
      hidden.forEach((o) => { o.visible = true; });
    }
  });
}

// ------------------------------------------------------------------ OBJ por seção (Sweet Home 3D)
const srgb = (c) => { const s = c.clone().convertLinearToSRGB(); return `${s.r.toFixed(4)} ${s.g.toFixed(4)} ${s.b.toFixed(4)}`; };

async function texFile(tex, transparent, cache) {
  if (cache.has(tex)) return cache.get(tex);
  const img = tex.image;
  const max = 512, k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  const type = transparent ? 'image/png' : 'image/jpeg';
  const blob = await new Promise((r) => c.toBlob(r, type, 0.82));
  const name = `t${cache.size + 1}.${transparent ? 'png' : 'jpg'}`;
  await save('sweethome/mobilia/tex/' + name, blob);
  cache.set(tex, name);
  return name;
}

export async function exportSH3D() {
  const K = window.__kiver, g = K.house.groups;
  return withDayState(K, async () => {
    Object.values(g).forEach((grp) => grp.updateMatrixWorld(true));
    // 1) coleta: triângulos por (seção, nível), cada um com seu material
    const pieces = new Map();
    const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3(), m4 = new THREE.Matrix4(), im = new THREE.Matrix4(), col = new THREE.Color();
    const visibleChain = (o) => { for (let p = o; p; p = p.parent) if (!p.visible && !(p.userData.skip)) return false; return true; };
    GROUPS.forEach(([gk]) => g[gk].traverse((o) => {
      if (!o.isMesh || o.userData.struct || o.userData.skip || !visibleChain(o)) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      if (mats.every((m) => m.blending === THREE.AdditiveBlending || (m.transparent && m.opacity === 0))) return;
      const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
      const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
      const groups = geo.groups.length ? geo.groups : [{ start: 0, count: pos.count, materialIndex: 0 }];
      const count = o.isInstancedMesh ? o.count : 1;
      for (let i = 0; i < count; i++) {
        m4.copy(o.matrixWorld);
        if (o.isInstancedMesh) { o.getMatrixAt(i, im); m4.multiply(im); }
        nm.getNormalMatrix(m4);
        let minY = Infinity;
        for (let k = 0; k < pos.count; k++) minY = Math.min(minY, v.fromBufferAttribute(pos, k).applyMatrix4(m4).y);
        const lvl = minY >= UP - 0.1 ? 'superior' : 'terreo';
        const sec = o.userData.sec || 'Outros';
        const key = sec + '|' + lvl;
        if (!pieces.has(key)) pieces.set(key, { name: sec, level: lvl, tris: [] });
        const P = pieces.get(key);
        const instColor = o.isInstancedMesh && o.instanceColor ? (o.getColorAt(i, col), '#' + col.getHexString()) : null;
        groups.forEach((gr) => {
          const mat = Array.isArray(o.material) ? mats[gr.materialIndex ?? 0] : o.material;
          if (!mat || mat.blending === THREE.AdditiveBlending) return;
          const tri = { mat, instColor, p: [], n: [], t: [] };
          if (mat.map) mat.map.updateMatrix();
          for (let k = gr.start; k < Math.min(gr.start + gr.count, pos.count); k++) {
            v.fromBufferAttribute(pos, k).applyMatrix4(m4); tri.p.push(v.x, v.y, v.z);
            if (nor) { n.fromBufferAttribute(nor, k).applyMatrix3(nm).normalize(); tri.n.push(n.x, n.y, n.z); }
            if (uv) {
              const u = new THREE.Vector2().fromBufferAttribute(uv, k);
              if (mat.map) u.applyMatrix3(mat.map.matrix);
              tri.t.push(u.x, u.y);
            }
          }
          P.tris.push(tri);
        });
      }
    }));

    // 2) escreve OBJ/MTL por peça
    const texCache = new Map();
    const manifest = [];
    let idx = 0;
    for (const P of pieces.values()) {
      idx++;
      const dir = `${String(idx).padStart(2, '0')}-${slug(P.name)}-${P.level}`;
      const bb = new THREE.Box3();
      P.tris.forEach((t) => { for (let k = 0; k < t.p.length; k += 3) bb.expandByPoint(v.set(t.p[k], t.p[k + 1], t.p[k + 2])); });
      const matNames = new Map();
      let mtl = '', obj = 'mtllib model.mtl\n', vo = 1, no = 1, to = 1;
      const out = [];
      for (const t of P.tris) {
        const mkey = t.mat.uuid + (t.instColor || '');
        if (!matNames.has(mkey)) {
          const name = 'm' + (matNames.size + 1);
          matNames.set(mkey, name);
          const m = t.mat;
          const transp = m.transparent && m.opacity < 0.99;
          const c = t.instColor ? new THREE.Color(t.instColor) : (m.color || new THREE.Color(1, 1, 1));
          const shin = 1 - (m.roughness ?? 0.8);
          mtl += `newmtl ${name}\nKa ${srgb(c)}\nKd ${srgb(c)}\nKs ${(0.05 + shin * 0.35).toFixed(3)} ${(0.05 + shin * 0.35).toFixed(3)} ${(0.05 + shin * 0.35).toFixed(3)}\nNs ${(4 + shin * 90).toFixed(1)}\n`;
          if (transp) mtl += `d ${Math.max(0.12, m.opacity).toFixed(2)}\n`;
          if (m.map && m.map.image) mtl += `map_Kd ${await texFile(m.map, m.transparent, texCache)}\n`;
          if (m.emissive && m.emissiveIntensity > 0 && !m.map) mtl += `Ke ${srgb(m.emissive.clone().multiplyScalar(Math.min(1, m.emissiveIntensity)))}\n`;
          mtl += '\n';
        }
        out.push(`usemtl ${matNames.get(mkey)}`);
        const nv = t.p.length / 3;
        for (let k = 0; k < nv; k++) out.push(`v ${(t.p[k * 3] * 100).toFixed(2)} ${(t.p[k * 3 + 1] * 100).toFixed(2)} ${(t.p[k * 3 + 2] * 100).toFixed(2)}`);
        if (t.n.length) for (let k = 0; k < nv; k++) out.push(`vn ${t.n[k * 3].toFixed(4)} ${t.n[k * 3 + 1].toFixed(4)} ${t.n[k * 3 + 2].toFixed(4)}`);
        if (t.t.length) for (let k = 0; k < nv; k++) out.push(`vt ${t.t[k * 2].toFixed(4)} ${t.t[k * 2 + 1].toFixed(4)}`);
        for (let k = 0; k + 2 < nv; k += 3) {
          const f = [0, 1, 2].map((j) => {
            const a = vo + k + j, b = to + k + j, c2 = no + k + j;
            return t.t.length && t.n.length ? `${a}/${b}/${c2}` : t.n.length ? `${a}//${c2}` : `${a}`;
          });
          out.push('f ' + f.join(' '));
        }
        vo += nv; if (t.n.length) no += nv; if (t.t.length) to += nv;
      }
      obj += out.join('\n') + '\n';
      await save(`sweethome/mobilia/${dir}/model.obj`, obj);
      await save(`sweethome/mobilia/${dir}/model.mtl`, mtl);
      const lvlElev = P.level === 'superior' ? UP : 0;
      manifest.push({
        name: P.name, level: P.level, dir,
        x: +((bb.min.x + bb.max.x) * 50).toFixed(1), y: +((bb.min.z + bb.max.z) * 50).toFixed(1),
        elevation: +Math.max(0, (bb.min.y - lvlElev) * 100).toFixed(1),
        width: +((bb.max.x - bb.min.x) * 100).toFixed(1), depth: +((bb.max.z - bb.min.z) * 100).toFixed(1), height: +((bb.max.y - bb.min.y) * 100).toFixed(1),
        triangles: P.tris.reduce((s, t) => s + t.p.length / 9, 0),
      });
    }
    await save('sweethome/mobilia/manifest.json', JSON.stringify(manifest, null, 1));
    return manifest;
  });
}

export async function exportar() {
  const glb = await exportGLB();
  const man = await exportSH3D();
  return { glbMB: +(glb / 1048576).toFixed(2), pecas: man.length, triangulos: man.reduce((s, p) => s + p.triangles, 0) };
}
