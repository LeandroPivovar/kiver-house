import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { makeMaterials } from './materials.js';
import { buildHouse, DIM } from './house.js';
import { ROOMS, TOUR } from './rooms.js';
import { mergeStatic } from './merge.js';

const $ = (s) => document.querySelector(s);
const app = $('#app');
const EMBED = window.self !== window.top;
if (EMBED) document.body.classList.add('embedded');
// Aberta em tela cheia pela landing: o logo e o Esc fecham o 3D e voltam para a página
if (EMBED) {
  const fechar = () => parent.postMessage('kiver:fechar', location.origin);
  document.querySelector('.brand')?.addEventListener('click', (e) => { e.preventDefault(); fechar(); });
  window.__fecharEmbed = fechar;
}
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ------------------------------------------------------------------ renderer e cena
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
app.appendChild(renderer.domElement);

const labelRenderer = new CSS2DRenderer();
labelRenderer.setSize(innerWidth, innerHeight);
labelRenderer.domElement.className = 'labels';
app.appendChild(labelRenderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.5, 400); // near 0,5 na maquete (0,1 no 360°): evita z-fighting
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

function skyTexture(night) {
  const c = document.createElement('canvas'); c.width = 16; c.height = 512;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 512);
  if (night) { gr.addColorStop(0, '#05070f'); gr.addColorStop(0.42, '#121a30'); gr.addColorStop(0.5, '#3a2f3e'); gr.addColorStop(0.56, '#1a1716'); gr.addColorStop(1, '#0c0b0a'); }
  else { gr.addColorStop(0, '#5f93c4'); gr.addColorStop(0.4, '#a9c6de'); gr.addColorStop(0.5, '#e8e4d8'); gr.addColorStop(0.56, '#9aa184'); gr.addColorStop(1, '#6f7660'); }
  g.fillStyle = gr; g.fillRect(0, 0, 16, 512);
  const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const SKY = { day: skyTexture(false), night: skyTexture(true) };
scene.background = SKY.day;
scene.fog = new THREE.Fog(0xe8e4d8, 70, 260);

// Estrelas (só à noite)
const starGeo = new THREE.BufferGeometry();
const sp = [];
for (let i = 0; i < 1400; i++) {
  const th = Math.random() * Math.PI * 2, ph = Math.acos(Math.random() * 0.9 + 0.1);
  sp.push(Math.sin(ph) * Math.cos(th) * 240, Math.cos(ph) * 240, Math.sin(ph) * Math.sin(th) * 240);
}
starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.1, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
const stars = new THREE.Points(starGeo, starMat);
scene.add(stars);

// Sol (hemisfério sul: vem do norte, fim de tarde a noroeste) e lua
const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
sun.position.set(-16, 22, -14);
sun.target.position.set(3, 0, 7);
sun.castShadow = true;
// sombras mais nítidas no computador; no celular fica leve
const HQ = !matchMedia('(pointer: coarse)').matches && !/[?&]leve\b/.test(location.search);
sun.shadow.mapSize.set(HQ ? 4096 : 2048, HQ ? 4096 : 2048);
Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 80 });
sun.shadow.radius = HQ ? 2.5 : 1; // borda da sombra mais macia
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
// Céu físico (dispersão atmosférica, névoa no horizonte, nuvens leves) no lugar do degradê de dia
const sky = new Sky();
sky.scale.setScalar(380);
Object.entries({ turbidity: 3.5, rayleigh: 1.1, mieCoefficient: 0.004, mieDirectionalG: 0.82, cloudCoverage: 0.32, cloudDensity: 0.35, showSunDisc: 0 })
  .forEach(([k, v]) => { if (sky.material.uniforms[k]) sky.material.uniforms[k].value = v; });
sky.material.uniforms.sunPosition.value.copy(sun.position).normalize();
scene.add(sky);
const hemi = new THREE.HemisphereLight(0xdfe9f5, 0x6b5d48, 0.7);
scene.add(hemi);

// ------------------------------------------------------------------ casa
let house, M, glow;
const loadMsg = $('#loading p');

// ------------------------------------------------------------------ pós-processamento
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
// Oclusão de ambiente (GTAO): contato dos móveis com o piso, cantos e encontros ganham sombra suave.
const ao = HQ ? new GTAOPass(scene, camera, innerWidth, innerHeight) : null;
if (ao) {
  ao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.4, thickness: 1.2, scale: 1.0, samples: 8 });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 8 });
  ao.blendIntensity = 0.85;
  // AO em meia resolução: o contato suave quase não muda e o custo cai pela metade
  const aoSize = ao.setSize.bind(ao);
  ao.setSize = (w, h) => aoSize(Math.ceil(w / 2), Math.ceil(h / 2));
  composer.addPass(ao);
}
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.0, 0.55, 0.82);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// ------------------------------------------------------------------ controles de órbita (maquete)
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI * 0.495;
controls.minDistance = 2;
controls.maxDistance = 90;
controls.target.set(3, 1.5, 6);
camera.position.set(-15, 17, 27);

// ------------------------------------------------------------------ estado
const state = { night: false, nightT: 0, floors: 'completo', mode: 'orbit', fly: null, tour: null };

// ------------------------------------------------------------------ dia / noite
const NIGHT_K = 2.5;
function applyNight(t) {
  state.nightT = t;
  sun.intensity = lerp(2.6, 0.0, t);
  hemi.intensity = lerp(0.7, 0.06, t);
  hemi.color.setHex(t > 0.5 ? 0x5c6f9a : 0xdfe9f5);
  scene.environmentIntensity = lerp(0.55, 0.05, t);
  scene.background = t > 0.5 ? SKY.night : null;
  sky.visible = t <= 0.5;
  scene.fog.color.setHex(t > 0.5 ? 0x15131a : 0xe8e4d8);
  starMat.opacity = clamp((t - 0.5) * 2, 0, 1);
  bloom.strength = lerp(0.0, 0.5, t);
  renderer.toneMappingExposure = lerp(1.0, 0.95, t);
  if (house) {
    glow.forEach(([m, d, n, prop]) => { m[prop ?? 'emissiveIntensity'] = lerp(d, n, t); });
    house.lights.forEach(([l, n]) => { l.intensity = n * NIGHT_K * t; });
    house.pools.forEach(([d, n]) => { d.material.opacity = clamp(n * t, 0, 1); d.visible = t > 0.01; });
    // De dia as luzes da noite saem da cena: no three.js toda luz presente custa em todo pixel, mesmo apagada.
    const on = t > 0.01;
    if (house.groups.night.visible !== on) { house.groups.night.visible = on; renderer.shadowMap.needsUpdate = true; }
    house.screen.scale.y = Math.max(0.02, t);
    house.screen.visible = t > 0.03;
    house.beam.material.opacity = 0.07 * t;
    M.film.emissiveIntensity = lerp(0.12, 1.0, t);
  }
}
function setNight(on, instant = false) {
  state.night = on;
  document.querySelectorAll('[data-light]').forEach((b) => b.classList.toggle('on', (b.dataset.light === 'night') === on));
  if (instant) { applyNight(on ? 1 : 0); renderer.shadowMap.needsUpdate = true; return; }
  state.nightAnim = { from: state.nightT, to: on ? 1 : 0, t0: performance.now(), dur: 1400 };
}

// ------------------------------------------------------------------ pavimentos
function setFloors(f) {
  state.floors = f;
  const { groups } = house;
  groups.slab.visible = f !== 'terreo';
  groups.upper.visible = f !== 'terreo';
  groups.roof.visible = f === 'completo';
  document.querySelectorAll('[data-floor]').forEach((b) => b.classList.toggle('on', b.dataset.floor === f));
  labels.forEach(({ obj, room }) => {
    obj.visible = state.mode === 'orbit' && !state.tour && (room.level === 'site' || (room.level === 'ground' && f === 'terreo') || (room.level === 'upper' && f !== 'terreo'));
  });
  renderer.shadowMap.needsUpdate = true;
}

// ------------------------------------------------------------------ rótulos e painel de informações
const labels = [];
function makeLabels() {
  ROOMS.forEach((room) => {
    const el = document.createElement('button');
    el.className = 'pin';
    el.innerHTML = `<span class="n">${room.n}</span><span class="t">${room.name}</span>`;
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.addEventListener('click', (e) => { e.stopPropagation(); openRoom(room); });
    const obj = new CSS2DObject(el);
    obj.position.set(...room.label);
    scene.add(obj);
    labels.push({ obj, room });
  });
}

const panel = $('#panel');
let currentRoom = null;
function openRoom(room, fly = true) {
  currentRoom = room;
  $('#p-tag').textContent = room.tag;
  $('#p-name').textContent = room.name;
  $('#p-lead').textContent = room.lead;
  $('#p-items').innerHTML = room.items.map((i) => `<li>${i}</li>`).join('');
  $('#p-palette').innerHTML = room.palette.map(([n, c]) => `<span class="chip"><i style="background:${c}"></i>${n}</span>`).join('');
  panel.classList.add('open');
  if (fly) {
    setFloors(room.view.floors);
    flyTo(room.view.pos, room.view.target, 1600);
  }
}
$('#p-close').addEventListener('click', () => panel.classList.remove('open'));
$('#p-walk').addEventListener('click', () => { if (currentRoom) { panel.classList.remove('open'); enterWalk(currentRoom); if (isTouch) setGyro(true); } });

// ------------------------------------------------------------------ voo de câmera
function flyTo(pos, target, dur = 1500) {
  state.fly = {
    p0: camera.position.clone(), t0v: controls.target.clone(),
    p1: new THREE.Vector3(...pos), t1v: new THREE.Vector3(...target),
    start: performance.now(), dur,
  };
  const d = state.fly.p0.distanceTo(state.fly.p1);
  state.fly.arc = Math.min(8, d * 0.18);
}
function stepFly(now) {
  const f = state.fly; if (!f) return;
  const k = clamp((now - f.start) / f.dur, 0, 1), e = ease(k);
  camera.position.lerpVectors(f.p0, f.p1, e);
  camera.position.y += Math.sin(Math.PI * e) * f.arc;
  controls.target.lerpVectors(f.t0v, f.t1v, e);
  if (k >= 1) state.fly = null;
}

// ------------------------------------------------------------------ modo caminhar
const walk = { pos: new THREE.Vector3(), yaw: 0, pitch: 0, level: 'ground', keys: new Set(), eyeY: 0, pad: { x: 0, z: 0 } };
const EYE = 1.6, R = 0.22;

function floorY(x, z, level) {
  if (level === 'upper') return DIM.UP;
  const inHouse = x > 0 && x < DIM.W && z > 0 && z < DIM.L;
  const deck = x > -2 && x <= 0 && z > DIM.zB && z < DIM.L + 0.3;
  const yard = x > 0 && x < DIM.W && z > -2.6 && z <= 0;
  return inHouse || deck ? 0 : yard ? -0.02 : DIM.GROUND;
}
function blocked(x, z) {
  const list = house.colliders[walk.level];
  for (const b of list) {
    const cx = clamp(x, b.x0, b.x1), cz = clamp(z, b.z0, b.z1);
    if ((x - cx) ** 2 + (z - cz) ** 2 < R * R) return true;
  }
  if (walk.level === 'upper') { if (x < 0.15 || x > DIM.W - 0.15 || z < 0.15 || z > DIM.L - 0.15) return true; }
  else if (x < -11.5 || x > 19 || z < -4.8 || z > 32) return true;
  return false;
}
// ------------------------------------------------------------------ 360° (só girar; no celular segue o giroscópio)
let roomIdx = 0;
const gyro = { on: false, q: null, offset: 0, anchor: true };
const isTouch = matchMedia('(pointer: coarse)').matches;
function enterWalk(roomOrAt) {
  const room = roomOrAt.pano ? roomOrAt : null;
  const at = room ? room.pano : roomOrAt;
  if (room) roomIdx = ROOMS.indexOf(room);
  $('#w-name').textContent = room ? '360° · ' + room.name : '360°';
  gyro.anchor = true;
  panel.classList.remove('open');
  if (state.tour) stopTour();
  state.mode = 'walk';
  controls.enabled = false;
  state.fly = null;
  walk.level = at.pos[1] > 2 ? 'upper' : 'ground';
  walk.pos.set(at.pos[0], 0, at.pos[2]);
  walk.yaw = at.yaw; walk.pitch = -0.05;
  walk.eyeY = floorY(walk.pos.x, walk.pos.z, walk.level) + EYE;
  camera.fov = 70; camera.near = 0.1; camera.updateProjectionMatrix();
  setFloors('completo');
  document.body.classList.add('walking');
  $('#w-gyro').hidden = !(isTouch && 'DeviceOrientationEvent' in window);
  $('#w-hint').textContent = gyro.on ? 'Vire o celular (e você) para olhar em volta · arraste para ajustar' : 'Arraste para girar · role ou pinça para aproximar';
}
function exitWalk() {
  state.mode = 'orbit';
  controls.enabled = true;
  camera.fov = 50; camera.near = 0.5; camera.updateProjectionMatrix();
  document.body.classList.remove('walking');
  setGyro(false);
  const d = new THREE.Vector3(-Math.sin(walk.yaw), 0, -Math.cos(walk.yaw));
  controls.target.copy(camera.position).addScaledVector(d, 3);
  setFloors(state.floors);
  flyTo([-15, 17, 27], [3, 1.5, 6], 1800);
}
const jump = (d) => fade(() => enterWalk(ROOMS[(roomIdx + d + ROOMS.length) % ROOMS.length]));
$('#w-prev').addEventListener('click', () => jump(-1));
$('#w-next').addEventListener('click', () => jump(1));

// Giroscópio: para dar a volta de 360° a pessoa gira de verdade com o celular.
const zee = new THREE.Vector3(0, 0, 1), q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)), q0 = new THREE.Quaternion(), eul = new THREE.Euler();
function onOrient(e) {
  if (e.alpha == null) return;
  const d = THREE.MathUtils.DEG2RAD, orient = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * d;
  eul.set(e.beta * d, e.alpha * d, -e.gamma * d, 'YXZ');
  gyro.q = (gyro.q || new THREE.Quaternion()).setFromEuler(eul).multiply(q1).multiply(q0.setFromAxisAngle(zee, -orient));
}
async function setGyro(on) {
  if (on && typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
    try { if ((await DeviceOrientationEvent.requestPermission()) !== 'granted') on = false; } catch { on = false; }
  }
  gyro.on = on; gyro.q = null; gyro.anchor = true;
  if (on) addEventListener('deviceorientation', onOrient); else removeEventListener('deviceorientation', onOrient);
  $('#w-gyro').classList.toggle('on', on);
  $('#w-gyro').textContent = on ? 'Girar com o dedo' : 'Girar com o celular';
  if (state.mode === 'walk') $('#w-hint').textContent = on ? 'Vire o celular (e você) para olhar em volta · arraste para ajustar' : 'Arraste para girar · role ou pinça para aproximar';
}
$('#w-gyro').addEventListener('click', () => setGyro(!gyro.on));
renderer.domElement.addEventListener('wheel', (e) => {
  if (state.mode !== 'walk' || false) return;
  e.preventDefault();
  camera.fov = clamp(camera.fov + Math.sign(e.deltaY) * 4, 35, 90); camera.updateProjectionMatrix();
}, { passive: false });
$('#w-exit').addEventListener('click', exitWalk);

// olhar arrastando (mouse e toque)
let drag = null;
renderer.domElement.addEventListener('pointerdown', (e) => { if (state.mode === 'walk') { drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; renderer.domElement.setPointerCapture(e.pointerId); } });
renderer.domElement.addEventListener('pointermove', (e) => {
  if (!drag || state.mode !== 'walk' || e.pointerId !== drag.id) return;
  if (gyro.on) gyro.offset += (e.clientX - drag.x) * 0.004;
  else {
    walk.yaw -= (e.clientX - drag.x) * 0.0042;
    walk.pitch = clamp(walk.pitch - (e.clientY - drag.y) * 0.0035, -1.2, 1.2);
  }
  drag.x = e.clientX; drag.y = e.clientY;
});
const endDrag = () => { drag = null; };
renderer.domElement.addEventListener('pointerup', endDrag);
renderer.domElement.addEventListener('pointercancel', endDrag);

addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (state.mode === 'walk') {
    walk.keys.add(e.code);
    if (e.code === 'Escape') exitWalk();
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  } else if (e.code === 'Escape') {
    // Esc fecha primeiro o que estiver aberto; sem nada aberto, fecha o 3D e volta para a landing
    if (!panel.classList.contains('open') && !state.tour && !document.fullscreenElement) window.__fecharEmbed?.();
    panel.classList.remove('open'); if (state.tour) stopTour();
  }
  if (e.code === 'KeyN') setNight(!state.night);
});
addEventListener('keyup', (e) => walk.keys.delete(e.code));
addEventListener('blur', () => walk.keys.clear());

// direcional na tela
document.querySelectorAll('#pad [data-d]').forEach((b) => {
  const [x, z] = b.dataset.d.split(',').map(Number);
  const on = (e) => { e.preventDefault(); walk.pad.x = x; walk.pad.z = z; };
  const off = () => { walk.pad.x = 0; walk.pad.z = 0; };
  b.addEventListener('pointerdown', on);
  b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
});

function stepWalk(dt) {
  const k = walk.keys;
  // 360°: posição fixa, só gira (setas/A/D giram; W/S olham para cima/baixo)
  if (k.has('ArrowLeft') || k.has('KeyA')) walk.yaw -= 1.6 * dt;
  if (k.has('ArrowRight') || k.has('KeyD')) walk.yaw += 1.6 * dt;
  if (k.has('ArrowUp') || k.has('KeyW')) walk.pitch = clamp(walk.pitch - 1.2 * dt, -1.2, 1.2);
  if (k.has('ArrowDown') || k.has('KeyS')) walk.pitch = clamp(walk.pitch + 1.2 * dt, -1.2, 1.2);
  camera.position.set(walk.pos.x, walk.eyeY, walk.pos.z);
  if (gyro.on && gyro.q) {
    if (gyro.anchor) { // o rumo atual do celular passa a ser a vista inicial do ambiente
      const f = new THREE.Vector3(0, 0, -1).applyQuaternion(gyro.q);
      gyro.offset = Math.atan2(f.x, -f.z) - walk.yaw; gyro.anchor = false; // rotY(θ) muda o rumo de y para y − θ
    }
    camera.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), gyro.offset).multiply(gyro.q);
    return;
  }
  const dir = new THREE.Vector3(Math.sin(walk.yaw) * Math.cos(walk.pitch), -Math.sin(walk.pitch), -Math.cos(walk.yaw) * Math.cos(walk.pitch));
  camera.lookAt(camera.position.clone().add(dir));
}

// ------------------------------------------------------------------ transição (fade)
const veil = $('#veil');
function fade(mid, dur = 450) {
  veil.classList.add('on');
  setTimeout(() => { mid(); requestAnimationFrame(() => veil.classList.remove('on')); }, dur);
}

// ------------------------------------------------------------------ tour "Um dia na casa"
const cap = $('#caption');
function startTour() {
  if (state.mode === 'walk') exitWalk();
  panel.classList.remove('open');
  state.tour = { i: -1, playing: true, next: 0 };
  document.body.classList.add('touring');
  $('#dots').innerHTML = TOUR.map((_, i) => `<button data-i="${i}" aria-label="Cena ${i + 1}"></button>`).join('');
  $('#dots').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => gotoScene(+b.dataset.i)));
  setFloors('completo');
  gotoScene(0);
}
function gotoScene(i) {
  const tr = state.tour; if (!tr) return;
  if (i >= TOUR.length) { stopTour(); return; }
  i = clamp(i, 0, TOUR.length - 1);
  tr.i = i;
  const s = TOUR[i];
  cap.classList.remove('show');
  fade(() => {
    state.fly = null;
    setNight(s.night, true);
    const p = new THREE.Vector3(...s.pos), t = new THREE.Vector3(...s.target);
    tr.drift = { p0: p.clone(), p1: p.clone().lerp(t, 0.12), t, start: performance.now(), dur: 8000 };
    camera.position.copy(p); controls.target.copy(t); camera.lookAt(t);
    $('#c-time').textContent = s.t; $('#c-title').textContent = s.title; $('#c-text').textContent = s.text;
    $('#dots').querySelectorAll('button').forEach((b, k) => b.classList.toggle('on', k === i));
    cap.classList.add('show');
    tr.next = performance.now() + 8000;
  }, 600);
}
function stopTour() {
  state.tour = null;
  document.body.classList.remove('touring');
  cap.classList.remove('show');
  controls.enabled = true;
  setFloors('completo');
  flyTo([-15, 17, 27], [3, 1.5, 6], 2000);
}
function stepTour(now) {
  const tr = state.tour; if (!tr || !tr.drift) return;
  const d = tr.drift, k = clamp((now - d.start) / d.dur, 0, 1);
  camera.position.lerpVectors(d.p0, d.p1, ease(k));
  controls.target.copy(d.t);
  camera.lookAt(d.t);
  if (tr.playing && now > tr.next) { tr.next = Infinity; gotoScene(tr.i + 1); }
}
$('#tour').addEventListener('click', startTour);
$('#c-prev').addEventListener('click', () => state.tour && gotoScene(state.tour.i - 1));
$('#c-next').addEventListener('click', () => state.tour && gotoScene(state.tour.i + 1));
$('#c-stop').addEventListener('click', stopTour);
$('#c-play').addEventListener('click', () => {
  const tr = state.tour; if (!tr) return;
  tr.playing = !tr.playing;
  $('#c-play').textContent = tr.playing ? 'Pausar' : 'Continuar';
  if (tr.playing) tr.next = performance.now() + 2500;
});

// ------------------------------------------------------------------ barra de controles
document.querySelectorAll('[data-light]').forEach((b) => b.addEventListener('click', () => setNight(b.dataset.light === 'night')));
document.querySelectorAll('[data-floor]').forEach((b) => b.addEventListener('click', () => {
  if (state.tour) stopTour();
  if (state.mode === 'walk') exitWalk();
  setFloors(b.dataset.floor);
  const v = { completo: [[-15, 17, 27], [3, 1.5, 6]], terreo: [[-6, 17, 19], [3.6, 0, 5.6]], superior: [[-8, 18, 18], [3.6, 3.7, 5.6]] }[b.dataset.floor];
  flyTo(...v, 1500);
}));
$('#walk').addEventListener('click', () => { enterWalk(ROOMS[0]); if (isTouch) setGyro(true); });
$('#rooms-btn').addEventListener('click', () => $('#rooms').classList.toggle('open'));
$('#rooms').innerHTML = ROOMS.map((r, i) => `<button data-r="${i}"><b>${r.n}</b> ${r.name}</button>`).join('');
$('#rooms').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
  $('#rooms').classList.remove('open');
  if (state.tour) stopTour();
  if (state.mode === 'walk') exitWalk();
  openRoom(ROOMS[+b.dataset.r]);
}));
$('#help-close').addEventListener('click', () => $('#help').classList.add('hide'));

// ------------------------------------------------------------------ redimensionar
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  labelRenderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
});

// ------------------------------------------------------------------ laço
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05), now = performance.now();
  if (state.nightAnim) {
    const a = state.nightAnim, k = clamp((now - a.t0) / a.dur, 0, 1);
    applyNight(lerp(a.from, a.to, ease(k)));
    if (k >= 1) { state.nightAnim = null; renderer.shadowMap.needsUpdate = true; }
  }
  if (state.mode === 'walk') stepWalk(dt);
  else if (state.tour) stepTour(now);
  else { stepFly(now); controls.update(); }
  if (house) {
    const flick = 1 + Math.sin(now * 0.011) * 0.06 + Math.sin(now * 0.027) * 0.04;
    house.fireLights.forEach((l) => { l.intensity = l.userData.base * NIGHT_K * state.nightT * flick; });
  }
  composer.render();
  labelRenderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------ montagem
async function init() {
  loadMsg.textContent = 'Preparando materiais…';
  await new Promise((r) => setTimeout(r, 30));
  ({ M, glow } = makeMaterials({ hq: HQ }));
  loadMsg.textContent = 'Levantando paredes…';
  await new Promise((r) => setTimeout(r, 30));
  house = buildHouse(M);
  // ?exp = modo exportação (sweethome/exportar.js precisa das peças separadas)
  if (!/[?&]exp\b/.test(location.search)) console.info('Kiver: peças fundidas', mergeStatic(house.groups, [house.screen]));
  Object.values(house.groups).forEach((g) => scene.add(g));
  house.fireLights = house.lights.filter(([l]) => l.color.getHex() === 0xff8a3a).map(([l, n]) => { l.userData.base = n; return l; });
  makeLabels();
  setFloors('completo');
  applyNight(0);
  renderer.shadowMap.needsUpdate = true;
  // Luzes de verdade só onde fazem diferença: cada luz pontual custa em todo pixel da tela.
  // Os destaques fracos viram luz pintada (decalques em house.js). No celular ficam só as principais,
  // e os holofotes não projetam sombra.
  const minLuz = HQ ? 0.8 : 1.5;
  house.lights = house.lights.filter(([l, n]) => {
    if (l.isSpotLight) { if (!HQ) l.castShadow = false; return true; }
    if (n < minLuz) { l.parent.remove(l); return false; }
    return true;
  });
  // Compila os shaders de dia e de noite já no carregamento: a troca Dia/Noite não engasga.
  applyNight(1); renderer.compile(scene, camera);
  applyNight(0); renderer.compile(scene, camera);
  $('#loading').classList.add('done');
  frame();
  window.__kiver = { scene, camera, controls, house, state, ao, walk, renderer, composer, setNight, setFloors, enterWalk, startTour, gotoScene, openRoom, capture, ROOMS, TOUR };
  openFromHash();
  addEventListener('hashchange', openFromHash);
}

// Links diretos vindos da landing: #tour, #tour-3, #caminhar, #<id do ambiente>
function openFromHash() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (!h) return;
  $('#help').classList.add('hide');
  const m = h.match(/^tour(?:-(\d+))?$/);
  if (m) { startTour(); if (m[1]) gotoScene(+m[1]); return; }
  const p = h.match(/^(?:360|caminhar)(?:-(.+))?$/);
  if (p) { enterWalk(ROOMS.find((r) => r.id === p[1]) || ROOMS[0]); return; }
  if (h === 'noite') { setNight(true); return; }
  const room = ROOMS.find((r) => r.id === h);
  if (room) openRoom(room);
}

// Quadro em alta resolução da vista atual (usado para gerar as imagens da landing).
function capture(w = 1600, h = 1000, quality = 0.86) {
  renderer.setPixelRatio(1);
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  bloom.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  composer.render();
  const url = renderer.domElement.toDataURL('image/jpeg', quality);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  return url;
}
init().catch((e) => { loadMsg.textContent = 'Erro ao montar a cena: ' + e.message; console.error(e); });
