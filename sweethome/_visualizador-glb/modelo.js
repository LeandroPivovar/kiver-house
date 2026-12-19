// Visualizador do modelo exportado (assets/modelo/residencia-kiver.glb).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const URL_GLB = 'assets/modelo/residencia-kiver.glb';
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const BG = new THREE.Color(0xe9e4da);
scene.background = BG;
scene.fog = new THREE.Fog(BG, 45, 95);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 400);
camera.position.set(-14, 13, 26);
const controls = new OrbitControls(camera, canvas);
controls.target.set(3.6, 2.2, 5.2);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.49;
controls.minDistance = 4;
controls.maxDistance = 70;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.45;

const hemi = new THREE.HemisphereLight(0xfff4e2, 0x8d8370, 0.9);
const sun = new THREE.DirectionalLight(0xfff1dc, 2.4);
sun.position.set(-12, 22, 14);
sun.target.position.set(3, 0, 5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 70 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
scene.add(hemi, sun, sun.target);

// Chão neutro em volta do lote
const floor = new THREE.Mesh(new THREE.CircleGeometry(80, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd8d1c3, roughness: 1 }));
floor.position.y = -0.34;
floor.receiveShadow = true;
scene.add(floor);

// ------------------------------------------------------------------ carga
const parts = {};
const bar = document.getElementById('bar');
const fmt = (n) => n.toLocaleString('pt-BR');

const showSize = (bytes) => { document.getElementById('fSize').textContent = (bytes / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' MB'; };

new GLTFLoader().load(URL_GLB, (gltf) => {
  const root = gltf.scene;
  let tris = 0, objs = 0;
  root.traverse((o) => {
    if (!o.isMesh) return;
    objs++;
    const g = o.geometry;
    tris += (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1);
    o.castShadow = true;
    o.receiveShadow = true;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach((m) => { if (m.transparent) { m.depthWrite = false; o.castShadow = m.opacity > 0.5; } });
  });
  root.children.forEach((c) => { parts[c.name.replace(/_/g, ' ')] = c; }); // o GLTFLoader troca espaços por _
  scene.add(root);
  document.getElementById('fTris').textContent = fmt(Math.round(tris));
  document.getElementById('fObjs').textContent = fmt(objs);
  document.getElementById('loading').classList.add('done');
  if (document.getElementById('fSize').textContent === '—') {
    const ent = performance.getEntriesByType('resource').find((e) => e.name.endsWith('.glb'));
    if (ent && ent.decodedBodySize) showSize(ent.decodedBodySize);
  }
  window.__modelo = { scene, camera, controls, renderer, parts, capture };
}, (e) => { if (e.total) { bar.style.width = (e.loaded / e.total * 100).toFixed(0) + '%'; showSize(e.total); } }, (err) => {
  document.querySelector('#loading p').textContent = 'Não foi possível carregar o modelo.';
  console.error(err);
});

// ------------------------------------------------------------------ controles
const FLOORS = {
  completo: { hide: [] },
  superior: { hide: ['Cobertura'] },
  terreo: { hide: ['Cobertura', 'Pavimento superior', 'Laje'] },
};
let siteOn = true;
function applyVisibility(floorKey) {
  const hide = FLOORS[floorKey].hide;
  Object.entries(parts).forEach(([name, obj]) => {
    obj.visible = !hide.includes(name) && (siteOn || name !== 'Terreno e quintal');
  });
}
let currentFloor = 'completo';
document.querySelectorAll('[data-floor]').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('[data-floor]').forEach((x) => x.classList.toggle('on', x === b));
  currentFloor = b.dataset.floor;
  applyVisibility(currentFloor);
}));
const toggle = (btn, fn) => btn.addEventListener('click', () => {
  const on = !btn.classList.contains('on');
  btn.classList.toggle('on', on);
  btn.setAttribute('aria-pressed', on);
  fn(on);
});
toggle(document.getElementById('btnSite'), (on) => { siteOn = on; applyVisibility(currentFloor); });
toggle(document.getElementById('btnSpin'), (on) => { controls.autoRotate = on; });
controls.addEventListener('start', () => {
  if (!controls.autoRotate) return;
  controls.autoRotate = false;
  const b = document.getElementById('btnSpin'); b.classList.remove('on'); b.setAttribute('aria-pressed', 'false');
});
if (matchMedia('(prefers-reduced-motion: reduce)').matches) document.getElementById('btnSpin').click();

// ------------------------------------------------------------------ laço
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w < 760 ? 50 : 38;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();
renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });

function capture(w = 1600, h = 1000, quality = 0.86) {
  const old = [renderer.getPixelRatio(), innerWidth, innerHeight];
  renderer.setPixelRatio(1); renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/jpeg', quality);
  renderer.setPixelRatio(old[0]); resize();
  return url;
}
