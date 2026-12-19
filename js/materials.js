// Materiais e texturas procedurais (canvas), na paleta do Walk-through da Residência Kiver.
import * as THREE from 'three';

const rnd = (() => { let s = 1234567; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();

function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}

function tex(c, { srgb = true, repeat = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// Mapa de relevo (normal map) tirado da própria textura: o claro/escuro vira altura (Sobel).
// Dá juntas nas tábuas, veio na madeira, poros na pedra e trama no tecido sem modelar nada.
function normalFrom(src, strength = 2, blur = 1) {
  const w = Math.min(src.width, 512), h = Math.min(src.height, 512);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (blur) g.filter = `blur(${blur}px)`;
  g.drawImage(src, 0, 0, w, h); g.filter = 'none';
  const d = g.getImageData(0, 0, w, h).data, H = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) H[i] = (d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114) / 255;
  const out = g.createImageData(w, h), o = out.data, at = (x, y) => H[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
    const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
    let nx = -dx * strength, ny = dy * strength, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (y * w + x) * 4; o[i] = (nx * 0.5 + 0.5) * 255; o[i + 1] = (ny * 0.5 + 0.5) * 255; o[i + 2] = (nz * 0.5 + 0.5) * 255; o[i + 3] = 255;
  }
  g.putImageData(out, 0, 0);
  return tex(c, { srgb: false });
}

const hex = (h) => '#' + new THREE.Color(h).getHexString();
function shade(color, k) {
  const c = new THREE.Color(color);
  c.offsetHSL(0, 0, k);
  return hex(c);
}

// Tábuas de madeira: listras horizontais (u ao longo da tábua).
function planks(base, { rows = 8, grain = 0.06, gap = '#00000033', len = 3 } = {}) {
  return canvas(1024, 1024, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      let x = -rnd() * w / len;
      while (x < w) {
        const pw = w / len * (0.7 + rnd() * 0.6);
        g.fillStyle = shade(base, (rnd() - 0.5) * grain * 2);
        g.fillRect(x, r * rh, pw, rh);
        // veios
        g.globalAlpha = 0.18;
        for (let i = 0; i < 9; i++) {
          g.strokeStyle = shade(base, -0.08 - rnd() * 0.06);
          g.lineWidth = 0.6 + rnd() * 1.4;
          g.beginPath();
          const y = r * rh + rnd() * rh;
          g.moveTo(x, y);
          for (let k = 1; k <= 6; k++) g.lineTo(x + pw * k / 6, y + (rnd() - 0.5) * 6);
          g.stroke();
        }
        g.globalAlpha = 1;
        g.fillStyle = gap; g.fillRect(x, r * rh, 2, rh);
        x += pw;
      }
      g.fillStyle = gap; g.fillRect(0, r * rh, w, 2);
    }
  });
}

// Lâmina de madeira com veio vertical.
function veneer(base, { strength = 0.07, lines = 140 } = {}) {
  return canvas(512, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < lines; i++) {
      g.strokeStyle = shade(base, (rnd() - 0.6) * strength * 2);
      g.globalAlpha = 0.35;
      g.lineWidth = 0.5 + rnd() * 2.5;
      const x = rnd() * w;
      g.beginPath(); g.moveTo(x, 0);
      for (let y = 0; y <= h; y += 32) g.lineTo(x + Math.sin(y / 60 + i) * 3, y);
      g.stroke();
    }
    g.globalAlpha = 1;
  });
}

// Porcelanato travertino, veio horizontal.
function travertine(base) {
  return canvas(1024, 1024, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      g.strokeStyle = shade(base, (rnd() - 0.5) * 0.12);
      g.globalAlpha = 0.25 + rnd() * 0.3;
      g.lineWidth = 1 + rnd() * 6;
      const y = rnd() * h;
      g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= w; x += 64) g.lineTo(x, y + Math.sin(x / 140 + i) * 4 + (rnd() - 0.5) * 3);
      g.stroke();
    }
    g.globalAlpha = 0.35;
    for (let i = 0; i < 260; i++) {
      g.fillStyle = shade(base, -0.12);
      g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 2 + rnd() * 6, 0.8 + rnd() * 1.5, 0, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
    // juntas das lastras (1,00 m)
    g.fillStyle = '#00000030';
    g.fillRect(0, 0, 3, h); g.fillRect(0, 0, w, 3);
  });
}

function noise(base, { amp = 0.08, n = 9000, size = 3, sat = 0 } = {}) {
  return canvas(512, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) {
      const c = new THREE.Color(base);
      c.offsetHSL((rnd() - 0.5) * sat, 0, (rnd() - 0.5) * amp * 2);
      g.fillStyle = hex(c);
      const s = rnd() * size + 0.5;
      g.fillRect(rnd() * w, rnd() * h, s, s);
    }
  });
}

function tiles(base, joint = '#00000022', n = 2) {
  return canvas(512, 512, (g, w, h) => {
    g.drawImage(noise(base, { amp: 0.03, n: 3000 }), 0, 0);
    g.fillStyle = joint;
    for (let i = 0; i <= n; i++) { g.fillRect(i * w / n - 1, 0, 2, h); g.fillRect(0, i * h / n - 1, w, 2); }
  });
}

function stoneBlocks(base) {
  return canvas(512, 512, (g, w, h) => {
    g.drawImage(noise(base, { amp: 0.05, n: 6000 }), 0, 0);
    g.fillStyle = '#00000020';
    const rows = 6;
    for (let r = 0; r < rows; r++) {
      g.fillRect(0, r * h / rows, w, 2);
      const off = (r % 2) * w / 4;
      for (let x = off; x < w; x += w / 2) g.fillRect(x, r * h / rows, 2, h / rows);
    }
  });
}

function leaves(base, dark) {
  return canvas(512, 512, (g, w, h) => {
    g.fillStyle = dark; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const c = new THREE.Color(base); c.offsetHSL((rnd() - 0.5) * 0.04, 0, (rnd() - 0.5) * 0.18);
      g.fillStyle = hex(c);
      g.beginPath();
      g.ellipse(rnd() * w, rnd() * h, 3 + rnd() * 6, 2 + rnd() * 3, rnd() * 3, 0, 7);
      g.fill();
    }
  });
}

// Parede de arte: o bando de pássaros + a linha de luz em forma de onda sonora.
function birdPath(g, x, y, s, rot) {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s);
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(-10, -9, -24, -6);
  g.quadraticCurveTo(-12, -2, -4, 2);
  g.lineTo(-7, 8);
  g.quadraticCurveTo(0, 4, 5, 6);
  g.quadraticCurveTo(14, -4, 26, -14);
  g.quadraticCurveTo(12, -6, 4, -1);
  g.closePath();
  g.restore();
}
function mothPath(g, x, y, s, rot) {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s);
  g.beginPath();
  g.ellipse(-7, -4, 8, 6, -0.5, 0, 7); g.ellipse(7, -4, 8, 6, 0.5, 0, 7);
  g.ellipse(-5, 5, 5, 4, -0.3, 0, 7); g.ellipse(5, 5, 5, 4, 0.3, 0, 7);
  g.restore();
}

export function artLayer(seed, count, scale, color) {
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  return canvas(2048, 854, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = color;
    const cx = w * 0.56, cy = h * 0.5;
    for (let i = 0; i < count; i++) {
      // fluxo vindo do lado coberto (esquerda) girando em torno de um ponto brilhante
      const t = r();
      const ang = t * Math.PI * 2.4 + r() * 0.6;
      const rad = 80 + (1 - t) * w * 0.48 * (0.6 + r() * 0.5);
      const x = cx + Math.cos(ang) * rad * 1.1 - (1 - t) * 300;
      const y = cy + Math.sin(ang) * rad * 0.42;
      const sz = scale * (0.6 + r() * 0.8);
      if (r() < 0.25) mothPath(g, x, y, sz, r() * 6);
      else birdPath(g, x, y, sz, ang + Math.PI / 2 + (r() - 0.5));
      g.fill();
    }
  });
}

export function artBack(night) {
  return canvas(2048, 854, (g, w, h) => {
    if (night) {
      const grad = g.createRadialGradient(w * 0.56, h * 0.5, 20, w * 0.56, h * 0.5, w * 0.6);
      grad.addColorStop(0, '#ffe7b8'); grad.addColorStop(0.45, '#d9a35c'); grad.addColorStop(1, '#6e4a26');
      g.fillStyle = grad;
    } else g.fillStyle = '#f2efe8';
    g.fillRect(0, 0, w, h);
    // onda sonora
    g.fillStyle = night ? '#fffaf0' : '#c9c0b0';
    g.beginPath();
    const y0 = h * 0.5;
    g.moveTo(40, y0);
    const pts = [];
    for (let x = 40; x <= w - 40; x += 6) {
      const env = Math.exp(-Math.pow((x - w * 0.52) / 120, 2)) * 1 + Math.exp(-Math.pow((x - w * 0.8) / 50, 2)) * 0.55 + Math.exp(-Math.pow((x - w * 0.28) / 70, 2)) * 0.4;
      const a = 6 + env * 230 * (0.55 + 0.45 * Math.abs(Math.sin(x * 0.21)));
      pts.push([x, a]);
    }
    pts.forEach(([x, a]) => g.lineTo(x, y0 - a));
    for (let i = pts.length - 1; i >= 0; i--) g.lineTo(pts[i][0], y0 + pts[i][1] * 0.7);
    g.closePath(); g.fill();
  });
}

function sunsetPicture() {
  return canvas(1024, 576, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#2b2f55'); sky.addColorStop(0.55, '#c9754a'); sky.addColorStop(1, '#f2b36b');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fbe6b8'; g.beginPath(); g.arc(w * 0.66, h * 0.46, 60, 0, 7); g.fill();
    g.fillStyle = '#3a2430';
    g.beginPath(); g.moveTo(0, h * 0.72);
    for (let x = 0; x <= w; x += 32) g.lineTo(x, h * 0.7 + Math.sin(x / 90) * 30 + Math.sin(x / 33) * 8);
    g.lineTo(w, h); g.lineTo(0, h); g.fill();
  });
}

function glowStrip() {
  return canvas(16, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#ffd9a0'); grad.addColorStop(1, '#ffd9a000');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  });
}

export function makeMaterials({ hq = true } = {}) {
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, ...o });
  // No computador: material físico (brilho aveludado nos tecidos, verniz nos pisos). No celular, o padrão.
  const phys = (o) => (hq ? new THREE.MeshPhysicalMaterial({ roughness: 0.8, metalness: 0, ...o }) : std(o));
  const T = {
    floorWood: tex(planks('#c08a57', { rows: 6, len: 2.5 })),
    darkPlank: tex(planks('#4a2c20', { rows: 10, len: 1.5, grain: 0.04 })),
    copaiba: tex(planks('#8a5230', { rows: 10, len: 1.5 })),
    deck: tex(planks('#8a6446', { rows: 6, len: 1.6 })),
    veneer: tex(veneer('#c99a66')),
    cedar: tex(veneer('#5c2f22', { strength: 0.1 })),
    travertine: tex(travertine('#dccbb0')),
    greige: tex(noise('#d9d0c1', { amp: 0.015, n: 4000 })),
    ice: tex(noise('#ecebe6', { amp: 0.012, n: 3000 })),
    boucle: tex(noise('#ece6dc', { amp: 0.06, n: 14000, size: 2 })),
    ink: tex(noise('#1f2d55', { amp: 0.05, n: 9000, size: 2 })),
    grass: tex(noise('#5d8a3e', { amp: 0.12, n: 26000, size: 2, sat: 0.04 })),
    lawn: tex(noise('#6f9a48', { amp: 0.12, n: 26000, size: 2, sat: 0.04 })),
    epoxy: tex(noise('#151515', { amp: 0.025, n: 6000, size: 1.5 })),
    paleTile: tex(tiles('#d8d2c6')),
    stoneTile: tex(tiles('#e2dccf', '#00000018', 3)),
    jerusalem: tex(stoneBlocks('#e3dccb')),
    vine: tex(leaves('#4f7a32', '#1f3517')),
    hedge: tex(leaves('#3f6b2c', '#18301a')),
    gravel: tex(noise('#a9a293', { amp: 0.2, n: 20000, size: 3 })),
    soil: tex(noise('#8a7b66', { amp: 0.12, n: 9000, size: 3 })),
    asphalt: tex(noise('#3b3b3d', { amp: 0.08, n: 16000, size: 2 })),
    terrain: tex(noise('#8d9a6e', { amp: 0.1, n: 16000, size: 3, sat: 0.03 })),
  };

  const N = {};
  [['floorWood', 3, 1], ['darkPlank', 3, 1], ['copaiba', 3, 1], ['deck', 4, 1], ['veneer', 1.5, 1], ['cedar', 2, 1],
    ['travertine', 2.5, 1], ['boucle', 5, 0], ['ink', 5, 0], ['grass', 3, 0], ['lawn', 3, 0], ['paleTile', 3, 1],
    ['stoneTile', 3, 1], ['jerusalem', 4, 1], ['vine', 4, 0], ['hedge', 4, 0], ['gravel', 4, 0], ['soil', 3, 0],
    ['asphalt', 3, 0], ['terrain', 2, 1]].forEach(([k, st, bl]) => { N[k] = normalFrom(T[k].image, st, bl); });
  const nm = (k, s = 1) => ({ normalMap: N[k], normalScale: new THREE.Vector2(s, s) });
  const sheen = (c) => ({ sheen: 1, sheenRoughness: 0.75, sheenColor: new THREE.Color(c) });

  const M = {
    floorWood: phys({ map: T.floorWood, roughness: 0.55, ...nm('floorWood', 0.6), clearcoat: 0.35, clearcoatRoughness: 0.25 }),
    darkPlank: std({ map: T.darkPlank, roughness: 0.7, ...nm('darkPlank', 0.6) }),
    darkPaint: std({ color: 0x3e271d, roughness: 0.9 }),
    copaiba: std({ map: T.copaiba, roughness: 0.6, ...nm('copaiba', 0.6) }),
    deck: std({ map: T.deck, roughness: 0.75, ...nm('deck', 0.9) }),
    veneer: std({ map: T.veneer, roughness: 0.5, ...nm('veneer', 0.35) }),
    cedar: std({ map: T.cedar, roughness: 0.5, ...nm('cedar', 0.4) }),
    travertine: phys({ map: T.travertine, roughness: 0.5, ...nm('travertine', 0.5), clearcoat: 0.2, clearcoatRoughness: 0.35 }),
    greige: std({ map: T.greige, roughness: 0.95 }),
    ice: std({ map: T.ice, roughness: 0.6 }),
    acm: std({ color: 0xedece8, roughness: 0.35, metalness: 0.15 }),
    black: std({ color: 0x1b1b1d, roughness: 0.5, metalness: 0.3 }),
    blackAcm: std({ color: 0x141416, roughness: 0.4, metalness: 0.2 }),
    bronze: std({ color: 0x3b2f25, roughness: 0.6, metalness: 0.5 }),
    brass: std({ color: 0xb08a46, roughness: 0.3, metalness: 0.9 }),
    boucle: phys({ map: T.boucle, roughness: 1, ...nm('boucle', 0.9), ...sheen(0xffffff) }),
    ink: phys({ map: T.ink, roughness: 0.95, ...nm('ink', 0.8), ...sheen(0x6f86c8) }),
    linen: new THREE.MeshStandardMaterial({ color: 0xf3efe6, roughness: 1, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
    whiteLinen: phys({ color: 0xf6f3ec, roughness: 1, ...nm('boucle', 0.35), ...sheen(0xffffff) }),
    porcelainWhite: phys({ color: 0xf4f4f2, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 }),
    epoxy: phys({ map: T.epoxy, roughness: 0.3, metalness: 0.1, clearcoat: 0.8, clearcoatRoughness: 0.1 }),
    grass: std({ map: T.grass, roughness: 1, ...nm('grass', 1) }),
    lawn: std({ map: T.lawn, roughness: 1, ...nm('lawn', 1) }),
    paleTile: std({ map: T.paleTile, roughness: 0.7, ...nm('paleTile', 0.6) }),
    stoneTile: std({ map: T.stoneTile, roughness: 0.5, ...nm('stoneTile', 0.6) }),
    jerusalem: std({ map: T.jerusalem, roughness: 0.85, ...nm('jerusalem', 1) }),
    vine: std({ map: T.vine, roughness: 0.9, ...nm('vine', 1.2) }),
    hedge: std({ map: T.hedge, roughness: 0.9, ...nm('hedge', 1.2) }),
    gravel: std({ map: T.gravel, roughness: 1, ...nm('gravel', 1) }),
    soil: std({ map: T.soil, roughness: 1, ...nm('soil', 1) }),
    asphalt: std({ map: T.asphalt, roughness: 0.95, ...nm('asphalt', 0.8) }),
    terrain: std({ map: T.terrain, roughness: 1, ...nm('terrain', 0.8) }),
    concrete: std({ color: 0xb9b4aa, roughness: 0.9 }),
    trunk: std({ color: 0x4a3a2c, roughness: 1 }),
    tree: std({ color: 0x3f6a2e, roughness: 0.85 }),
    treeLight: std({ color: 0x5c8a3a, roughness: 0.85 }),
    terracotta: phys({ color: 0xe2a588, roughness: 0.95, ...nm('boucle', 0.6), ...sheen(0xffd2bd) }),
    sage: phys({ color: 0xbfcab0, roughness: 0.95, ...nm('boucle', 0.6), ...sheen(0xe6eedb) }),
    sand: std({ color: 0xe7d3b3, roughness: 0.95 }),
    chalk: std({ color: 0x2e3f34, roughness: 0.95 }),
    nightBlue: std({ color: 0x253047, roughness: 0.95 }),
    cork: std({ color: 0xc4a07a, roughness: 1 }),
    outdoorFabric: phys({ color: 0xe8e3d8, roughness: 1, ...nm('boucle', 0.6), ...sheen(0xffffff) }),
    projGrey: std({ color: 0xcfd0cc, roughness: 0.9 }),
    screenBlack: std({ color: 0x0d0d0f, roughness: 0.4 }),
    acUnit: std({ color: 0x2a2a2c, roughness: 0.4 }),
    appliance: std({ color: 0x2b2b2d, roughness: 0.25, metalness: 0.6 }),
    steel: std({ color: 0x8f9296, roughness: 0.35, metalness: 0.8 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xa9c3cc, roughness: 0.02, metalness: 0.12, envMapIntensity: 1.2, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide }), // reflete o ambiente
    smokeGlass: new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.1, metalness: 0.3, transparent: true, opacity: 0.6, side: THREE.DoubleSide }),
    polycarb: new THREE.MeshStandardMaterial({ color: 0xdfe8ea, roughness: 0.2, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
    water: new THREE.MeshStandardMaterial({ color: 0x5aa6b5, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.85, emissive: 0x1f6f80, emissiveIntensity: 0 }),
  };

  // Materiais que acendem à noite: [material, intensidade de dia, intensidade à noite]
  const glow = [];
  const emissive = (name, color, base, day, night, extra = {}) => {
    M[name] = std({ color: base, emissive: color, emissiveIntensity: day, ...extra });
    glow.push([M[name], day, night]);
  };
  emissive('lantern', 0xffd9a0, 0xe9e2d4, 0, 0.9, { roughness: 0.4 });        // parede-lanterna / policarbonato com LED 2700 K
  emissive('led', 0xffc98a, 0xf3e7d2, 0, 1.5, { roughness: 0.3 });            // perfis de LED
  emissive('opal', 0xffe1b0, 0xf6efe2, 0.05, 1.1, { roughness: 0.2 });       // globos opalinos
  emissive('fire', 0xff7a2a, 0xff9a4a, 0.6, 2.0, { roughness: 1 });          // lareira elétrica / braseiro
  emissive('windowGlow', 0xffcf8a, 0xb9c9cf, 0, 1.2, { transparent: true, opacity: 0.55, roughness: 0.1, depthWrite: false }); // vidro que vira luminária
  emissive('frontGlow', 0xffcf8a, 0xa9c3cc, 0, 0.35, { transparent: true, opacity: 0.18, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide });
  glow.push([M.water, 0.0, 1.2]);

  const pic = tex(sunsetPicture(), { repeat: false });
  M.film = std({ map: pic, emissive: 0xffffff, emissiveMap: pic, emissiveIntensity: 0.9, roughness: 0.6 });
  M.tv = std({ map: pic, emissive: 0xffffff, emissiveMap: pic, emissiveIntensity: 0, color: 0x111111, roughness: 0.3 });
  glow.push([M.tv, 0, 0.9]);

  // Parede de arte
  const artDay = tex(artBack(false), { repeat: false });
  const artNight = tex(artBack(true), { repeat: false });
  M.artBack = std({ map: artDay, emissive: 0xffffff, emissiveMap: artNight, emissiveIntensity: 0, roughness: 0.9 });
  glow.push([M.artBack, 0, 1.05]);
  M.artLayers = [0, 1, 2].map((i) => {
    const cv = artLayer(77 + i * 31, [64, 38, 18][i], [2.4, 3.6, 5.2][i], '#ffffff');
    const t = tex(cv, { repeat: false });
    return new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, color: [0x8f877b, 0xb3ab9e, 0xe4dfd6][i], roughness: 0.9, side: THREE.DoubleSide });
  });

  M.glowStrip = new THREE.MeshBasicMaterial({ map: tex(glowStrip(), { repeat: false }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
  glow.push([M.glowStrip, 0, 0.8, 'opacity']);

  return { M, glow };
}

// Reescreve UVs de qualquer geometria em coordenadas de metro (projeção pela normal dominante).
export function worldUV(geom, scale = 1) {
  const pos = geom.attributes.position, nor = geom.attributes.normal, uv = geom.attributes.uv;
  if (!uv || !nor) return geom;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
    let u, v;
    if (ay >= ax && ay >= az) { u = x; v = z; }
    else if (ax >= az) { u = z; v = y; }
    else { u = x; v = y; }
    uv.setXY(i, u / scale, v / scale);
  }
  uv.needsUpdate = true;
  return geom;
}
