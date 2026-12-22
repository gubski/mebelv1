// Просмотр для клиента: отдельный файл HTML с моделью внутри. Собирается отдельно (см. ?worker в build.mjs) и вставляется в файл текстом.
// Здесь нет ни раскроя, ни цен, ни фурнитуры — только картинка в 3D, название и габариты.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const $ = (id) => document.getElementById(id), D = JSON.parse($('d').textContent);
const bin = atob($('g').textContent.trim()), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
$('g').remove();
const host = $('v'), R = new THREE.WebGLRenderer({ antialias: true });
R.setPixelRatio(Math.min(2, devicePixelRatio)); R.toneMapping = THREE.NeutralToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; host.appendChild(R.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color('#ECE6DD'); scene.environment = new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.65;
const cam = new THREE.PerspectiveCamera(35, 1, 0.05, 200), C = new OrbitControls(cam, R.domElement); C.enableDamping = true; C.dampingFactor = 0.12; C.zoomToCursor = true;
C.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };
const sun = new THREE.DirectionalLight('#fff4e6', 1.25); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; scene.add(sun, sun.target);
let mix = null, act = null, dir = 0, box = null, fly = null, last = performance.now();

function view(k) {
  const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), f = Math.tan((cam.fov * Math.PI) / 360);
  const v = { front: [0, 0.02, 1], side: [1, 0.02, 0.001], top: [0, 1, 0.001], iso: [0.62, 0.38, 1] }[k], n = new THREE.Vector3(...v).normalize();
  const w = k === 'side' ? s.z : k === 'front' || k === 'top' ? s.x : Math.hypot(s.x, s.z), h = k === 'top' ? s.z : s.y, d = Math.max(h / f, w / f / cam.aspect) * 0.76 + (k === 'side' ? s.x : k === 'top' ? s.y : s.z) / 2;
  fly = { p0: cam.position.clone(), t0: C.target.clone(), p1: c.clone().addScaledVector(n, d), t1: c, s: performance.now() };
}
function size() { const w = host.clientWidth, h = host.clientHeight; R.setSize(w, h, false); cam.aspect = w / h; cam.setViewOffset(w, h, 0, 34, w, h); }
addEventListener('resize', size); size();

new GLTFLoader().parse(buf.buffer, '', (g) => {
  g.scene.traverse((o) => { if (o.isMesh) { o.receiveShadow = true; o.castShadow = !o.material.transparent && !(o.material.transmission > 0); if (o.material.map) o.material.map.anisotropy = 8; } });
  scene.add(g.scene); g.scene.updateMatrixWorld(true); box = new THREE.Box3().setFromObject(g.scene);
  const c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2;
  sun.position.set(c.x + r * 0.9, c.y + r * 1.6, c.z + r * 1.5); sun.target.position.copy(c); Object.assign(sun.shadow.camera, { left: -r * 1.3, right: r * 1.3, top: r * 1.3, bottom: -r * 1.3, near: 0.01, far: r * 5 }); sun.shadow.camera.updateProjectionMatrix();
  if (!D.room) { const f = new THREE.Mesh(new THREE.CircleGeometry(r * 14, 48).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.16 })); f.position.y = box.min.y - 0.001; f.receiveShadow = true; scene.add(f); }
  C.maxDistance = r * 9; C.minDistance = 0.1; C.maxPolarAngle = Math.PI * 0.53;
  if (g.animations.length) { mix = new THREE.AnimationMixer(g.scene); act = mix.clipAction(g.animations[0]); act.play(); act.paused = true; act.time = 0; } else $('open').hidden = true;
  cam.position.copy(c).add(new THREE.Vector3(r, r * 0.7, r * 2)); C.target.copy(c); view('iso'); fly.s = -1e9;
  document.body.classList.add('ready');
}, (e) => { $('load').textContent = D.t.bad; console.error(e); });

R.setAnimationLoop((now) => {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (dir && act) { const T = act.getClip().duration; act.time = Math.max(0, Math.min(T, act.time + dir * dt * T * 1.1)); mix.update(0); if (act.time === 0 || act.time === T) dir = 0; }
  if (fly) { const k = Math.min(1, (performance.now() - fly.s) / 420), e = 1 - (1 - k) ** 3; cam.position.lerpVectors(fly.p0, fly.p1, e); C.target.lerpVectors(fly.t0, fly.t1, e); if (k >= 1) fly = null; }
  C.update(); R.render(scene, cam);
});
R.domElement.addEventListener('pointerdown', () => { fly = null; });
$('bar').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || !box) return; if (b.dataset.v) view(b.dataset.v); if (b.id === 'open') { const on = b.getAttribute('aria-pressed') !== 'true'; dir = on ? 1 : -1; b.setAttribute('aria-pressed', on); b.textContent = on ? D.t.close : D.t.open; } });
