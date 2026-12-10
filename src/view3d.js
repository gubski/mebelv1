import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const S = 0.001; // мм → метры

export function createView(host, { onPick }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#eef0f3');
  const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 100);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;

  scene.add(new THREE.HemisphereLight('#ffffff', '#b9bec7', 1.6));
  const sun = new THREE.DirectionalLight('#ffffff', 1.6);
  sun.position.set(2.5, 4, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 });
  scene.add(sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: 0.18 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const group = new THREE.Group();
  scene.add(group);
  const edgeMat = new THREE.LineBasicMaterial({ color: '#2b2f36', transparent: true, opacity: 0.55 });
  const selMat = new THREE.MeshStandardMaterial({ color: '#e0453a', roughness: 0.6 });
  let meshes = [], selected = null, fronts = 'solid', framed = false, lastSize = null;

  const matFor = (p) => {
    const isFront = p.mat === 'front';
    const ghost = isFront && fronts === 'ghost';
    return new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.75, transparent: ghost, opacity: ghost ? 0.18 : 1, depthWrite: !ghost });
  };

  function update(m, built) {
    group.clear();
    meshes = [];
    for (const p of built.parts) {
      if (p.mat === 'front' && fronts === 'hidden') continue;
      const [x, y, z, w, h, d] = p.box;
      const geo = new THREE.BoxGeometry(w * S, h * S, d * S);
      const mesh = new THREE.Mesh(geo, matFor(p));
      mesh.position.set((x + w / 2 - m.W / 2) * S, (y + h / 2) * S, (z + d / 2 - m.D / 2) * S);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.part = p;
      mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat));
      group.add(mesh);
      meshes.push(mesh);
    }
    const metal = new THREE.MeshStandardMaterial({ color: '#b8bcc2', metalness: 0.8, roughness: 0.3 });
    for (const e of built.extras) {
      if (e.type === 'rail') {
        const len = (e.x1 - e.x0) * S;
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.0125, len, 20), metal);
        rail.rotation.z = Math.PI / 2;
        rail.position.set(((e.x0 + e.x1) / 2 - m.W / 2) * S, e.y * S, (e.z - m.D / 2) * S);
        group.add(rail);
      }
      if (e.type === 'leg') {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, e.h * S, 20), metal);
        leg.position.set((e.x - m.W / 2) * S, (e.h / 2) * S, (e.z - m.D / 2) * S);
        leg.castShadow = true;
        group.add(leg);
      }
    }
    const size = `${m.W}|${m.H}|${m.D}`;
    if (!framed || size !== lastSize) { frame(m); framed = true; lastSize = size; }
    if (selected) select(selected);
  }

  let baseDist = 1, onZoom = () => {};
  function frame(m) {
    const r = Math.max(m.W, m.H, m.D) * S;
    controls.target.set(0, m.H * S * 0.5, 0);
    camera.position.set(r * 0.9, m.H * S * 0.62, r * 1.9 + m.D * S);
    controls.update();
    baseDist = camera.position.distanceTo(controls.target);
    onZoom(1);
  }
  // Масштаб: 1 = «вписать», больше — ближе.
  function setZoom(z) {
    const dir = camera.position.clone().sub(controls.target).normalize();
    camera.position.copy(controls.target).addScaledVector(dir, baseDist / z);
    controls.update();
  }
  const zoom = () => baseDist / camera.position.distanceTo(controls.target);
  controls.addEventListener('change', () => onZoom(zoom()));

  // id — одна деталь или список (подсветка всех деталей, к которым относится ошибка)
  function select(id) {
    selected = id;
    const ids = new Set(Array.isArray(id) ? id : [id]);
    for (const mesh of meshes) {
      const on = ids.has(mesh.userData.part.id);
      if (on && !mesh.userData.base) { mesh.userData.base = mesh.material; mesh.material = selMat; }
      if (!on && mesh.userData.base) { mesh.material = mesh.userData.base; mesh.userData.base = null; }
    }
  }

  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  let down = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
    const rect = renderer.domElement.getBoundingClientRect();
    ptr.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(meshes, false)[0];
    const p = hit?.object.userData.part || null;
    select(p?.id || null);
    onPick(p);
  });

  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    camera.aspect = w / Math.max(h, 1);
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();
  renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });

  return {
    update,
    select,
    setFronts(v) { fronts = v; },
    reframe: (m) => frame(m),
    setZoom, zoom,
    onZoom(fn) { onZoom = fn; },
    snapshot: () => renderer.domElement.toDataURL('image/png'),
  };
}
