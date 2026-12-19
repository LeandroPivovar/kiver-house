// Funde as peças estáticas que usam o mesmo material numa malha só (por pavimento).
// A casa tem ~800 objetos; cada um é uma chamada de desenho — e a oclusão de ambiente e as sombras
// desenham a cena de novo. Fundidos, viram poucas dezenas: é o que mais pesa no desempenho.
// Não entram: transparentes (vidro, decalques de luz), instanciados (livros), espelhados, invisíveis,
// peças marcadas com userData.skip e as que o código anima por referência (keep).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function mergeStatic(groups, keep = []) {
  const keepSet = new Set(keep);
  let antes = 0, depois = 0;
  for (const [name, root] of Object.entries(groups)) {
    if (name === 'night') continue;
    root.updateMatrixWorld(true);
    const inv = root.matrixWorld.clone().invert();
    const buckets = new Map(), parted = new Set();
    root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || keepSet.has(o) || o.userData.skip) return;
      for (let p = o; p && p !== root; p = p.parent) if (!p.visible) return;
      if (o.matrixWorld.determinant() < 0) return;
      const push = (mat, part) => {
        const key = `${mat.uuid}|${o.castShadow}|${o.receiveShadow}|${o.renderOrder}`;
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push({ o, mat, part });
      };
      if (!Array.isArray(o.material)) { if (!o.material.transparent) push(o.material, null); return; }
      // multimaterial (paredes com uma cor por face): cada grupo vai para o balde do seu material
      const g = o.geometry;
      if (!g.index || !g.groups.length || o.material.some((m) => m.transparent)) return;
      g.groups.forEach((gr) => push(o.material[gr.materialIndex ?? 0], gr));
      parted.add(o);
    });
    const rel = new THREE.Matrix4();
    for (const list of buckets.values()) {
      if (list.length < 2 && !list[0].part) continue;
      const geos = list.map(({ o, part }) => {
        const g = o.geometry.clone();
        if (part) g.setIndex(new THREE.BufferAttribute(Uint32Array.from(o.geometry.index.array.slice(part.start, part.start + part.count)), 1));
        for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
        g.morphAttributes = {};
        if (!g.attributes.normal) g.computeVertexNormals();
        if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
        if (!g.index) { const n = g.attributes.position.count, idx = new Uint32Array(n); for (let i = 0; i < n; i++) idx[i] = i; g.setIndex(new THREE.BufferAttribute(idx, 1)); }
        g.clearGroups();
        return g.applyMatrix4(rel.multiplyMatrices(inv, o.matrixWorld));
      });
      const merged = mergeGeometries(geos, false);
      if (!merged) continue;
      const f = list[0].o, m = new THREE.Mesh(merged, list[0].mat);
      m.castShadow = f.castShadow; m.receiveShadow = f.receiveShadow; m.renderOrder = f.renderOrder;
      m.name = 'fundido'; m.userData.merged = list.length;
      root.add(m);
      list.forEach(({ o, part }) => { if (!part) o.removeFromParent(); });
      antes += list.length; depois++;
    }
    parted.forEach((o) => o.removeFromParent());
  }
  return { antes, depois };
}
