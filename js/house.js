// Modelo da Residência Kiver a partir da planta do Walk-through (14ª passada, dez/2026).
// Eixos: x = leste (0 = face oeste da casa, 8 = divisa leste), z = sul (0 = fundo/norte, 11,70 = frente de vidro),
// y = altura (0 = piso interno, cota +0,30). Medidas em metros.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { worldUV } from './materials.js';

export const DIM = {
  W: 8, L: 11.7, T: 0.125,
  zA: 3.7, zB: 6.7,          // vãos de 3,70 / 3,00 / 5,00 (norte → sul)
  H0: 3.2, UP: 3.7,          // forro do térreo / piso do terraço (+4,00)
  TOP: 6.7,                  // topo (+7,00)
  GROUND: -0.3,              // terreno (cota 0,00)
};

export function buildHouse(M) {
  const groups = {
    site: new THREE.Group(), ground: new THREE.Group(), slab: new THREE.Group(),
    upper: new THREE.Group(), roof: new THREE.Group(), night: new THREE.Group(),
  };
  const colliders = { ground: [], upper: [] };
  const lights = [];
  const books = [];
  let parent = groups.ground;
  let level = 'ground';
  let sec = 'Estrutura';
  const S = (n) => { sec = n; }; // seção do mobiliário (exportação para o Sweet Home)
  const use = (g) => { parent = groups[g]; level = g === 'upper' ? 'upper' : 'ground'; };

  const addCol = (x0, x1, z0, z1, lv = level) => colliders[lv].push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1) });

  function add(m, opt = {}) {
    m.castShadow = opt.cast ?? true;
    m.receiveShadow = opt.receive ?? true;
    m.userData.sec = opt.sec ?? sec;
    if (opt.struct) m.userData.struct = true;
    if (opt.skip) m.userData.skip = true;
    (opt.parent ?? parent).add(m);
    return m;
  }

  // Caixa por extensões: B(material, [x0,x1], [y0,y1], [z0,z1])
  function B(mat, [x0, x1], [y0, y1], [z0, z1], opt = {}) {
    const g = new THREE.BoxGeometry(Math.abs(x1 - x0) || 0.001, Math.abs(y1 - y0) || 0.001, Math.abs(z1 - z0) || 0.001);
    worldUV(g, opt.uv ?? 1);
    const m = new THREE.Mesh(g, mat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    if (opt.c) addCol(x0, x1, z0, z1);
    return add(m, opt);
  }
  function RB(mat, [x0, x1], [y0, y1], [z0, z1], r = 0.06, opt = {}) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0;
    const g = new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
    worldUV(g, opt.uv ?? 1);
    const m = new THREE.Mesh(g, mat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    if (opt.c) addCol(x0, x1, z0, z1);
    return add(m, opt);
  }
  function cyl(mat, x, z, r, y0, y1, opt = {}) {
    const g = new THREE.CylinderGeometry(opt.rTop ?? r, r, y1 - y0, opt.seg ?? 32);
    worldUV(g, opt.uv ?? 1);
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, (y0 + y1) / 2, z);
    if (opt.c) addCol(x - r, x + r, z - r, z + r);
    return add(m, opt);
  }
  function sphere(mat, x, y, z, r, opt = {}) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mat);
    m.position.set(x, y, z);
    if (opt.sy) m.scale.y = opt.sy;
    return add(m, opt);
  }
  // Forro: plano voltado para baixo (some quando a câmera olha de cima).
  function ceil(mat, [x0, x1], [z0, z1], y, uv = 1) {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
    g.rotateX(Math.PI / 2);
    worldUV(g, uv);
    const m = new THREE.Mesh(g, mat);
    m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    return add(m, { cast: false, struct: true });
  }
  // Plano vertical virado para uma direção ('+x','-x','+z','-z').
  function vplane(mat, face, fixed, [a0, a1], [y0, y1], opt = {}) {
    const g = new THREE.PlaneGeometry(a1 - a0, y1 - y0);
    const m = new THREE.Mesh(g, mat);
    const ac = (a0 + a1) / 2, yc = (y0 + y1) / 2;
    if (face === '+z') m.position.set(ac, yc, fixed);
    if (face === '-z') { m.rotation.y = Math.PI; m.position.set(ac, yc, fixed); }
    if (face === '-x') { m.rotation.y = -Math.PI / 2; m.position.set(fixed, yc, ac); }
    if (face === '+x') { m.rotation.y = Math.PI / 2; m.position.set(fixed, yc, ac); }
    return add(m, { cast: false, ...opt });
  }

  // Parede com vãos. axis 'x' = corre em x (espessura em z); 'z' = corre em z (espessura em x).
  // mats = material ou [lado negativo, lado positivo]. ops = [{a0,a1,y0,y1}] em coordenadas absolutas.
  function wall(axis, a0, a1, t0, t1, y0, y1, mats, ops = [], opt = {}) {
    const [ma, mb] = Array.isArray(mats) ? mats : [mats, mats];
    const arr = axis === 'x' ? [ma, ma, ma, ma, mb, ma] : [mb, ma, ma, ma, ma, ma];
    const piece = (p0, p1, q0, q1, solid) => {
      if (p1 - p0 < 0.002 || q1 - q0 < 0.002) return;
      const box = axis === 'x' ? B(arr, [p0, p1], [q0, q1], [t0, t1], { ...opt, struct: true }) : B(arr, [t0, t1], [q0, q1], [p0, p1], { ...opt, struct: true });
      if (solid) axis === 'x' ? addCol(p0, p1, t0, t1) : addCol(t0, t1, p0, p1);
      return box;
    };
    let cur = a0;
    [...ops].sort((p, q) => p.a0 - q.a0).forEach((o) => {
      piece(cur, o.a0, y0, y1, true);
      const blocks = o.y0 - y0 > 0.4; // peitoril alto bloqueia a passagem
      piece(o.a0, o.a1, y0, o.y0, blocks);
      piece(o.a0, o.a1, o.y1, y1, false);
      cur = o.a1;
    });
    piece(cur, a1, y0, y1, true);
  }

  // Janela/vidro com caixilho preto.
  function glazing(axis, a0, a1, t, y0, y1, { mat = M.glass, cols = 1, rows = 1, frame = 0.05, col = true } = {}) {
    const ft = 0.05;
    const box = (p0, p1, q0, q1, m) => (axis === 'x' ? B(m, [p0, p1], [q0, q1], [t - ft / 2, t + ft / 2], { cast: m !== mat }) : B(m, [t - ft / 2, t + ft / 2], [q0, q1], [p0, p1], { cast: m !== mat }));
    const g = axis === 'x' ? B(mat, [a0, a1], [y0, y1], [t - 0.005, t + 0.005], { cast: false }) : B(mat, [t - 0.005, t + 0.005], [y0, y1], [a0, a1], { cast: false });
    g.renderOrder = 2;
    box(a0, a1, y0, y0 + frame, M.black); box(a0, a1, y1 - frame, y1, M.black);
    for (let i = 0; i <= cols; i++) { const p = a0 + (a1 - a0) * i / cols; box(p - frame / 2, p + frame / 2, y0, y1, M.black); }
    for (let j = 1; j < rows; j++) { const q = y0 + (y1 - y0) * j / rows; box(a0, a1, q - frame / 2, q + frame / 2, M.black); }
    if (col) axis === 'x' ? addCol(a0, a1, t - 0.05, t + 0.05) : addCol(t - 0.05, t + 0.05, a0, a1);
    return g;
  }

  function plight(x, y, z, night, dist, color = 0xffb46b) {
    const l = new THREE.PointLight(color, 0, dist, 2);
    l.position.set(x, y, z);
    groups.night.add(l);
    lights.push([l, night]);
    return l;
  }

  // Holofote (SpotLight). Com shadow=true projeta sombra real; o mapa de sombra é estático
  // (renderer.shadowMap.autoUpdate = false), então só custa quando a cena muda.
  function spot(x, y, z, tx, ty, tz, night, dist, angle, { color = 0xffb46b, shadow = false, penumbra = 0.7 } = {}) {
    const l = new THREE.SpotLight(color, 0, dist, angle, penumbra, 2);
    l.position.set(x, y, z); l.target.position.set(tx, ty, tz);
    if (shadow) {
      l.castShadow = true; l.shadow.mapSize.set(1024, 1024);
      l.shadow.camera.near = 0.1; l.shadow.camera.far = dist;
      l.shadow.bias = -0.0006; l.shadow.normalBias = 0.02;
    }
    groups.night.add(l, l.target);
    lights.push([l, night]);
    return l;
  }
  // Luz "pintada": decalque aditivo (poça no piso, lavagem na parede). Custa 1 desenho e nenhuma luz
  // de verdade, por isso dá para espalhar pelo jardim sem pesar.
  const decalTex = {};
  function gradTex(kind) {
    if (decalTex[kind]) return decalTex[kind];
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    if (kind === 'pool') {
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    } else { // lavagem: nasce embaixo e abre em leque para cima
      for (let y = 0; y < 128; y++) {
        const t = 1 - y / 127, w = 10 + 54 * Math.pow(t, 0.6), a = Math.pow(1 - t, 1.6);
        const gr = g.createLinearGradient(64 - w, 0, 64 + w, 0);
        gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.fillRect(0, y, 128, 1);
      }
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return (decalTex[kind] = t);
  }
  // face: '+y' (piso), '+x' '-x' '+z' '-z' (parede virada para esse lado)
  function decal(kind, x, y, z, w, h, face, night, color = 0xffb46b) {
    const mat = new THREE.MeshBasicMaterial({ map: gradTex(kind), color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, fog: false });
    const g = new THREE.PlaneGeometry(w, h);
    if (face === '+y') g.rotateX(-Math.PI / 2);
    else if (face === '+x') g.rotateY(Math.PI / 2);
    else if (face === '-x') g.rotateY(-Math.PI / 2);
    else if (face === '-z') g.rotateY(Math.PI);
    const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.visible = false; m.renderOrder = 2;
    add(m, { cast: false, receive: false, skip: true });
    pools.push([m, night]);
    return m;
  }
  const pools = [];

  // Estante: corre em 'x' ou 'z'; face = +1/-1 (para onde abre). Livros instanciados.
  function shelving(axis, a0, a1, t0, t1, y0, y1, shelfYs, { mat = M.veneer, led = true, bookFill = 0.85, verticals = 0.8 } = {}) {
    const th = 0.025;
    const P = (p0, p1, q0, q1, m = mat) => (axis === 'x' ? B(m, [p0, p1], [q0, q1], [t0, t1]) : B(m, [t0, t1], [q0, q1], [p0, p1]));
    P(a0, a0 + th, y0, y1); P(a1 - th, a1, y0, y1);
    const nv = Math.max(0, Math.round((a1 - a0) / verticals) - 1);
    for (let i = 1; i <= nv; i++) { const p = a0 + (a1 - a0) * i / (nv + 1); P(p - th / 2, p + th / 2, y0, y1); }
    shelfYs.forEach((sy, k) => {
      P(a0, a1, sy - th, sy);
      if (led && k > 0) {
        const tf = t0 + (t1 - t0) * 0.85, tb = t0 + (t1 - t0) * 0.95;
        axis === 'x' ? B(M.led, [a0 + 0.03, a1 - 0.03], [sy - th - 0.008, sy - th], [Math.min(tf, tb), Math.max(tf, tb)], { cast: false })
          : B(M.led, [Math.min(tf, tb), Math.max(tf, tb)], [sy - th - 0.008, sy - th], [a0 + 0.03, a1 - 0.03], { cast: false });
      }
      const next = shelfYs[k + 1] ?? y1;
      const room = next - sy - th - 0.03;
      if (room < 0.15 || bookFill <= 0) return;
      let p = a0 + 0.04;
      while (p < a1 - 0.06) {
        if (Math.random() > bookFill) { p += 0.12 + Math.random() * 0.2; continue; }
        const bw = 0.02 + Math.random() * 0.035;
        const bh = Math.min(room, 0.17 + Math.random() * 0.13);
        const bd = Math.min(Math.abs(t1 - t0) - 0.05, 0.16 + Math.random() * 0.06);
        const tc = (t0 + t1) / 2;
        const lean = Math.random() < 0.05 ? 0.25 : 0;
        books.push({ axis, p: p + bw / 2, y: sy + bh / 2, t: tc, bw, bh, bd, lean, parent, sec });
        p += bw + 0.002;
      }
    });
  }

  function tree(x, z, y0, { h = 3, r = 1.2, trunk = 0.12, mat = M.tree, kind = 'round' } = {}) {
    if (kind === 'column') {
      cyl(mat, x, z, r, y0, y0 + h, { rTop: r * 0.7, seg: 10 });
      return;
    }
    if (kind === 'palm') {
      cyl(M.trunk, x, z, trunk, y0, y0 + h, { seg: 8, rTop: trunk * 0.8 });
      if (!M._frond) { M._frond = M.treeLight.clone(); M._frond.side = THREE.DoubleSide; }
      for (let i = 0; i < 10; i++) {
        const g = new THREE.PlaneGeometry(0.3, 1.35, 1, 12); g.translate(0, 0.675, 0);
        const p = g.attributes.position;
        for (let k = 0; k < p.count; k++) { const t = p.getY(k) / 1.35; p.setX(k, p.getX(k) * Math.sin(Math.min(1, t * 1.15) * Math.PI) * (1 - t * 0.3)); p.setZ(k, 0.55 * t * t); }
        g.computeVertexNormals();
        const fr = new THREE.Mesh(g, M._frond);
        fr.position.set(x, y0 + h - 0.05, z);
        fr.rotation.set(0.75 + (i % 3) * 0.22, i * 2.399, 0, 'YXZ');
        add(fr);
      }
      return;
    }
    cyl(M.trunk, x, z, trunk, y0, y0 + h * 0.55, { seg: 8 });
    [[-0.5, 0.9], [1.4, 0.85], [3.3, 0.95]].forEach(([a, k]) => { // galhos
      const br = new THREE.Mesh(new THREE.CylinderGeometry(trunk * 0.35, trunk * 0.6, h * 0.35, 6), M.trunk);
      br.position.set(x + Math.cos(a) * r * 0.18, y0 + h * 0.62, z + Math.sin(a) * r * 0.18); br.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6 * k); add(br);
    });
    for (let i = 0; i < 7; i++) {
      const a = i * 2.39, d = i ? r * 0.48 : 0;
      foliage(i % 3 === 2 ? M.treeLight : mat, x + Math.cos(a) * d, y0 + h * 0.66 + (i ? (i % 2) * r * 0.25 : r * 0.35), z + Math.sin(a) * d, r * (i ? 0.58 + (i % 3) * 0.08 : 0.7), 0.82);
    }
  }

  // ---------------------------------------------------------------- peças com forma (mobiliário mais fiel)
  // Monta peças num grupo posicionado/girado (coordenadas locais em metros).
  function inGroup(x, y, z, ry, fn) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry;
    const prev = parent; parent = g; fn(); parent = prev; prev.add(g); return g;
  }
  // Cilindro macio (perfil torneado com cantos arredondados): pufes, assentos, bases.
  function soft(mat, x, z, r, y0, y1, bev = 0.04, opt = {}) {
    const h = y1 - y0, b = Math.max(0.002, Math.min(bev, h / 2 - 0.001, r - 0.001)), pts = [new THREE.Vector2(0, 0)];
    for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + (i / 6) * (Math.PI / 2); pts.push(new THREE.Vector2(r - b + Math.cos(a) * b, b + Math.sin(a) * b)); }
    for (let i = 0; i <= 6; i++) { const a = (i / 6) * (Math.PI / 2); pts.push(new THREE.Vector2(r - b + Math.cos(a) * b, h - b + Math.sin(a) * b)); }
    pts.push(new THREE.Vector2(0, h));
    const g = new THREE.LatheGeometry(pts, opt.seg ?? 40);
    worldUV(g, opt.uv ?? 1);
    const m = new THREE.Mesh(g, mat); m.position.set(x, y0, z);
    if (opt.c) addCol(x - r, x + r, z - r, z + r);
    return add(m, opt);
  }
  // Setor de coroa com chanfro arredondado (sofá curvo, encosto de poltrona). Ângulo a parte de +z e gira para +x.
  function arc(mat, cx, cz, r0, r1, a0, a1, y0, y1, bev = 0.04, opt = {}) {
    const b = Math.max(0, Math.min(bev, (y1 - y0) / 2 - 0.002, (r1 - r0) / 2 - 0.002));
    const ri = r0 + b, ro = r1 - b, da = b / ((ri + ro) / 2), A0 = a0 + da, A1 = a1 - da;
    const n = Math.max(8, Math.ceil(Math.abs(A1 - A0) / 0.04));
    const P = (r, a) => [cx + Math.sin(a) * r, -(cz + Math.cos(a) * r)];
    const sh = new THREE.Shape();
    for (let i = 0; i <= n; i++) { const [px, py] = P(ro, A0 + (A1 - A0) * i / n); i ? sh.lineTo(px, py) : sh.moveTo(px, py); }
    for (let i = n; i >= 0; i--) { const [px, py] = P(ri, A0 + (A1 - A0) * i / n); sh.lineTo(px, py); }
    const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.001, y1 - y0 - 2 * b), bevelEnabled: b > 0.003, bevelThickness: b, bevelSize: b, bevelSegments: 4, curveSegments: 8 });
    g.rotateX(-Math.PI / 2); g.translate(0, y0 + b, 0);
    worldUV(g, opt.uv ?? 1);
    return add(new THREE.Mesh(g, mat), opt);
  }
  // Almofada/travesseiro: caixa subdividida, fina nas bordas e cheia no meio (o eixo mais fino é a espessura).
  function pillowGeo(sx, sy, sz) {
    let g = new THREE.BoxGeometry(sx, sy, sz, 12, 12, 12);
    g.deleteAttribute('normal'); g.deleteAttribute('uv');
    g = mergeVertices(g);
    const S = [sx, sy, sz], t = S.indexOf(Math.min(...S)), [o1, o2] = [0, 1, 2].filter((k) => k !== t);
    const p = g.attributes.position, v = [0, 0, 0];
    for (let i = 0; i < p.count; i++) {
      v[0] = p.getX(i); v[1] = p.getY(i); v[2] = p.getZ(i);
      const a = Math.abs(v[o1]) / (S[o1] / 2), c = Math.abs(v[o2]) / (S[o2] / 2);
      v[t] *= 1 - 0.78 * Math.pow(Math.max(a, c), 2.4);
      const k = 1 - 0.07 * a * c;
      v[o1] *= k; v[o2] *= k;
      p.setXYZ(i, v[0], v[1], v[2]);
    }
    g.computeVertexNormals();
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.count * 2), 2));
    return worldUV(g, 1);
  }
  function pillow(mat, x, y, z, sx, sy, sz, { rx = 0, ry = 0, rz = 0 } = {}) {
    const m = new THREE.Mesh(pillowGeo(sx, sy, sz), mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz, 'YXZ');
    return add(m);
  }
  // Cortina de linho com pregas (onda senoidal).
  function curtain(mat, a0, a1, z, y0, y1, folds) {
    const w = a1 - a0, g = new THREE.PlaneGeometry(w, y1 - y0, Math.max(12, folds * 10), 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / w + 0.5) * folds * Math.PI * 2) * 0.035);
    g.computeVertexNormals(); worldUV(g, 1);
    const m = new THREE.Mesh(g, mat); m.position.set((a0 + a1) / 2, (y0 + y1) / 2, z);
    return add(m, { cast: false });
  }
  // Copa orgânica: icosaedro subdividido e deformado por ruído (sem facetas).
  const noise3 = (x, y, z) => Math.sin(x * 3.1 + y * 1.7) * Math.cos(z * 2.3 - x * 1.3) + 0.5 * Math.sin(y * 5.3 + z * 4.1);
  function foliage(mat, x, y, z, r, sy = 0.85) {
    let g = new THREE.IcosahedronGeometry(r, 4);
    g.deleteAttribute('normal'); g.deleteAttribute('uv');
    g = mergeVertices(g);
    const p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const k = 1 + 0.14 * noise3(v.x / r * 1.8 + x, v.y / r * 1.8 + y, v.z / r * 1.8 + z) + 0.05 * noise3(v.x / r * 5 + z, v.y / r * 5, v.z / r * 5 + x);
      p.setXYZ(i, v.x * k, v.y * k * sy, v.z * k);
    }
    g.computeVertexNormals();
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.count * 2), 2));
    worldUV(g, 1);
    const m = new THREE.Mesh(g, mat); m.position.set(x, y, z);
    m.scale.setScalar(0.88); // massa interna; as folhas formam a silhueta
    leafBlobs.push({ x, y, z, r, sy, color: mat.color, parent, sec });
    return add(m);
  }
  const leafBlobs = [];
  // Folhas: cartões com recorte de folhagem espalhados na superfície de cada copa (um InstancedMesh por pavimento).
  function leafCards() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    let seed = 97; const rr = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 26; i++) {
      const a = rr() * Math.PI * 2, d = rr() * 80, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, L = 34 + rr() * 26, ang = rr() * Math.PI * 2;
      g.save(); g.translate(x, y); g.rotate(ang);
      const k = 0.72 + rr() * 0.4; g.fillStyle = `rgb(${Math.round(235 * k)},${Math.round(255 * k)},${Math.round(225 * k)})`;
      g.beginPath(); g.moveTo(-L / 2, 0); g.quadraticCurveTo(0, -L * 0.32, L / 2, 0); g.quadraticCurveTo(0, L * 0.32, -L / 2, 0); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-L / 2, 0); g.lineTo(L / 2, 0); g.stroke();
      g.restore();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const mat = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75 });
    const geo = new THREE.PlaneGeometry(1, 1);
    const byParent = new Map();
    leafBlobs.forEach((b) => { if (!byParent.has(b.parent)) byParent.set(b.parent, []); byParent.get(b.parent).push(b); });
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color(), dir = new THREE.Vector3();
    byParent.forEach((list, par) => {
      const counts = list.map((b) => Math.round(Math.min(520, 260 * b.r * b.r + 24)));
      const im = new THREE.InstancedMesh(geo, mat, counts.reduce((a, b) => a + b, 0));
      let i = 0;
      list.forEach((b, k) => {
        for (let n = 0; n < counts[k]; n++, i++) {
          dir.set(rr() * 2 - 1, rr() * 2 - 1, rr() * 2 - 1).normalize();
          const rad = b.r * (0.9 + rr() * 0.28);
          p.set(b.x + dir.x * rad, b.y + dir.y * rad * b.sy, b.z + dir.z * rad);
          e.set(rr() * Math.PI, rr() * Math.PI * 2, rr() * Math.PI); q.setFromEuler(e);
          const s0 = (0.42 + rr() * 0.3) * Math.min(1.2, Math.max(0.5, b.r));
          sc.set(s0, s0, s0);
          im.setMatrixAt(i, m4.compose(p, q, sc));
          col.copy(b.color).multiplyScalar(0.85 + rr() * 0.45 + Math.max(0, dir.y) * 0.25); // topo da copa mais claro
          im.setColorAt(i, col);
        }
      });
      im.name = 'Folhas'; im.castShadow = true; im.receiveShadow = true;
      im.userData.skip = true; im.userData.sec = list[0].sec;
      par.add(im);
    });
  }
  // Cadeira com pés finos, assento estofado e encosto curvo (o encosto fica no +z local).
  function chair(x, z, ry, { seat = M.boucle, leg = M.black, h = 0.46 } = {}) {
    return inGroup(x, 0, z, ry, () => {
      [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]].forEach(([a, b]) => cyl(leg, a, b, 0.012, 0, h - 0.04, { seg: 10 }));
      RB(seat, [-0.22, 0.22], [h - 0.05, h + 0.03], [-0.22, 0.22], 0.03);
      [-0.15, 0.15].forEach((a) => cyl(leg, a, 0.18, 0.01, h + 0.03, h + 0.12, { seg: 8 }));
      arc(seat, 0, 0, 0.165, 0.215, -0.95, 0.95, h + 0.1, h + 0.38, 0.02);
    });
  }
  // Vaso com planta (copa orgânica sobre tronco fino).
  function pottedPlant(x, z, y0 = 0, { pot = M.travertine, h = 1.6, r = 0.26 } = {}) {
    cyl(pot, x, z, r, y0, y0 + 0.48, { rTop: r * 1.1 });
    cyl(M.soil, x, z, r * 1.02, y0 + 0.48, y0 + 0.49);
    cyl(M.trunk, x, z, 0.025, y0 + 0.49, y0 + h * 0.78, { seg: 8 });
    [[0, 0.82, 0, 0.34], [0.18, 0.7, 0.1, 0.26], [-0.16, 0.66, -0.08, 0.24], [0.04, 0.96, -0.12, 0.22]]
      .forEach(([dx, fy, dz, fr], i) => foliage(i % 2 ? M.treeLight : M.tree, x + dx, y0 + h * fy, z + dz, fr * h / 1.6, 0.9));
  }

  const { W, L, T, zA, zB, H0, UP, TOP } = DIM;
  const G = DIM.GROUND;

  // ================================================================ TÉRREO
  use('ground');
  B(M.concrete, [0, W], [G, -0.02], [0, L], { struct: true });
  B(M.floorWood, [T, W - T], [-0.02, 0], [T, L - T], { uv: 2, struct: true });

  // --- Paredes externas
  // Norte (fundos): janela do closet e porta escondida da estante para o quintal
  wall('x', 0, W, 0, T, 0, H0, [M.acm, M.greige], [{ a0: 0.62, a1: 1.62, y0: 1.0, y1: 2.5 }, { a0: 5.45, a1: 6.25, y0: 0, y1: 2.4 }]);
  S("Esquadrias do térreo");
  glazing('x', 0.62, 1.62, 0.06, 1.0, 2.5, { cols: 2 });
  B([M.acm, M.acm, M.acm, M.acm, M.veneer, M.acm], [5.45, 6.25], [0, 2.4], [0.0, 0.06]); // folha da porta nos livros
  B(M.brass, [5.55, 5.58], [0.95, 1.15], [-0.02, 0]);
  // Oeste: porta pivotante 1,60 × 2,65 e janela 2,00 × 3,00 que vira luminária
  wall('z', 0, L, 0, T, 0, H0, [M.acm, M.greige], [{ a0: 7.33, a1: 8.93, y0: 0, y1: 2.65 }, { a0: 9.33, a1: 11.33, y0: 0.15, y1: 3.05 }]);
  const winW = glazing('z', 9.33, 11.33, 0.06, 0.15, 3.05, { mat: M.windowGlow, cols: 2, rows: 2 });
  B(M.black, [0.035, 0.085], [0.15, 1.6], [9.81, 9.85]);
  // Leste: divisa, sem aberturas
  wall('z', 0, L, W - T, W, 0, H0, [M.greige, M.acm]);
  // Sul: frente toda em vidro (8 m)
  glazing('x', 0, W, L - 0.06, 0, H0, { mat: M.frontGlow, cols: 6 });

  S("Fachada oeste: pedra e porta pivotante");
  // Revestimentos da fachada oeste: pedra Jerusalém em torno da porta
  B(M.jerusalem, [-0.07, 0], [0, H0], [6.7, 7.33], { uv: 2 });
  B(M.jerusalem, [-0.07, 0], [2.65, H0], [7.33, 8.93], { uv: 2 });
  B(M.jerusalem, [-0.07, 0], [0, H0], [8.93, 9.33], { uv: 2 });

  // Porta pivotante: preta por fora com linhas de latão, tom da parede por dentro
  B(M.black, [0.0, 0.035], [0, 2.65], [7.33, 8.93]);
  B(M.greige, [0.035, 0.085], [0, 2.65], [7.33, 8.93]);
  [7.6, 7.9, 8.2].forEach((z) => B(M.brass, [-0.004, 0], [0.2, 2.45], [z, z + 0.008], { cast: false }));
  B(M.brass, [-0.05, -0.02], [0.75, 1.95], [8.78, 8.81]);

  // --- Paredes internas
  // Salão × suíte/escritório: parede cerâmica até a viga central, porta P-02 coplanar e P-03 pivotante
  wall('x', T, 4.5, zB, zB + T, 0, H0, [M.greige, M.travertine], [{ a0: 2.9, a1: 3.9, y0: 0, y1: 2.44 }], { uv: 2 });
  wall('x', 4.5, W - T, zB, zB + T, 0, H0, M.greige, [{ a0: 4.5, a1: 5.5, y0: 0, y1: 3.0 }]);
  S("Portas e divisórias internas");
  B(M.travertine, [2.9, 3.9], [0, 2.44], [zB + 0.06, zB + 0.105], { uv: 2 });                 // P-02 fechada, revestida
  B(M.greige, [5.38, 5.42], [0.01, 3.0], [5.71, zB]);                                       // P-03 aberta a 90°
  // Suíte × escritório (recebe a estante E-01 do lado do escritório)
  wall('z', T, zB, 4.0, 4.0 + T, 0, H0, M.greige);
  // Closet × banho da suíte
  wall('z', T, zA, 2.05, 2.15, 0, H0, M.greige, [{ a0: 2.0, a1: 2.8, y0: 0, y1: 2.1 }]);
  // Suíte × closet/banho: vão aberto para o closet, parede-lanterna para o banho
  B(M.greige, [T, 2.15], [2.5, H0], [zA, zA + 0.1]);
  B(M.lantern, [2.15, 4.0], [0, 2.5], [zA + 0.02, zA + 0.08], { c: true });
  for (let x = 2.15; x <= 4.01; x += 0.465) B(M.black, [x - 0.01, x + 0.01], [0, 2.5], [zA + 0.08, zA + 0.095], { cast: false });
  for (let y = 0.62; y < 2.5; y += 0.62) B(M.black, [2.15, 4.0], [y - 0.01, y + 0.01], [zA + 0.08, zA + 0.095], { cast: false });
  B(M.greige, [2.15, 4.0], [2.5, H0], [zA, zA + 0.1]);
  B(M.bronze, [2.04, 2.16], [0, H0], [zA - 0.02, zA + 0.1]); // aço aparente em bronze escuro
  // Banho 2 e canto de hóspedes
  wall('z', 5.47, zB, 6.15, 6.25, 0, H0, M.greige);
  wall('x', 6.15, W - T, 5.47, 5.57, 0, H0, M.greige, [{ a0: 6.45, a1: 7.25, y0: 0, y1: 2.1 }]);
  B(M.bronze, [6.14, 6.26], [0, H0], [4.02, 4.14], { c: true });            // poste do canto
  B(M.black, [6.18, 6.22], [3.12, 3.16], [4.08, 5.47], { cast: false });   // trilhos da parede dobrável
  B(M.black, [6.2, W - T], [3.12, 3.16], [4.06, 4.1], { cast: false });
  B(M.veneer, [6.04, 6.36], [0.02, 3.14], [5.33, 5.46]);                    // folhas recolhidas
  B(M.veneer, [7.55, W - T], [0.02, 3.14], [3.93, 4.21]);

  S("Forros");
  // --- Forros
  ceil(M.darkPlank, [T, 6.0], [zB + T, L - 0.06], 3.16, 2);
  ceil(M.darkPaint, [6.0, W - T], [zB + T, L - 0.06], 3.16);
  B(M.black, [5.99, 6.01], [3.14, 3.16], [zB + T, L - 0.06], { cast: false });
  ceil(M.copaiba, [4.0 + T, W - T], [T, zB], H0, 2);
  ceil(M.ice, [T, 4.0], [T, zB], 2.5);
  ceil(M.ice, [6.25, W - T], [5.57, zB], 2.4);

  S("Salão: nichos, console e tela");
  // ---------------------------------------------------------------- Salão
  // Nichos revestidos na cerâmica (esquerda) e coluna sobre a viga central (direita)
  shelving('x', T, 0.75, zB + T, zB + 0.43, 0, 3.16, [0.02, 0.62, 1.32, 2.02, 2.72], { mat: M.travertine, bookFill: 0.45, verticals: 2 });
  shelving('x', 3.9, 4.5, zB + T, zB + 0.43, 0, 3.16, [0.02, 0.62, 1.32, 2.02, 2.72], { mat: M.travertine, bookFill: 0.45, verticals: 2 });
  // Console flutuante com lareira elétrica selada
  B(M.veneer, [0.95, 2.75], [0.25, 0.7], [zB + T, zB + 0.52]);
  B(M.travertine, [0.93, 2.77], [0.7, 0.74], [zB + T, zB + 0.54]);
  B(M.screenBlack, [1.2, 2.5], [0.31, 0.52], [zB + 0.52, zB + 0.525], { cast: false });
  B(M.fire, [1.25, 2.45], [0.33, 0.43], [zB + 0.526, zB + 0.53], { cast: false });
  B(M.ice, [1.6, 2.1], [0.74, 0.84], [zB + 0.2, zB + 0.45]); // projetor
  // Tela retrátil (desce à noite): 2,30 × 1,29, últimos 0,45 na frente da porta
  const screen = new THREE.Group();
  screen.position.set(0, 3.16, 0);
  const sb = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.86, 0.01), M.screenBlack); sb.position.set(2.2, -0.43, zB + 0.6);
  const sp = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.29, 0.01), M.film); sp.position.set(2.2, -0.86 - 0.645, zB + 0.6);
  screen.add(sb, sp);
  groups.ground.add(screen);
  B(M.black, [0.98, 3.42], [3.12, 3.16], [zB + 0.55, zB + 0.65], { cast: false });
  S("Salão: sofá, tapete e poltrona");
  // Sofá curvo branco de costas para o vidro, tapete, mesa tambor, poltrona
  B(M.whiteLinen, [0.7, 3.9], [0.002, 0.014], [7.7, 10.8], { cast: false });
  { // curvo de verdade: base recuada, três assentos com junta, encosto contínuo e almofadas
    const cx = 2.2, cz = 7.67, Rb = 2.75, Rf = 1.85, A = 0.513, s = (2 * A) / 3;
    arc(M.black, cx, cz, Rf + 0.08, Rb - 0.08, -A + 0.03, A - 0.03, 0.0, 0.08, 0.01);
    arc(M.boucle, cx, cz, Rf, Rb, -A, A, 0.08, 0.25, 0.05);
    [0, 1, 2].forEach((k) => arc(M.boucle, cx, cz, Rf + 0.01, Rb - 0.2, -A + k * s + 0.006, -A + (k + 1) * s - 0.006, 0.25, 0.45, 0.07));
    arc(M.boucle, cx, cz, Rb - 0.24, Rb, -A, A, 0.25, 0.82, 0.09);
    [[-0.34, M.whiteLinen], [-0.12, M.ink], [0.17, M.terracotta], [0.37, M.whiteLinen]].forEach(([a, m]) => {
      const r = Rb - 0.37; pillow(m, cx + Math.sin(a) * r, 0.63, cz + Math.cos(a) * r, 0.46, 0.44, 0.15, { rx: 0.26, ry: a });
    });
    addCol(0.85, 3.55, 9.45, 10.42);
  }
  cyl(M.brass, 2.2, 8.55, 0.45, 0, 0.4, { c: true });
  const arm = new THREE.Group();
  arm.position.set(4.0, 0, 8.9); arm.rotation.y = 0.6;
  const armP = parent; parent = arm;
  soft(M.black, 0, 0, 0.3, 0, 0.07, 0.01);            // poltrona concha: base, assento e encosto envolvente
  soft(M.boucle, 0, 0, 0.38, 0.07, 0.42, 0.08);
  arc(M.boucle, 0, 0, 0.27, 0.42, -2.1, 2.1, 0.3, 0.78, 0.07);
  pillow(M.ink, 0, 0.56, 0.14, 0.38, 0.32, 0.12, { rx: 0.22 });
  parent = armP; groups.ground.add(arm); addCol(3.6, 4.4, 8.5, 9.3);
  S("Salão: mesa junto ao vidro");
  // Mesa junto ao vidro
  cyl(M.travertine, 4.75, 10.85, 0.55, 0.72, 0.76);
  cyl(M.black, 4.75, 10.85, 0.05, 0, 0.72, { c: true });
  [[4.05, 10.85, -Math.PI / 2], [5.45, 10.85, Math.PI / 2], [4.75, 10.15, Math.PI]].forEach(([x, z, ry]) => chair(x, z, ry));
  S("Salão: lustre, cortinas e painéis");
  // Lustre de anéis (já existente) e ventilador
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.018, 8, 64), M.led);
  ring.rotation.x = Math.PI / 2; ring.position.set(2.3, 2.75, 8.9); add(ring, { cast: false });
  const ring2 = ring.clone(); ring2.scale.setScalar(0.72); ring2.position.y = 2.62; ring2.rotation.x = Math.PI / 2 + 0.25; add(ring2, { cast: false });
  B(M.black, [2.29, 2.31], [2.76, 3.16], [8.89, 8.91]);
  // Cortinas de linho (voil + blackout), recolhidas nas pontas
  [[T, 0.6, 3], [3.55, 3.9, 2], [6.75, 7.25, 3]].forEach(([a, b, n]) => curtain(M.linen, a, b, L - 0.21, 0.02, 3.14, n));
  pottedPlant(0.5, 10.95);
  B(M.black, [T, 7.25], [3.1, 3.12], [L - 0.24, L - 0.18], { cast: false });
  // Painel de entrada (ganchos e gaveta de sapatos)
  B(M.veneer, [T, 0.17], [0.1, 2.4], [8.95, 9.31]);
  [1.55, 1.7, 1.85].forEach((y, i) => B(M.brass, [0.17, 0.22], [y, y + 0.03], [9.0 + i * 0.1, 9.02 + i * 0.1]));
  // Painéis acústicos a leste da porta de passagem
  B(M.greige, [5.6, 6.35], [0.3, 2.8], [zB + T, zB + T + 0.03]);

  S("Cozinha: marcenaria de cedro");
  // ---------------------------------------------------------------- Cozinha e ilha
  const kx = W - T; // face interna da parede leste
  B(M.cedar, [6.4, 7.275], [0, 3.16], [zB + T, zB + 0.725], { c: true });            // torre do forno
  B(M.appliance, [6.55, 7.15], [0.8, 1.4], [zB + 0.726, zB + 0.73], { cast: false });
  B(M.appliance, [6.55, 7.15], [1.5, 1.85], [zB + 0.726, zB + 0.73], { cast: false });
  B(M.cedar, [kx - 0.6, kx], [0.1, 0.88], [zB + T, 7.605], { c: true });                // patamar 0,78
  B(M.appliance, [kx - 0.68, kx], [0, 1.85], [7.605, 8.555], { c: true });              // geladeira
  B(M.cedar, [kx - 0.68, kx], [1.85, 3.16], [7.605, 8.555]);
  B(M.cedar, [kx - 0.6, kx], [0.1, 0.88], [8.555, L - 0.12], { c: true });              // bases
  B(M.black, [kx - 0.55, kx], [0, 0.1], [zB + T, L - 0.12]);
  B(M.led, [kx - 0.56, kx - 0.55], [0.02, 0.05], [8.6, L - 0.15], { cast: false });
  B(M.travertine, [kx - 0.62, kx], [0.88, 0.92], [zB + T, 7.605]);
  B(M.travertine, [kx - 0.62, kx], [0.88, 0.92], [8.555, L - 0.12]);
  for (let z = 8.555 + 0.6; z < L - 0.3; z += 0.6) B(M.black, [kx - 0.603, kx - 0.598], [0.12, 0.86], [z - 0.002, z + 0.002], { cast: false }); // juntas das portas
  B(M.black, [kx - 0.603, kx - 0.598], [0.8, 0.806], [8.6, L - 0.15], { cast: false });                                                // puxador cava
  B(M.travertine, [kx - 0.015, kx], [0.92, 1.62], [8.555, L - 0.12]);               // frontão 0,70
  B(M.black, [kx - 0.55, kx - 0.03], [0.92, 0.925], [8.905, 9.205]);                 // indução 2 zonas
  B(M.black, [kx - 0.5, kx - 0.1], [0.86, 0.921], [9.7, 10.15]);                      // cuba
  B(M.black, [kx - 0.07, kx - 0.04], [0.92, 1.2], [9.9, 9.93]);
  B(M.black, [kx - 0.22, kx - 0.04], [1.18, 1.2], [9.9, 9.93]);
  // Aéreos de cedro em dois níveis, coifa embutida, nicho de pedra e baia aberta do ar-condicionado
  const ux = kx - 0.35;
  B(M.cedar, [ux, kx], [1.62, 2.3], [8.555, 9.555]);
  B(M.appliance, [ux - 0.02, ux], [1.62, 1.68], [8.75, 9.35], { cast: false });
  B(M.travertine, [kx - 0.02, kx], [1.62, 2.3], [9.555, 10.25]);
  B(M.led, [ux + 0.02, kx - 0.02], [2.28, 2.295], [9.57, 10.23], { cast: false });
  B(M.cedar, [ux, kx], [1.62, 2.3], [10.25, L - 0.12]);
  B(M.cedar, [ux, kx], [2.34, 3.16], [8.555, 10.25]);
  B(M.cedar, [ux, kx], [2.3, 2.34], [8.555, L - 0.12]);
  B(M.cedar, [ux, kx], [2.3, 3.16], [L - 0.2, L - 0.12]);
  B(M.cedar, [ux, kx], [2.3, 3.16], [10.25, 10.28]);
  B(M.acUnit, [ux + 0.05, kx - 0.03], [2.45, 2.75], [10.38, 11.3]);               // ar-condicionado 18.000 BTU
  B(M.led, [ux + 0.01, ux + 0.05], [1.605, 1.62], [8.56, L - 0.15], { cast: false });
  for (let z = 8.555; z < L - 0.2; z += 0.5) B(M.black, [ux - 0.002, ux], [1.62, 3.16], [z, z + 0.004], { cast: false });
  S("Cozinha: ilha, banquetas e globos");
  // Ilha em dois níveis: trabalho 0,92 do lado da cozinha, bar 1,08 do lado do salão
  RB(M.veneer, [5.24, 6.25], [0.06, 0.88], [7.8, 10.2], 0.3, { c: true });
  B(M.travertine, [5.32, 6.17], [0, 0.06], [7.88, 10.12]);
  B(M.travertine, [5.39, 6.25], [0.88, 0.92], [7.85, 10.15]);
  B(M.travertine, [5.24, 5.39], [0.92, 1.04], [7.8, 10.2]);
  B(M.travertine, [4.94, 5.39], [1.04, 1.08], [7.65, 10.35]);
  B(M.black, [5.55, 6.08], [0.92, 0.935], [8.55, 9.465]);                           // cooktop classe Wolf 36"
  B(M.steel, [5.6, 6.05], [0.935, 0.95], [8.6, 9.2]);                               // chapa teppan
  // Banquetas bouclé
  [8.1, 8.7, 9.3, 9.9].forEach((z) => {
    soft(M.boucle, 4.7, z, 0.2, 0.69, 0.8, 0.045);
    [[-0.12, -0.12], [0.12, -0.12], [-0.12, 0.12], [0.12, 0.12]].forEach(([dx, dz]) => B(M.black, [4.7 + dx - 0.01, 4.7 + dx + 0.01], [0, 0.7], [z + dz - 0.01, z + dz + 0.01]));
    const fr = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.008, 6, 24), M.black); fr.rotation.x = Math.PI / 2; fr.position.set(4.7, 0.28, z); add(fr);
  });
  // Três globos opalinos sobre o bar
  [8.2, 9.0, 9.8].forEach((z) => {
    B(M.black, [5.155, 5.175], [2.08, 3.16], [z - 0.01, z + 0.01]);
    sphere(M.opal, 5.165, 1.95, z, 0.14, { cast: false });
    plight(5.165, 1.8, z, 0.45, 3.5);
  });

  S("Escritório: parede de livros");
  // ---------------------------------------------------------------- Escritório
  // Parede de livros (norte), com a porta escondida numa das baias
  B(M.veneer, [4.0 + T, 6.4], [0, 0.08], [T, 0.47]);
  shelving('x', 4.0 + T, 6.4, T, 0.47, 0.08, H0, [0.08, 0.44, 0.8, 1.16, 1.52, 1.88, 2.24, 2.6, 2.96], { verticals: 0.75 });
  addCol(4.0, 6.4, 0, 0.47);
  S("Escada caracol");
  // Escada caracol no canto nordeste
  const sx = 7.15, sz = 0.88;
  cyl(M.black, sx, sz, 0.05, 0, UP, { c: true, seg: 12 });
  const helix = [];
  for (let i = 0; i < 15; i++) {
    const a = Math.PI * 0.55 + i * (Math.PI * 1.75 / 14);
    const y = (i + 1) * (UP / 15);
    const tread = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.04, 0.24), M.veneer);
    tread.position.set(sx + Math.cos(a) * 0.37, y - 0.02, sz + Math.sin(a) * 0.37);
    tread.rotation.y = -a;
    add(tread);
    helix.push(new THREE.Vector3(sx + Math.cos(a) * 0.72, y + 0.9, sz + Math.sin(a) * 0.72));
  }
  const rail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helix), 80, 0.015, 6), M.black); add(rail);
  helix.forEach((p, i) => { if (i % 2 === 0) B(M.black, [p.x - 0.008, p.x + 0.008], [p.y - 0.9, p.y], [p.z - 0.008, p.z + 0.008], { cast: false }); });
  addCol(sx - 0.75, sx + 0.75, sz - 0.75, sz + 0.75);
  S("Escritório: mesa e cadeira");
  // Mesa: tampo em lâmina, nível flutuante em travertino sobre postes de latão, pé curvo sobre base de pedra
  RB(M.veneer, [4.6, 6.2], [0.72, 0.76], [1.4, 2.15], 0.02, { c: true });
  B(M.travertine, [4.75, 5.55], [0.84, 0.87], [1.48, 1.75]);
  [4.8, 5.5].forEach((x) => B(M.brass, [x - 0.008, x + 0.008], [0.76, 0.84], [1.6, 1.62]));
  RB(M.veneer, [5.7, 6.1], [0.06, 0.72], [1.55, 2.0], 0.18);
  B(M.travertine, [5.66, 6.14], [0, 0.06], [1.51, 2.04]);
  B(M.brass, [4.95, 4.97], [0.76, 1.15], [1.95, 1.97]);
  sphere(M.opal, 4.96, 1.18, 1.96, 0.08, { sy: 0.6, cast: false });
  plight(4.96, 1.1, 1.96, 0.5, 2.5);
  chair(5.4, 1.05, Math.PI, { leg: M.brass });
  S("Escritório: daybed");
  // Daybed azul-tinta na parede leste (cama de hóspede)
  RB(M.ink, [6.95, W - T - 0.02], [0.05, 0.42], [2.1, 4.0], 0.06, { c: true });
  RB(M.whiteLinen, [7.6, W - T - 0.02], [0.42, 0.85], [2.15, 3.95], 0.08);
  [2.55, 3.45].forEach((z) => pillow(M.whiteLinen, 7.76, 1.08, z, 0.14, 0.42, 0.55, { rz: -0.2 }));
  pillow(M.ink, 7.68, 1.02, 3.0, 0.13, 0.32, 0.42, { rz: -0.26 });
  pottedPlant(4.5, 3.45, 0, { h: 1.3, r: 0.2 });
  RB(M.brass, [6.95, 7.6], [0.42, 0.52], [3.6, 3.75], 0.05);
  S("Escritório: estante E-01 e ventilador");
  // Estante funda E-01 com centro giratório (lado do escritório)
  B(M.greige, [4.0 + T, 4.675], [0, 3.2], [3.95, 4.7], { c: true });
  B(M.greige, [4.0 + T, 4.675], [0, 3.2], [5.85, 6.6], { c: true });
  B(M.veneer, [4.0 + T, 4.675], [2.5, 3.2], [4.7, 5.85]);
  shelving('z', 4.7, 5.85, 4.0 + T, 4.675, 0, 2.5, [0.02, 0.5, 0.98, 1.46, 1.94], { verticals: 2 });
  addCol(4.0, 4.675, 4.7, 5.85);
  // Ventilador (o terceiro da casa)
  cyl(M.black, 6.0, 3.3, 0.08, 2.9, 3.0);
  for (let i = 0; i < 3; i++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.01, 0.1), M.veneer); bl.position.set(6.0 + Math.cos(i * 2.09) * 0.35, 2.92, 3.3 + Math.sin(i * 2.09) * 0.35); bl.rotation.y = -i * 2.09; add(bl); }
  B(M.black, [5.99, 6.01], [2.95, H0], [3.29, 3.31]);
  S("Canto do computador");
  // Canto do computador e banho 2
  B(M.veneer, [W - T - 0.6, W - T], [0.72, 0.75], [4.25, 5.2]);
  B(M.veneer, [W - T - 0.6, W - T], [0, 0.6], [4.25, 5.2], { c: true });
  B(M.veneer, [W - T - 0.3, W - T], [1.45, 1.48], [4.25, 5.2]);
  B(M.appliance, [W - T - 0.25, W - T - 0.2], [0.9, 1.25], [4.5, 4.95]);
  S("Banho 2");
  B(M.stoneTile, [6.25, W - T], [0, 0.006], [5.57, zB], { cast: false });
  glazing('x', 6.25, 6.95, 5.88, 0, 2.0, { col: true }); glazing('z', 5.88, zB, 6.95, 0, 2.0, { col: true });
  RB(M.porcelainWhite, [W - T - 0.55, W - T], [0.4, 0.55], [6.05, 6.43], 0.06);
  RB(M.porcelainWhite, [7.35, 7.75], [0.82, 0.9], [5.57, 5.85], 0.03);
  B(M.black, [7.53, 7.57], [0.9, 1.1], [5.58, 5.6]);

  S("Suíte: cama e cabeceira");
  // ---------------------------------------------------------------- Suíte
  B(M.veneer, [T, 0.16], [0, 2.5], [zA + 0.1, zB], { uv: 1.2 });
  for (let z = zA + 0.7; z < zB; z += 0.6) B(M.black, [0.159, 0.163], [0, 2.5], [z, z + 0.006], { cast: false });
  RB(M.boucle, [0.17, 0.3], [0.35, 1.35], [4.03, 6.48], 0.1);
  B(M.led, [0.162, 0.17], [1.34, 1.37], [4.1, 6.41], { cast: false });
  RB(M.boucle, [0.3, 2.3], [0.05, 0.35], [4.45, 6.05], 0.06, { c: true });
  B(M.led, [0.35, 2.25], [0.03, 0.05], [4.5, 6.0], { cast: false });
  RB(M.whiteLinen, [0.32, 2.28], [0.35, 0.55], [4.48, 6.02], 0.08);                       // colchão
  RB(M.whiteLinen, [0.8, 2.33], [0.47, 0.6], [4.43, 6.07], 0.05);                         // edredom caindo nas laterais
  RB(M.whiteLinen, [0.72, 0.87], [0.53, 0.635], [4.43, 6.07], 0.05);                      // dobra do edredom
  RB(M.ink, [1.72, 2.1], [0.59, 0.634], [4.4, 6.1], 0.015);                               // manta azul-tinta
  [4.4, 6.085].forEach((z) => B(M.ink, [1.72, 2.1], [0.4, 0.6], [z, z + 0.015]));
  [4.88, 5.62].forEach((z) => pillow(M.whiteLinen, 0.56, 0.63, z, 0.42, 0.15, 0.66));     // travesseiros
  [4.9, 5.6].forEach((z) => pillow(M.whiteLinen, 0.42, 0.86, z, 0.13, 0.5, 0.62, { rz: 0.25 }));
  pillow(M.ink, 0.62, 0.76, 5.25, 0.12, 0.3, 0.45, { rz: 0.3 });
  [[3.9, 4.38], [6.12, 6.6]].forEach(([z0, z1]) => RB(M.veneer, [0.17, 0.62], [0.4, 0.6], [z0, z1], 0.05));
  [4.14, 6.36].forEach((z) => { B(M.black, [0.495, 0.505], [1.25, 2.5], [z - 0.005, z + 0.005]); sphere(M.opal, 0.5, 1.2, z, 0.08, { cast: false }); });
  S("Suíte: parede da TV e lareira");
  // Parede em frente à cama: centro giratório da E-01 em pedra clara, com TV e lareira
  B(M.travertine, [3.96, 4.0], [0, 2.5], [4.675, 5.825]);
  B(M.tv, [3.945, 3.96], [1.1, 1.66], [4.75, 5.75], { cast: false });
  B(M.screenBlack, [3.94, 3.96], [0.33, 0.52], [4.85, 5.65], { cast: false });
  B(M.fire, [3.935, 3.94], [0.35, 0.45], [4.9, 5.6], { cast: false });
  B(M.led, [3.9, 3.98], [2.46, 2.49], [3.85, zB - 0.05], { cast: false });
  cyl(M.black, 2.0, 5.25, 0.06, 2.35, 2.5);
  for (let i = 0; i < 3; i++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.01, 0.09), M.black); bl.position.set(2.0 + Math.cos(i * 2.09) * 0.3, 2.37, 5.25 + Math.sin(i * 2.09) * 0.3); bl.rotation.y = -i * 2.09; add(bl); }

  S("Closet");
  // ---------------------------------------------------------------- Closet em U e banho da suíte
  B(M.veneer, [T, 0.675], [0, 2.5], [0.825, zA - 0.02], { c: true });
  for (let z = 0.825 + 0.95; z < zA; z += 0.95) B(M.black, [0.675, 0.68], [0, 2.5], [z, z + 0.006], { cast: false });
  RB(M.porcelainWhite, [0.15, 0.75], [0, 0.85], [0.17, 0.8], 0.03, { c: true });
  cyl(M.screenBlack, 0.755, 0.48, 0.17, 0.4, 0.401, { seg: 24 }).rotation.z = Math.PI / 2;
  B(M.travertine, [T, 0.805], [0.92, 0.95], [T, 0.825]);
  [1.5, 1.9, 2.3].forEach((y) => B(M.veneer, [T, 0.475], [y, y + 0.02], [T, 0.825]));
  B(M.veneer, [1.6, 2.05], [0.72, 0.75], [T, 1.125]);
  const mirror = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.015, 8, 48), M.led); mirror.rotation.y = Math.PI / 2; mirror.scale.y = 1.4; mirror.position.set(2.04, 1.45, 0.62); add(mirror, { cast: false });
  B(M.smokeGlass, [2.035, 2.045], [1.02, 1.88], [0.4, 0.84], { cast: false });
  B(M.veneer, [1.5, 2.05], [0, 2.5], [1.2, 1.22]); [0.5, 1.0, 1.5, 2.0].forEach((y) => B(M.veneer, [1.5, 2.05], [y, y + 0.02], [1.2, 2.0]));
  B(M.smokeGlass, [1.75, 2.05], [0, 2.5], [2.8, zA - 0.02], { c: true });
  [0.6, 1.2, 1.8].forEach((y) => B(M.led, [1.78, 2.02], [y, y + 0.01], [2.85, zA - 0.07], { cast: false }));
  S("Banho da suíte");
  B(M.stoneTile, [2.15, 4.0], [0, 0.006], [T, zA], { cast: false });
  RB(M.porcelainWhite, [2.3, 3.9], [0, 0.55], [0.2, 0.95], 0.12, { c: true });
  glazing('x', 3.2, 4.0, 2.4, 0, 2.0); glazing('z', 2.4, zA, 3.2, 0, 2.0);
  RB(M.porcelainWhite, [2.15, 2.55], [0.4, 0.55], [1.4, 1.8], 0.06);
  B(M.travertine, [3.5, 4.0], [0.82, 0.86], [1.3, 2.2]);
  B(M.smokeGlass, [3.98, 3.99], [1.1, 2.0], [1.35, 2.15], { cast: false });

  S("Laje e beiral");
  // ================================================================ LAJE (térreo/superior)
  use('slab');
  B(M.ice, [0, W], [H0, UP], [0, L], { struct: true });
  B(M.black, [0, W], [H0, UP], [L, L + 0.04]);
  B(M.black, [-0.04, 0], [H0, UP], [zB, L + 0.04]);
  B(M.black, [-0.8, 0], [2.95, 3.05], [6.9, 11.6]); // beiral de 0,80 sobre a porta

  // ================================================================ PAVIMENTO SUPERIOR
  use('upper');
  const U = UP;
  // Pisos
  B(M.floorWood, [T, 3.3], [U, U + 0.01], [T, 3.6], { struct: true });
  B(M.stoneTile, [3.4, 4.95], [U, U + 0.01], [T, 3.6], { struct: true });
  B(M.floorWood, [5.05, 6.6], [U, U + 0.01], [T, 3.6], { struct: true });
  B(M.cork, [6.65, W - T], [U, U + 0.01], [1.9, 3.6], { struct: true });
  B(M.deck, [T, W - T], [U, U + 0.02], [3.6, zB], { struct: true });
  B(M.lawn, [T, 7.6], [U, U + 0.04], [zB, L - 0.15], { uv: 2, struct: true });
  // Bloco dos quartos (vão de 3,70): ACM branco gelo até +7,00
  wall('x', 0, W, 0, T, U, TOP, [M.acm, M.greige]);
  wall('z', 0, zA, 0, T, U, TOP, [M.acm, M.greige]);
  wall('z', 0, zA, W - T, W, U, TOP, [M.greige, M.acm]);
  wall('x', T, W - T, 3.6, zA, U, TOP, [M.greige, M.ice], [{ a0: 0.8, a1: 2.6, y0: U, y1: U + 2.1 }, { a0: 5.25, a1: 6.15, y0: U, y1: U + 2.1 }]);
  S("Esquadrias do superior");
  glazing('x', 0.8, 2.6, 3.65, U, U + 2.1, { cols: 2 });
  wall('z', T, 3.6, 3.3, 3.4, U, TOP - 0.3, M.greige, [{ a0: 2.5, a1: 3.3, y0: U, y1: U + 2.1 }]);
  wall('z', T, 3.6, 4.95, 5.05, U, TOP - 0.3, M.greige, [{ a0: 2.5, a1: 3.3, y0: U, y1: U + 2.1 }]);
  wall('z', 1.9, 3.6, 6.55, 6.65, U, TOP - 0.3, M.greige, [{ a0: 2.4, a1: 3.2, y0: U, y1: U + 1.9 }]);
  B(M.veneer, [6.53, 6.67], [U + 1.86, U + 1.9], [2.4, 3.2]);
  S("Guarda da escada");
  // Guarda e portão da escada
  B(M.black, [6.65, W - T], [U + 0.98, U + 1.0], [1.88, 1.92], { c: true });
  for (let x = 6.7; x < W - T; x += 0.11) B(M.black, [x, x + 0.012], [U, U + 1.0], [1.89, 1.91], { cast: false });
  B(M.black, [6.58, 6.62], [U + 0.98, U + 1.0], [0.3, 1.9], { c: true });
  for (let z = 0.35; z < 1.9; z += 0.11) B(M.black, [6.59, 6.61], [U, U + 1.0], [z, z + 0.012], { cast: false });
  S("Forros");
  // Forros e laje de cobertura
  ceil(M.ice, [T, 6.55], [T, 3.6], TOP - 0.3);
  ceil(M.nightBlue, [6.65, W - T], [1.9, 3.6], TOP - 0.3);
  S("Cobertura e caixa d'água");
  use('roof');
  B(M.ice, [0, W], [TOP - 0.3, TOP], [0, zA]);
  cyl(M.ice, 7.25, 1.0, 0.62, TOP, TOP + 0.9); // caixa d'água
  use('upper');
  S("Quarto infantil");
  // Quarto infantil: cama rebaixada na plataforma, painéis acolchoados, guarda-roupa, lua
  B(M.veneer, [T, 2.43], [U, U + 0.28], [T, 2.08], { c: true });
  B(M.veneer, [0.6, 1.9], [U, U + 0.14], [2.08, 2.4]);
  B(M.led, [T, 2.43], [U + 0.27, U + 0.28], [2.075, 2.085], { cast: false });
  RB(M.whiteLinen, [0.3, 2.2], [U + 0.2, U + 0.32], [0.3, 1.2], 0.04);
  pillow(M.terracotta, 0.55, U + 0.39, 0.75, 0.4, 0.13, 0.76);
  B(M.greige, [T, 2.43], [U + 0.28, U + 1.15], [T, 0.17]);
  B(M.greige, [T, 0.17], [U + 0.28, U + 1.15], [T, 2.08]);
  B(M.veneer, [2.7, 3.3], [U, TOP - 0.3], [2.95, 3.58], { c: true });
  B(M.sage, [3.28, 3.3], [U + 1.2, U + 1.9], [0.3, 2.6]);
  B(M.sand, [3.275, 3.28], [U + 1.2, U + 1.55], [0.3, 1.6]);
  sphere(M.opal, 1.6, U + 1.8, 0.6, 0.12, { cast: false });
  S("Banheiro dela");
  // Banheiro dela
  glazing('x', 3.4, 4.95, 1.0, U, U + 2.0);
  RB(M.porcelainWhite, [3.45, 3.85], [U + 0.4, U + 0.55], [2.6, 3.0], 0.06);
  RB(M.veneer, [4.45, 4.95], [U + 0.45, U + 0.75], [2.4, 3.2], 0.03);
  S("Espaço de brincar");
  // Espaço de brincar sob a caixa d'água
  B(M.chalk, [W - T - 0.02, W - T], [U, U + 1.3], [1.95, 3.55]);
  RB(M.sage, [7.35, W - T - 0.02], [U, U + 0.4], [2.0, 3.5], 0.08);
  cyl(M.veneer, 7.05, 2.75, 0.25, U, U + 0.45);
  for (let i = 0; i < 14; i++) sphere(M.led, 6.75 + (i * 0.37) % 1.1, TOP - 0.31, 2.0 + (i * 0.53) % 1.55, 0.015, { cast: false });
  S("Pergolado");
  // Pergolado: vigas, policarbonato, espreguiçadeira, projetor e tela pintada
  for (let x = 0.2; x < W; x += 0.95) B(M.cedar, [x, x + 0.15], [U + 2.0, U + 2.3], [3.6, zB + 0.05]);
  B(M.cedar, [0, W], [U + 2.0, U + 2.3], [zB - 0.1, zB + 0.05]);
  B(M.led, [0.1, W - 0.1], [U + 1.99, U + 2.0], [zB - 0.08, zB - 0.02], { cast: false });
  B(M.polycarb, [0, W], [U + 2.3, U + 2.32], [3.6, zB + 0.1], { cast: false });
  [[0.15, zB - 0.02], [W - 0.15, zB - 0.02]].forEach(([x, z]) => B(M.black, [x - 0.05, x + 0.05], [U, U + 2.0], [z - 0.05, z + 0.05], { c: true }));
  wall('z', 3.6, zB, W - T, W, U, U + 2.3, [M.greige, M.acm]);
  B(M.projGrey, [W - T - 0.01, W - T], [U + 0.6, U + 2.16], [3.85, 6.55], { cast: false });
  const film = B(M.film, [W - T - 0.02, W - T - 0.01], [U + 0.65, U + 2.11], [3.9, 6.5], { cast: false, parent: groups.upper });
  S("Cinema: espreguiçadeira e projetor");
  RB(M.outdoorFabric, [0.3, 3.3], [U, U + 0.3], [4.45, 6.05], 0.05, { c: true });
  RB(M.outdoorFabric, [0.3, 0.55], [U + 0.3, U + 0.62], [4.45, 6.05], 0.1);
  RB(M.outdoorFabric, [0.55, 3.3], [U + 0.3, U + 0.62], [4.45, 4.7], 0.1);
  pillow(M.ink, 0.8, U + 0.5, 4.86, 0.42, 0.38, 0.13, { rx: -0.3 });
  pillow(M.sage, 1.32, U + 0.5, 4.86, 0.42, 0.38, 0.13, { rx: -0.3 });
  B(M.travertine, [1.2, 2.4], [U + 0.31, U + 0.35], [6.12, 6.52]);
  B(M.black, [1.25, 2.35], [U, U + 0.31], [6.2, 6.44]);
  B(M.black, [4.0, 4.3], [U + 1.95, U + 2.05], [5.05, 5.35]);
  B(M.black, [4.14, 4.16], [U + 2.05, U + 2.3], [5.19, 5.21]);
  // Cone do projetor (só à noite)
  const beamGeo = new THREE.ConeGeometry(0.9, 3.6, 4, 1, true);
  beamGeo.rotateZ(Math.PI / 2); beamGeo.rotateX(Math.PI / 4);
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe9c4, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.set(5.95, U + 1.55, 5.2); beam.scale.set(1, 1.15, 2.05);
  add(beam, { cast: false, receive: false, skip: true });
  S("Terraço: braseiro, pufes e lampiões");
  // Terraço gramado: braseiro sobre disco de pedra, pufes, lampiões, laje de pedra (Exterior 3)
  B(M.paleTile, [6.6, 7.55], [U, U + 0.05], [zB + 0.1, 9.1]);
  cyl(M.travertine, 3.6, 9.3, 1.0, U, U + 0.05, { seg: 48 });
  cyl(M.black, 3.6, 9.3, 0.45, U + 0.05, U + 0.38, { rTop: 0.5, c: true });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.45, 8), M.fire); flame.position.set(3.6, U + 0.55, 9.3); add(flame, { cast: false });
  [[2.4, 8.9], [2.6, 10.1], [4.8, 9.8]].forEach(([x, z]) => soft(M.outdoorFabric, x, z, 0.27, U, U + 0.42, 0.09, { c: true }));
  [[0.5, 7.0], [0.5, 11.2], [7.2, 11.2], [6.0, 7.0]].forEach(([x, z]) => { B(M.black, [x - 0.08, x + 0.08], [U, U + 0.32], [z - 0.08, z + 0.08]); B(M.opal, [x - 0.05, x + 0.05], [U + 0.06, U + 0.26], [z - 0.05, z + 0.05], { cast: false }); });
  S("Esquadrias do superior");
  // Vidro frontal: dois painéis de 3,78 × 2,00
  glazing('x', T, 7.6, L - 0.1, U, U + 2.0, { cols: 2 });
  S("Guarda de cabos");
  // Guarda de cabos a oeste (lado do lote 40)
  for (let z = zB; z <= L - 0.1; z += 1.2) B(M.black, [0.03, 0.09], [U, U + 2.0], [z, z + 0.05]);
  for (let y = U + 0.45; y <= U + 2.0; y += 0.11) B(M.black, [0.055, 0.065], [y, y + 0.006], [zB, L - 0.1], { cast: false });
  B(M.glass, [0.05, 0.07], [U, U + 0.45], [zB, L - 0.1], { cast: false });
  addCol(0, 0.12, zB, L, 'upper');
  S("Parede de arte");
  // Parede de arte: caixa de luz 4,80 × 2,00 × 0,26 com o bando em cinco camadas
  const ax0 = 7.6, ax1 = W;
  B(M.blackAcm, [ax1 - 0.03, ax1], [U, U + 2.0], [zB + 0.05, L - 0.1]);
  B(M.black, [ax0 - 0.03, ax1], [U + 2.0, U + 2.1], [zB, L - 0.05]);
  B(M.black, [ax0 - 0.03, ax0 + 0.05], [U, U + 0.1], [zB + 0.05, L - 0.1]);
  B(M.black, [ax0 - 0.03, ax1], [U, U + 2.1], [zB, zB + 0.05]);
  B(M.black, [ax0 - 0.03, ax1], [U, U + 2.1], [L - 0.1, L - 0.05]);
  const artW = L - 0.1 - (zB + 0.05), artZ = (zB + 0.05 + L - 0.1) / 2;
  vplane(M.artBack, '-x', ax1 - 0.035, [artZ - artW / 2, artZ + artW / 2], [U + 0.1, U + 2.0]);
  M.artLayers.forEach((m, i) => vplane(m, '-x', ax1 - 0.08 - i * 0.05, [artZ - artW / 2 + 0.05, artZ + artW / 2 - 0.05], [U + 0.12, U + 1.98]));
  B(M.glass, [ax0, ax0 + 0.01], [U + 0.1, U + 2.0], [zB + 0.05, L - 0.1], { cast: false });
  [zB + 0.05 + artW * 0.25, zB + 0.05 + artW * 0.75].forEach((z) => B(M.black, [ax0 + 0.01, ax0 + 0.04], [U + 0.1, U + 2.0], [z - 0.01, z + 0.02]));
  addCol(ax0 - 0.05, ax1, zB, L, 'upper');
  B(M.ice, [W - T, W], [U, U + 2.1], [zB, L]); // divisa atrás da caixa

  S("Rua e acesso");
  // ================================================================ TERRENO, ACESSO E QUINTAL
  use('site');
  const lotShape = (pts, y, mat, uv = 2) => {
    const sh = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
    const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2);
    worldUV(g, uv);
    const m = new THREE.Mesh(g, mat); m.position.y = y; return add(m, { cast: false, struct: true });
  };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), M.terrain);
  worldUV(ground.geometry, 4); ground.position.set(3, G - 0.03, 8); add(ground, { cast: false, struct: true, skip: true });
  // Lote 39: 10,00 m no fundo, 19,79 m a oeste, 25,29 m a leste
  lotShape([[-2, -5], [W, -5], [W, 20.29], [-2, 14.79]], G - 0.005, M.grass);
  // Acesso em epóxi preto, com uma linha fina como desenho
  lotShape([[-2, L], [W, L], [W, 20.29], [-2, 14.79]], G + 0.005, M.epoxy, 4);
  const lineGeo = new THREE.BoxGeometry(10.6, 0.004, 0.03); const line = new THREE.Mesh(lineGeo, M.paleTile);
  line.position.set(3, G + 0.01, 15.9); line.rotation.y = -Math.atan2(5.5, 10); add(line, { cast: false });
  // Rua (o alinhamento corre em ângulo: recuo de 3 m a oeste e 8,5 m a leste)
  const ang = Math.atan2(5.5, 10);
  const street = new THREE.Mesh(new THREE.BoxGeometry(60, 0.02, 7), M.asphalt);
  worldUV(street.geometry, 3);
  street.position.set(3 + Math.sin(ang) * 0 - Math.sin(ang) * 4.3, G - 0.01, 17.54 + Math.cos(ang) * 4.3);
  street.rotation.y = -ang; add(street, { cast: false });
  const curb = new THREE.Mesh(new THREE.BoxGeometry(60, 0.12, 0.15), M.concrete);
  curb.position.set(3 - Math.sin(ang) * 0.65, G + 0.03, 17.54 + Math.cos(ang) * 0.65); curb.rotation.y = -ang; add(curb);
  S("Árvore da frente");
  // Árvore da frente, num quadrado recortado no preto do acesso
  B(M.soil, [6.4, 7.6], [G, G + 0.02], [17.6, 18.8], { cast: false });
  tree(7.0, 18.2, G, { h: 4.2, r: 1.4, trunk: 0.14 });
  S("Deck e faixa oeste");
  // Faixa oeste (2 m): deck, pisantes com grama-preta entre meios-fios, renque de podocarpos
  B(M.deck, [-2, 0], [G, 0], [zB, L]);
  B(M.deck, [-2, 0], [G, G + 0.15], [L, L + 0.32]);
  B(M.led, [-1.95, -0.05], [G + 0.12, G + 0.15], [L + 0.32, L + 0.325], { cast: false });
  B(M.concrete, [-1.45, -1.4], [G, G + 0.06], [-2.5, zB]);
  B(M.concrete, [-0.6, -0.55], [G, G + 0.06], [-2.5, zB]);
  B(M.hedge, [-1.4, -0.6], [G, G + 0.01], [-2.5, zB], { cast: false });
  for (let z = -2.2; z < zB - 0.2; z += 0.62) RB(M.paleTile, [-1.25, -0.75], [G, G + 0.04], [z, z + 0.36], 0.03);
  B(M.soil, [-1.98, -1.43], [G, G + 0.02], [-2.8, 6.2], { cast: false });
  for (let i = 0; i < 11; i++) tree(-1.72, -2.4 + i * 0.8, G, { kind: 'column', h: 2.6, r: 0.3, mat: M.hedge });
  B(M.hedge, [-2.02, -1.96], [G, 1.6], [zB, L]); // jasmim-estrela nos arames
  // Vasos pretos com podocarpo no deck
  [[-1.55, 6.95], [-1.55, 11.3]].forEach(([x, z]) => { cyl(M.black, x, z, 0.22, 0, 0.55, { rTop: 0.25 }); tree(x, z, 0.55, { kind: 'column', h: 1.1, r: 0.17, mat: M.hedge }); });
  // Teto retrátil sobre o deck (sobre uma coluna)
  B(M.outdoorFabric, [-1.95, -0.8], [2.9, 2.93], [6.9, 11.6], { cast: true });
  B(M.black, [-1.95, -1.88], [0, 2.95], [11.5, 11.57], { c: true });
  S("Parede de trepadeira");
  // Parede de trepadeira (pergolado oeste)
  B(M.vine, [-0.14, -0.02], [G, H0], [zA, zB]);
  B(M.vine, [-0.14, -0.02], [H0, 5.6], [zA, zB], { parent: groups.upper });
  S("Deck e faixa oeste");
  // Arandela na pedra junto à porta
  B(M.black, [-0.1, -0.07], [1.75, 2.05], [7.08, 7.14]);
  // Lote 40 (vizinho, casa em obra): só o terreno
  lotShape([[-12, -5], [-2, -5], [-2, 14.79], [-12, 9.29]], G - 0.004, M.soil, 3);
  S("Cercas vivas");
  // Cercas vivas: fundos e leste do quintal, oeste do lote
  B(M.hedge, [-2.05, W], [G, 1.8], [-5.08, -5]);
  B(M.hedge, [-2.08, -2.0], [G, 1.8], [-5, zB]);
  B(M.hedge, [W, W + 0.08], [G, 1.8], [-5, 0]);

  S("Área coberta dos fundos");
  // Fundos: piso claro sob a cobertura, cobertura com calhas, grill, lavanderia de serviço, mesa
  B(M.paleTile, [0, W], [G, 0], [-2.55, 0], { uv: 1.2 });
  B(M.ice, [0, W], [2.85, 3.0], [-2.6, 0]);
  B(M.black, [0, W], [2.85, 3.0], [-2.64, -2.6]);
  B(M.led, [0.05, W - 0.05], [2.83, 2.85], [-0.12, -0.08], { cast: false });
  [0.12, 3.95, W - 0.12].forEach((x) => B(M.black, [x - 0.05, x + 0.05], [0, 2.85], [-2.6, -2.5], { c: true }));
  S("Grill e lavanderia de serviço");
  B(M.cedar, [6.45, W - 0.05], [0, 0.88], [-0.6, 0], { c: true });
  B(M.travertine, [6.43, W - 0.05], [0.88, 0.92], [-0.62, 0]);
  B(M.black, [7.3, 7.65], [0.85, 0.921], [-0.45, -0.15]);
  sphere(new THREE.MeshStandardMaterial({ color: 0x23402c, roughness: 0.4 }), 5.95, 0.95, -0.85, 0.32, { sy: 1.25 });
  B(M.black, [5.75, 6.15], [0, 0.6], [-1.05, -0.65]);
  B(M.cedar, [0.15, 0.85], [0, 1.12], [-0.6, 0], { c: true });
  B(M.cedar, [0.85, 2.45], [0, 0.9], [-0.6, 0], { c: true });
  B(M.travertine, [0.13, 2.47], [0.9, 0.93], [-0.62, 0]);
  B(M.travertine, [0.13, 0.87], [1.12, 1.15], [-0.62, 0]);
  S("Mesa do quintal");
  B(M.veneer, [2.6, 4.2], [0.72, 0.76], [-1.9, -1.0]);
  B(M.black, [3.38, 3.42], [0, 0.72], [-1.47, -1.43]);
  [[2.75, -2.15], [4.05, -2.15], [2.75, -0.75], [4.05, -0.75]].forEach(([x, z]) => RB(M.outdoorFabric, [x - 0.2, x + 0.2], [0, 0.45], [z - 0.2, z + 0.2], 0.12));
  B(M.black, [3.39, 3.41], [2.0, 2.85], [-1.46, -1.44]);
  sphere(M.opal, 3.4, 1.9, -1.45, 0.16, { sy: 0.55, cast: false });
  S("Ofurô e palmeiras");
  // Ofurô (~2 × 2) no canto noroeste, com água iluminada; palmeiras-areca atrás
  RB(new THREE.MeshStandardMaterial({ color: 0x6b6f73, roughness: 0.6 }), [-1.9, 0.1], [G, 0.65], [-4.9, -2.9], 0.12, { c: true });
  B(M.water, [-1.8, 0.0], [0.55, 0.6], [-4.8, -3.0], { cast: false });
  [[-1.6, -4.85], [-0.8, -4.85], [0.1, -4.85]].forEach(([x, z]) => tree(x, z, G, { kind: 'palm', h: 2.4, trunk: 0.05 }));
  S("Jabuticabeira e pitangueira");
  tree(2.5, -4.2, G, { h: 3.2, r: 1.1, trunk: 0.12 });   // jabuticabeira
  tree(5.8, -4.6, G, { h: 2.4, r: 0.7, trunk: 0.08, mat: M.treeLight }); // pitangueira

  // ================================================================ LUZES DA NOITE (2700 K)
  plight(2.3, 2.6, 8.9, 1.6, 7);                  // lustre de anéis (preenchimento)
  spot(2.3, 2.6, 8.9, 2.3, 0, 9.05, 2.3, 6, 1.0, { shadow: true }); // facho do lustre: sombra do sofá e da poltrona no piso
  plight(1.85, 0.55, 7.6, 2.5, 3.5, 0xff8a3a);    // lareira do console
  plight(0.45, 2.9, 7.6, 0.35, 2.4);              // nichos
  plight(4.2, 2.9, 7.6, 0.35, 2.4);
  plight(7.4, 1.5, 9.9, 0.4, 2.6);               // sob os aéreos
  plight(5.2, 1.9, 0.9, 2.2, 4.5);                // parede de livros
  plight(1.2, 2.2, 5.25, 0.45, 3.0);              // halo da cabeceira
  plight(3.0, 1.3, 4.1, 0.5, 2.6);                // parede-lanterna
  plight(3.7, 0.55, 5.25, 0.8, 2.5, 0xff8a3a);    // lareira da suíte
  plight(1.1, 2.2, 2.0, 0.9, 3.0);                // closet
  spot(3.4, 1.85, -1.45, 3.4, G, -1.45, 2.6, 5, 1.15, { shadow: true }); // pendente do quintal: sombra da mesa e dos pufes
  plight(-0.9, 0.6, -3.9, 1.6, 3.2, 0x9fe0e8);    // ofurô
  plight(2.5, 0.3, -3.4, 1.2, 4.0);               // jabuticabeira
  plight(-0.45, 2.0, 7.1, 1.2, 3.2);              // luz na porta
  plight(-0.9, 1.5, 10.3, 2.0, 4.5);              // janela-luminária sobre o deck
  plight(2.5, U + 1.8, 5.2, 1.6, 5);              // vigas do pergolado
  plight(6.0, U + 1.8, 5.2, 1.2, 5);
  plight(3.6, U + 0.9, 9.3, 2.2, 6, 0xff8a3a);    // braseiro
  plight(6.2, U + 2.6, 9.15, 0.25, 3, 0xffd9a0);  // parede de arte (rebatimento)
  plight(1.6, U + 1.6, 0.9, 0.6, 3);              // lua do quarto infantil
  spot(7.0, G + 0.1, 19.4, 7.0, G + 3.0, 17.9, 14.0, 8, 0.9, { penumbra: 0.8 }); // árvore da frente (embutido no chão)
  B(M.led, [6.97, 7.03], [G + 0.02, G + 0.03], [19.07, 19.13], { cast: false, parent: groups.site });

  // ---- luz pintada (decalques), barata: jardim, fachada, terraço
  use('ground');
  decal('pool', 4.96, 0.012, 1.96, 1.6, 1.6, '+y', 0.45);                                           // luminária da mesa do escritório
  decal('wash', 0.167, 1.95, 5.25, 2.9, 1.2, '+x', 0.6);                                             // halo da fita sobre a cabeceira
  use('site');
  // balizadores da faixa oeste: poças sobre os pisantes
  [-1.6, 0.6, 2.8, 5.0].forEach((z) => {
    B(M.led, [-1.98, -1.94], [G + 0.18, G + 0.24], [z - 0.03, z + 0.03], { cast: false });
    decal('pool', -1.5, G + 0.012, z, 1.3, 1.3, '+y', 0.9);
  });
  [-0.6, 1.6, 3.8, 5.9].forEach((x) => decal('wash', x, G + 0.9, -4.99, 1.4, 1.8, '+z', 1.0, 0xffc98a)); // cerca viva dos fundos
  [4.4, 6.0].forEach((z) => decal('wash', -0.145, 1.7, z, 1.3, 4.0, '-x', 1.1, 0xffd29a));            // parede de trepadeira
  decal('pool', -0.075, 1.6, 7.11, 1.2, 1.6, '-x', 0.8);                                             // arandela da porta na pedra
  decal('pool', -0.9, G + 0.012, 7.4, 1.8, 1.8, '+y', 0.6);                                          // chão em frente à porta
  decal('pool', 3.4, G + 0.012, -1.45, 2.4, 2.4, '+y', 0.35);                                        // reforço do pendente (celular)
  decal('pool', 7.0, G + 0.03, 18.2, 2.2, 2.2, '+y', 0.7);                                           // pé da árvore da frente
  use('upper');
  [[0.5, 7.0], [0.5, 11.2], [7.2, 11.2], [6.0, 7.0]].forEach(([x, z]) => decal('pool', x, U + 0.012, z, 1.5, 1.5, '+y', 0.9)); // lampiões
  decal('pool', 3.6, U + 0.062, 9.3, 3.2, 3.2, '+y', 0.8, 0xff8a3a);                                // braseiro
  use('ground');
  [8.2, 9.0, 9.8].forEach((z) => decal('pool', 5.165, 0.935, z, 0.9, 0.9, '+y', 0.5));              // globos sobre o balcão
  use('site');

  // Lavagens de luz na fachada oeste (A3)
  [1.0, 2.7].forEach((z) => vplane(M.glowStrip, '-x', -0.02, [z - 0.55, z + 0.55], [G, 4.6], { parent: groups.site, skip: true }));

  // Livros instanciados
  const bookGeo = new THREE.BoxGeometry(1, 1, 1);
  const palette = ['#efe9dc', '#d9cdb5', '#b8a888', '#2b3a55', '#6f2f24', '#1f2d55', '#8a6a3c', '#3c4a3a', '#c9b89a', '#a33b2b', '#e8e2d2', '#5b5a57'];
  const byParent = new Map();
  books.forEach((b) => { const k = b.parent.uuid + '|' + b.sec; if (!byParent.has(k)) byParent.set(k, []); byParent.get(k).push(b); });
  byParent.forEach((list) => {
    const par = list[0].parent;
    const im = new THREE.InstancedMesh(bookGeo, new THREE.MeshStandardMaterial({ roughness: 0.8 }), list.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
    list.forEach((b, i) => {
      if (b.axis === 'x') { p.set(b.p, b.y, b.t); s.set(b.bw, b.bh, b.bd); q.setFromEuler(new THREE.Euler(0, 0, b.lean)); }
      else { p.set(b.t, b.y, b.p); s.set(b.bd, b.bh, b.bw); q.setFromEuler(new THREE.Euler(b.lean, 0, 0)); }
      m4.compose(p, q, s); im.setMatrixAt(i, m4);
      im.setColorAt(i, c.set(palette[(Math.random() * palette.length) | 0]));
    });
    im.castShadow = true; im.receiveShadow = true; im.userData.sec = list[0].sec; im.name = 'Livros';
    par.add(im);
  });

  leafCards();

  // Anti "flick" (z-fighting): faces coplanares de caixas diferentes, viradas para o mesmo lado e sobrepostas,
  // brigam na tela. A peça de face menor é afastada 1,5 mm na direção da face.
  const nudged = fixCoplanar(Object.values(groups));
  if (nudged) console.info(`Kiver: ${nudged} peças afastadas para evitar z-fighting`);

  return { groups, colliders, lights, pools, screen, film, beam, winW };
}

function fixCoplanar(roots) {
  const faces = new Map(), move = new Map();
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  roots.forEach((r) => r.updateMatrixWorld(true));
  roots.forEach((r) => r.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const t = o.geometry.type;
    if (t !== 'BoxGeometry' && t !== 'RoundedBoxGeometry') return;
    o.matrixWorld.decompose(p, q, sc);
    if (Math.abs(Math.abs(q.w) - 1) > 1e-6 || Math.abs(sc.x - 1) + Math.abs(sc.y - 1) + Math.abs(sc.z - 1) > 1e-6) return;
    o.geometry.computeBoundingBox();
    const bb = o.geometry.boundingBox.clone().translate(p), lo = bb.min.toArray(), hi = bb.max.toArray();
    for (let ax = 0; ax < 3; ax++) {
      const [u, v] = [0, 1, 2].filter((k) => k !== ax);
      [[-1, lo[ax]], [1, hi[ax]]].forEach(([sg, c]) => {
        const key = ax + '|' + sg + '|' + Math.round(c * 1000);
        if (!faces.has(key)) faces.set(key, []);
        faces.get(key).push({ o, ax, sg, u0: lo[u], u1: hi[u], v0: lo[v], v1: hi[v], area: (hi[u] - lo[u]) * (hi[v] - lo[v]) });
      });
    }
  }));
  faces.forEach((list) => {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (a.o === b.o) continue;
      if (Math.min(a.u1, b.u1) - Math.max(a.u0, b.u0) <= 1e-4 || Math.min(a.v1, b.v1) - Math.max(a.v0, b.v0) <= 1e-4) continue;
      const sm = a.area <= b.area ? a : b;
      if (!move.has(sm.o)) move.set(sm.o, [0, 0, 0]);
      move.get(sm.o)[sm.ax] = sm.sg * 0.0015;
    }
  });
  move.forEach((d, o) => { o.position.x += d[0]; o.position.y += d[1]; o.position.z += d[2]; });
  return move.size;
}
