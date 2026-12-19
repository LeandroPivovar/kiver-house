// Gera "Residencia_Kiver.sh3d" (Sweet Home 3D) a partir das mesmas medidas do modelo 3D (js/house.js).
// O .sh3d é um ZIP com Home.xml + modelos OBJ. Paredes, vãos e cômodos são gerados aqui; o mobiliário vem de
// sweethome/mobilia (exportado da experiência 3D por sweethome/exportar.js). Uso: node sweethome/gerar-sh3d.js
// Eixos: x = leste, y do plano = sul (z do three.js). Entradas em METROS, saída em centímetros.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const OUT = path.join(__dirname, 'Residencia_Kiver.sh3d');
const cm = (m) => Math.round(m * 1000) / 10;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/'/g, '&apos;');
const C = (hex) => 'FF' + hex.replace('#', '').toUpperCase();

// ---------------------------------------------------------------- paleta (Room Book)
const P = {
  greige: '#d9d0c1', ice: '#ecebe6', acm: '#edece8', veneer: '#c99a66', cedar: '#5c2f22', copaiba: '#8a5230',
  darkPlank: '#4a2c20', travertine: '#dccbb0', floor: '#c08a57', ink: '#1f2d55', brass: '#b08a46', black: '#1d1d1f',
  boucle: '#ece6dc', linen: '#f6f3ec', grass: '#5d8a3e', lawn: '#6f9a48', deck: '#8a6446', paleTile: '#d8d2c6',
  stoneTile: '#e2dccf', jerusalem: '#e3dccb', epoxy: '#151515', hedge: '#3f6b2c', tree: '#3f6a2e', white: '#f4f4f2',
  appliance: '#2b2b2d', smoke: '#2a2420', fabric: '#e8e3d8', grey: '#6b6f73', sage: '#bfcab0', cork: '#c4a07a',
  chalk: '#2e3f34', water: '#5aa6b5', proj: '#cfd0cc', artBox: '#141416',
};

// ---------------------------------------------------------------- modelos OBJ (gerados aqui)
function boxObj() {
  const v = [[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]];
  const f = [[1,2,3,4],[5,8,7,6],[1,5,6,2],[2,6,7,3],[3,7,8,4],[4,8,5,1]];
  return v.map((p) => `v ${p.join(' ')}`).join('\n') + '\n' + f.map((q) => `f ${q.join(' ')}`).join('\n') + '\n';
}
function cylObj(seg = 32) {
  const out = [];
  for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2; const x = 0.5 + Math.cos(a) * 0.5, z = 0.5 + Math.sin(a) * 0.5; out.push(`v ${x} 0 ${z}`, `v ${x} 1 ${z}`); }
  out.push('v 0.5 0 0.5', 'v 0.5 1 0.5');
  const b = seg * 2 + 1, t = seg * 2 + 2;
  for (let i = 0; i < seg; i++) {
    const j = (i + 1) % seg, a0 = i * 2 + 1, a1 = i * 2 + 2, b0 = j * 2 + 1, b1 = j * 2 + 2;
    out.push(`f ${a0} ${b0} ${b1} ${a1}`, `f ${b} ${b0} ${a0}`, `f ${t} ${a1} ${b1}`);
  }
  return out.join('\n') + '\n';
}
// Caixas em coordenadas 0..1: [x0,x1,y0,y1,z0,z1,material]
function partsObj(parts, mtl) {
  let s = mtl ? `mtllib ${mtl}\n` : '', n = 0;
  for (const [x0, x1, y0, y1, z0, z1, m] of parts) {
    if (m) s += `usemtl ${m}\n`;
    const v = [[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]];
    s += v.map((p) => `v ${p.join(' ')}`).join('\n') + '\n';
    [[1,2,3,4],[5,8,7,6],[1,5,6,2],[2,6,7,3],[3,7,8,4],[4,8,5,1]].forEach((q) => { s += `f ${q.map((k) => k + n).join(' ')}\n`; });
    n += 8;
  }
  return s;
}
const MODELS_OLD = {
  'box.obj': boxObj(),
  'cyl.obj': cylObj(),
  // porta: batentes de profundidade total (definem o vão na parede) + folha fina no meio
  'porta.obj': partsObj([[0,0.04,0,1,0,1],[0.96,1,0,1,0,1],[0,1,0.97,1,0,1],[0.04,0.96,0,0.97,0.46,0.54]]),
  // vão sem folha (passagem): batentes finíssimos
  'vao.obj': partsObj([[0,0.01,0,1,0,1],[0.99,1,0,1,0,1]]),
  'janela/janela.obj': partsObj([[0,0.03,0,1,0,1,'caixilho'],[0.97,1,0,1,0,1,'caixilho'],[0,1,0,0.03,0,1,'caixilho'],[0,1,0.97,1,0,1,'caixilho'],[0.03,0.97,0.03,0.97,0.48,0.52,'vidro']], 'janela.mtl'),
  'janela/janela.mtl': 'newmtl caixilho\nKd 0.11 0.11 0.12\nKa 0.11 0.11 0.12\nd 1\n\nnewmtl vidro\nKd 0.72 0.82 0.86\nKa 0.72 0.82 0.86\nKs 0.6 0.6 0.6\nNs 90\nd 0.22\n',
  'lanterna/lanterna.obj': partsObj([[0,0.03,0,1,0,1,'caixilho'],[0.97,1,0,1,0,1,'caixilho'],[0,1,0,0.03,0,1,'caixilho'],[0,1,0.97,1,0,1,'caixilho'],[0.03,0.97,0.03,0.97,0.45,0.55,'policarbonato']], 'lanterna.mtl'),
  'lanterna/lanterna.mtl': 'newmtl caixilho\nKd 0.23 0.18 0.14\nKa 0.23 0.18 0.14\nd 1\n\nnewmtl policarbonato\nKd 0.95 0.88 0.72\nKa 0.95 0.88 0.72\nd 0.8\n',
};

const MODELS = { 'vao.obj': MODELS_OLD['vao.obj'] };

// Ícone 16×16 (PNG) para a lista de móveis
function png16(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const raw = Buffer.alloc(16 * (1 + 16 * 4));
  for (let y = 0; y < 16; y++) { raw[y * 65] = 0; for (let x = 0; x < 16; x++) raw.set([r, g, b, 255], y * 65 + 1 + x * 4); }
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(td)); return Buffer.concat([len, td, crc]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(16, 0); ihdr.writeUInt32BE(16, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// ---------------------------------------------------------------- construção
const xml = [];
let uid = 0;
const id = (p) => `${p}-${++uid}`;
let LV = 'nivel-terreo';

function wall(x1, y1, x2, y2, h, t, left, right, ops = []) {
  xml.push(`<wall id='${id('parede')}' level='${LV}' xStart='${cm(x1)}' yStart='${cm(y1)}' xEnd='${cm(x2)}' yEnd='${cm(y2)}' height='${cm(h)}' thickness='${cm(t)}' pattern='hatchUp' leftSideColor='${C(left)}' rightSideColor='${C(right)}' topColor='${C(P.ice)}'/>`);
  const horiz = Math.abs(y2 - y1) < 1e-6;
  ops.forEach((o) => opening(horiz, horiz ? y1 : x1, o, t));
}
// o = { a0, a1, y0, y1, kind: 'porta'|'janela'|'vao'|'lanterna', name, color }
function opening(horiz, fixed, o, t) {
  const kind = o.kind || 'janela';
  const model = 'vao.obj'; // recorte; folhas, vidros e caixilhos estão no mobiliário exportado
  const c = (o.a0 + o.a1) / 2, w = o.a1 - o.a0;
  const x = horiz ? c : fixed, y = horiz ? fixed : c;
  const color = ` color='${C(P.black)}'`;
  xml.push(`<doorOrWindow id='${id('abertura')}' level='${LV}' name='${esc(o.name || (kind === 'porta' ? 'Porta' : kind === 'vao' ? 'Passagem' : 'Janela'))}' creator='Residência Kiver' model='${model}' icon='icone.png' x='${cm(x)}' y='${cm(y)}' elevation='${cm(o.y0)}' width='${cm(w)}' depth='${cm(t + 0.04)}' height='${cm(o.y1 - o.y0)}' angle='${horiz ? 0 : Math.PI / 2}'${color} cutOutShape='M0,0 v1 h1 v-1 z' doorOrWindowBoundToWall='true' wallThickness='1' wallDistance='0' movable='false' resizable='true' deformable='true' backFaceShown='false'/>`);
}
function room(name, pts, floor, ceil = P.ice, ceilingVisible = true) {
  xml.push(`<room id='${id('comodo')}' level='${LV}' name='${esc(name)}' areaVisible='true' floorVisible='true' ceilingVisible='${ceilingVisible}' floorColor='${C(floor)}' ceilingColor='${C(ceil)}'>${pts.map(([x, y]) => `<point x='${cm(x)}' y='${cm(y)}'/>`).join('')}</room>`);
}
// Móvel em caixa ou cilindro: extensões [x0,x1] [z0,z1] e altura [y0,y1]
function piece(name, [x0, x1], [z0, z1], [y0, y1], color, shape = 'box') {
  xml.push(`<pieceOfFurniture id='${id('movel')}' level='${LV}' name='${esc(name)}' creator='Residência Kiver' model='${shape}.obj' icon='icone.png' x='${cm((x0 + x1) / 2)}' y='${cm((z0 + z1) / 2)}' elevation='${cm(y0)}' width='${cm(x1 - x0)}' depth='${cm(z1 - z0)}' height='${cm(y1 - y0)}' angle='0' color='${C(color)}' movable='true' resizable='true' deformable='true'/>`);
}
const cyl = (name, x, z, r, [y0, y1], color) => piece(name, [x - r, x + r], [z - r, z + r], [y0, y1], color, 'cyl');
function label(text, x, z) {
  xml.push(`<label id='${id('rotulo')}' level='${LV}' x='${cm(x)}' y='${cm(z)}'><text>${esc(text)}</text></label>`);
}

const W = 8, L = 11.7, T = 0.125, zA = 3.7, zB = 6.7, H0 = 3.2, h = T / 2;

// ================================================================ TÉRREO
LV = 'nivel-terreo';
// Paredes externas (sentido horário: lado esquerdo = fora)
wall(0, h, W, h, H0, T, P.acm, P.greige, [
  { a0: 0.62, a1: 1.62, y0: 1.0, y1: 2.5, name: 'Janela do closet' },
  { a0: 5.45, a1: 6.25, y0: 0, y1: 2.4, kind: 'porta', color: P.veneer, name: 'Porta escondida na estante (para o quintal)' },
]);
wall(W - h, 0, W - h, L, H0, T, P.acm, P.greige);
wall(W, L - h, 0, L - h, H0, 0.1, P.ice, P.greige, [0, 1, 2, 3, 4, 5].map((i) => ({ a0: i * W / 6 + 0.01, a1: (i + 1) * W / 6 - 0.01, y0: 0, y1: H0 - 0.01, name: 'Frente de vidro' })));
wall(h, L, h, 0, H0, T, P.acm, P.greige, [
  { a0: 7.33, a1: 8.93, y0: 0, y1: 2.65, kind: 'porta', name: 'Porta pivotante 1,60 × 2,65 (preta com linhas de latão)' },
  { a0: 9.33, a1: 11.33, y0: 0.15, y1: 3.05, name: 'Janela-luminária 2,00 × 3,00' },
]);
// Paredes internas
wall(0, zB + h, W, zB + h, H0, T, P.greige, P.travertine, [
  { a0: 2.9, a1: 3.9, y0: 0, y1: 2.44, kind: 'porta', color: P.travertine, name: 'P-02 porta da suíte (revestida na cerâmica)' },
  { a0: 4.5, a1: 5.5, y0: 0, y1: 3.0, kind: 'porta', color: P.greige, name: 'P-03 porta pivotante para o escritório' },
]);
wall(4.0 + h, 0, 4.0 + h, zB, H0, T, P.greige, P.greige);
wall(2.1, 0, 2.1, zA, H0, 0.1, P.greige, P.greige, [{ a0: 2.0, a1: 2.8, y0: 0, y1: 2.1, kind: 'porta', color: P.veneer, name: 'Porta closet / banho' }]);
wall(0, zA + 0.05, 4.0, zA + 0.05, H0, 0.1, P.greige, P.greige, [
  { a0: 0.3, a1: 1.9, y0: 0, y1: 2.5, kind: 'vao', name: 'Passagem suíte / closet' },
  { a0: 2.15, a1: 4.0, y0: 0, y1: 2.5, kind: 'lanterna', name: 'Parede-lanterna (policarbonato)' },
]);
wall(6.2, 5.47, 6.2, zB, H0, 0.1, P.greige, P.greige);
wall(6.15, 5.52, W, 5.52, H0, 0.1, P.greige, P.greige, [{ a0: 6.45, a1: 7.25, y0: 0, y1: 2.1, kind: 'porta', color: P.veneer, name: 'Porta de embutir do banho 2' }]);
// Revestimento em pedra Jerusalém na fachada oeste

// Cômodos
room('Closet', [[T, T], [2.05, T], [2.05, zA], [T, zA]], P.floor);
room('Banho da suíte', [[2.15, T], [4.0, T], [4.0, zA], [2.15, zA]], P.stoneTile);
room('Suíte', [[T, zA + 0.1], [4.0, zA + 0.1], [4.0, zB], [T, zB]], P.floor);
room('Escritório', [[4.125, T], [W - T, T], [W - T, 4.07], [6.15, 4.07], [6.15, zB], [4.125, zB]], P.floor, P.copaiba);
room('Canto de hóspedes', [[6.15, 4.07], [W - T, 4.07], [W - T, 5.47], [6.15, 5.47]], P.floor, P.copaiba);
room('Banho 2', [[6.25, 5.57], [W - T, 5.57], [W - T, zB], [6.25, zB]], P.stoneTile);
room('Salão e cozinha', [[T, zB + T], [W - T, zB + T], [W - T, L - 0.1], [T, L - 0.1]], P.floor, P.darkPlank);
// Externos
room('Quintal', [[0, -5], [W, -5], [W, 0], [0, 0]], P.grass, P.ice, false);
room('Área coberta', [[0, -2.55], [W, -2.55], [W, 0], [0, 0]], P.paleTile, P.ice, false);
room('Deck', [[-2, zB], [0, zB], [0, L], [-2, L]], P.deck, P.ice, false);
room('Faixa oeste (pisantes)', [[-2, -5], [0, -5], [0, zB], [-2, zB]], P.grass, P.ice, false);
room('Acesso em epóxi preto', [[-2, L], [W, L], [W, 20.29], [-2, 14.79]], P.epoxy, P.ice, false);

// Salão
// Cozinha e ilha
// Escritório
// Suíte
// Closet e banho da suíte
// Fundos
// Faixa oeste e acesso
label('Rua', 3.0, 21.0);
label('Lote 40 (casa em obra)', -6.5, 5.5);

// ================================================================ SUPERIOR (+4,00)
LV = 'nivel-superior';
// Bloco dos quartos (vão de 3,70), até +7,00
wall(0, h, W, h, 3.0, T, P.acm, P.greige);
wall(W - h, 0, W - h, zA, 3.0, T, P.acm, P.greige);
wall(h, zA, h, 0, 3.0, T, P.acm, P.greige);
wall(W, zA - 0.05, 0, zA - 0.05, 3.0, 0.1, P.ice, P.greige, [
  { a0: 0.8, a1: 2.6, y0: 0, y1: 2.1, name: 'Porta de correr de vidro (quarto infantil)' },
  { a0: 5.25, a1: 6.15, y0: 0, y1: 2.1, kind: 'porta', color: P.veneer, name: 'Porta do hall' },
]);
wall(3.35, 0, 3.35, 3.6, 2.7, 0.1, P.greige, P.greige, [{ a0: 2.5, a1: 3.3, y0: 0, y1: 2.1, kind: 'porta', color: P.veneer, name: 'Porta do quarto' }]);
wall(5.0, 0, 5.0, 3.6, 2.7, 0.1, P.greige, P.greige, [{ a0: 2.5, a1: 3.3, y0: 0, y1: 2.1, kind: 'porta', color: P.veneer, name: 'Porta do banheiro' }]);
wall(6.6, 1.9, 6.6, 3.6, 2.7, 0.1, P.greige, P.greige, [{ a0: 2.4, a1: 3.2, y0: 0, y1: 1.9, kind: 'vao', name: 'Arco do espaço de brincar' }]);
// Pergolado: parede leste (tela pintada) e guarda de vidro na frente
wall(W - h, zA, W - h, zB, 2.3, T, P.acm, P.greige);
wall(7.6, L - 0.1, 0.1, L - 0.1, 2.0, 0.03, P.ice, P.ice, [0, 1].map((i) => ({ a0: 0.1 + i * 3.75 + 0.01, a1: 0.1 + (i + 1) * 3.75 - 0.01, y0: 0, y1: 2.0, name: 'Vidro frontal 3,78 × 2,00' })));

room('Quarto infantil', [[T, T], [3.3, T], [3.3, 3.6], [T, 3.6]], P.floor);
room('Banheiro dela', [[3.4, T], [4.95, T], [4.95, 3.6], [3.4, 3.6]], P.stoneTile);
room('Hall', [[5.05, T], [6.55, T], [6.55, 3.6], [5.05, 3.6]], P.floor);
room('Espaço de brincar', [[6.65, 1.9], [W - T, 1.9], [W - T, 3.6], [6.65, 3.6]], P.cork, '#253047');
room('Vazio da escada', [[6.65, T], [W - T, T], [W - T, 1.9], [6.65, 1.9]], P.black, P.ice, false);
room('Pergolado (cinema)', [[T, zA], [W - T, zA], [W - T, zB], [T, zB]], P.deck, P.ice, false);
room('Terraço gramado', [[T, zB], [7.6, zB], [7.6, L - 0.15], [T, L - 0.15]], P.lawn, P.ice, false);

// Pergolado e cinema
// Terraço gramado

// ---------------------------------------------------------------- MOBILIÁRIO (exportado da experiência 3D)
const MOB = path.join(__dirname, 'mobilia');
const manifest = JSON.parse(fs.readFileSync(path.join(MOB, 'manifest.json'), 'utf8'));
const extra = [];
manifest.filter((p) => p.name !== 'Rua e acesso').forEach((p) => { // a rua (60 m) fica só no GLB do site
  const lv = p.level === 'superior' ? 'nivel-superior' : 'nivel-terreo';
  const dir = p.dir + '/'; // o Sweet Home só resolve modelos com uma pasta de profundidade no ZIP
  xml.push(`<pieceOfFurniture id='${id('movel')}' level='${lv}' name='${esc(p.name)}' creator='Residência Kiver' model='${dir}model.obj' icon='icone.png' x='${p.x}' y='${p.y}' elevation='${p.elevation}' width='${Math.max(p.width, 0.5)}' depth='${Math.max(p.depth, 0.5)}' height='${Math.max(p.height, 0.5)}' angle='0' movable='true' resizable='true' deformable='true' backFaceShown='false'/>`);
  const mtl = fs.readFileSync(path.join(MOB, p.dir, 'model.mtl'), 'utf8');
  extra.push([dir + 'model.obj', fs.readFileSync(path.join(MOB, p.dir, 'model.obj'))], [dir + 'model.mtl', Buffer.from(mtl)]);
  [...new Set([...mtl.matchAll(/^map_Kd (.+)$/gm)].map((m) => m[1].trim()))].forEach((t) => extra.push([dir + t, fs.readFileSync(path.join(MOB, 'tex', t))]));
});

// Câmeras: o Sweet Home olha na direção (-sen(yaw), cos(yaw)) do plano; pitch positivo = para baixo.
function camera(attr, x, y, z, tx, ty, tz, fovDeg, tag = 'camera') {
  const yaw = Math.atan2(-(tx - x), ty - y), pitch = Math.atan2(z - tz, Math.hypot(tx - x, ty - y));
  return `<${tag} attribute='${attr}' lens='PINHOLE' x='${x}' y='${y}' z='${z}' yaw='${yaw.toFixed(4)}' pitch='${pitch.toFixed(4)}' fieldOfView='${(fovDeg * Math.PI / 180).toFixed(4)}'/>`;
}

// ---------------------------------------------------------------- Home.xml
const home = `<?xml version='1.0'?>
<home version='7000' name='Residencia_Kiver.sh3d' selectedLevel='nivel-terreo' wallHeight='320'>
<property name='com.eteks.sweethome3d.SweetHome3D.ExpandedGroups' value=''/>
<environment groundColor='FF8D9A6E' skyColor='FFA9C6DE' lightColor='FFD0D0D0' wallsAlpha='0' allLevelsVisible='true'/>
<compass x='-250' y='-450' diameter='100' northDirection='0'/>
${camera('topCamera', -700, 2100, 900, 400, 585, 150, 63)}
${camera('observerCamera', 380, 1130, 165, 300, 700, 120, 63, 'observerCamera')}
<level id='nivel-terreo' name='Térreo' elevation='0' floorThickness='12' height='320' elevationIndex='0'/>
<level id='nivel-superior' name='Superior (+4,00)' elevation='370' floorThickness='50' height='300' elevationIndex='0'/>
${xml.join('\n')}
</home>
`;

// ---------------------------------------------------------------- ZIP
const entries = [['Home.xml', Buffer.from(home, 'utf8')], ['icone.png', png16(P.veneer)], ...Object.entries(MODELS).map(([n, s]) => [n, Buffer.from(s)]), ...extra];
const chunks = [], central = [];
let offset = 0;
for (const [name, data] of entries) {
  const comp = zlib.deflateRawSync(data), crc = zlib.crc32(data), nb = Buffer.from(name, 'utf8');
  const lh = Buffer.alloc(30);
  lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(8, 8);
  lh.writeUInt32LE(0, 10); lh.writeUInt32LE(crc >>> 0, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22);
  lh.writeUInt16LE(nb.length, 26); lh.writeUInt16LE(0, 28);
  chunks.push(lh, nb, comp);
  const ch = Buffer.alloc(46);
  ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(8, 10);
  ch.writeUInt32LE(0, 12); ch.writeUInt32LE(crc >>> 0, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24);
  ch.writeUInt16LE(nb.length, 28); ch.writeUInt32LE(offset, 42);
  central.push(ch, nb);
  offset += 30 + nb.length + comp.length;
}
const cd = Buffer.concat(central), end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
const zip = Buffer.concat([...chunks, cd, end]);
fs.writeFileSync(OUT, zip);
const SITE = path.join(__dirname, '..', 'assets', 'modelo', 'Residencia_Kiver.sh3d'); // cópia para download no site
fs.mkdirSync(path.dirname(SITE), { recursive: true }); fs.writeFileSync(SITE, zip);
const count = (tag) => xml.filter((l) => l.startsWith(`<${tag} `)).length;
console.log(`OK ${OUT}\nparedes ${count('wall')} · aberturas ${count('doorOrWindow')} · cômodos ${count('room')} · móveis ${count('pieceOfFurniture')} · rótulos ${count('label')}`);
