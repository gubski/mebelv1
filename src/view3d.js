import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { textureFor, SURFACE } from './textures.js';
import { handlePlace } from './drill.js';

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

  const texCache = new Map();
  // Текстура по главной (самой большой) грани детали.
  const texFor = (p) => {
    const [, , , w, h, d] = p.box;
    const thin = Math.min(w, h, d);
    const [u, v] = thin === d ? [w, h] : thin === h ? [w, d] : [d, h];
    const key = `${p.texture}|${Math.round(u / 100)}|${Math.round(v / 100)}`;
    if (!texCache.has(key)) texCache.set(key, textureFor(p.texture, u, v));
    return texCache.get(key);
  };
  const matFor = (p) => {
    const isFront = p.mat === 'front';
    const ghost = isFront && fronts === 'ghost';
    const surf = SURFACE[p.texture] || SURFACE.none;
    return new THREE.MeshStandardMaterial({ color: p.color, map: p.texture ? texFor(p) : null, roughness: surf.roughness, metalness: surf.metalness, transparent: ghost, opacity: ghost ? 0.18 : 1, depthWrite: !ghost });
  };

  function update(m, built) {
    group.clear();
    meshes = [];
    const style = m.style?.front || 'flat';
    const addBox = (p, [x, y, z, w, h, d], mat, edges = true) => {
      const geo = new THREE.BoxGeometry(w * S, h * S, d * S);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set((x + w / 2 - m.W / 2) * S, (y + h / 2) * S, (z + d / 2 - m.D / 2) * S);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.part = p;
      if (edges) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat));
      group.add(mesh);
      meshes.push(mesh);
    };
    for (const p of built.parts) {
      if (p.mat === 'front' && fronts === 'hidden') continue;
      const isFrontPanel = p.name === 'Дверь' || p.name === 'Фасад ящика';
      if (!isFrontPanel || style === 'flat') addBox(p, p.box, matFor(p));
      else frontStyled(p, style, addBox);
      if (isFrontPanel && fronts !== 'hidden') addHandle(m, p);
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

  // Фасад с рамкой, стеклом или фрезеровкой: рамка из четырёх брусков и филёнка/стекло внутри.
  const glassMat = new THREE.MeshPhysicalMaterial({ color: '#cfe3ea', roughness: 0.05, transmission: 0.6, transparent: true, opacity: 0.35 });
  const grooveMat = new THREE.MeshStandardMaterial({ color: '#000000', transparent: true, opacity: 0.28 });
  function frontStyled(p, style, addBox) {
    const [x, y, z, w, h, d] = p.box;
    const mat = matFor(p);
    if (style === 'groove') {
      addBox(p, p.box, mat);
      const k = Math.min(70, w / 5, h / 5), g = 6;
      for (const b of [[x + k, y + k, w - 2 * k, g], [x + k, y + h - k - g, w - 2 * k, g]]) addBox(p, [b[0], b[1], z + d, b[2], b[3], 0.6], grooveMat, false);
      for (const b of [[x + k, y + k, g, h - 2 * k], [x + w - k - g, y + k, g, h - 2 * k]]) addBox(p, [b[0], b[1], z + d, b[2], b[3], 0.6], grooveMat, false);
      return;
    }
    const f = Math.min(style === 'shaker' ? 45 : 60, w / 3, h / 3);
    addBox(p, [x, y, z, f, h, d], mat);
    addBox(p, [x + w - f, y, z, f, h, d], mat);
    addBox(p, [x + f, y, z, w - 2 * f, f, d], mat);
    addBox(p, [x + f, y + h - f, z, w - 2 * f, f, d], mat);
    const inner = [x + f, y + f, z + (style === 'glass' ? d * 0.4 : 0), w - 2 * f, h - 2 * f, style === 'glass' ? 4 : d * 0.55];
    addBox(p, inner, style === 'glass' && p.name === 'Дверь' ? glassMat : mat, style !== 'glass');
  }
  const handleMat = new THREE.MeshStandardMaterial({ color: '#2a2b2e', metalness: 0.7, roughness: 0.35 });
  function addHandle(m, p) {
    const hp = handlePlace(m, p);
    if (!hp) return;
    handleMat.color.set(m.style.handleColor || '#2a2b2e');
    const [bx, by, bz, , , bd] = p.box;
    // система детали → мир: у двери длина вдоль y, у фасада ящика — вдоль x
    const wx = p.name === 'Дверь' ? bx + hp.y : bx + hp.x, wy = p.name === 'Дверь' ? by + hp.x : by + hp.y, wz = bz + bd;
    const at = (xx, yy, zz) => new THREE.Vector3((xx - m.W / 2) * S, yy * S, (zz - m.D / 2) * S);
    const g = new THREE.Group();
    if (hp.kind === 'knob') {
      const k = new THREE.Mesh(new THREE.SphereGeometry(14 * S, 20, 14), handleMat);
      k.position.copy(at(wx, wy, wz + 22)); g.add(k);
    } else {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(6 * S, 6 * S, hp.len * S, 16), handleMat);
      bar.position.copy(at(wx, wy, wz + 30));
      if (!hp.vertical) bar.rotation.z = Math.PI / 2;
      g.add(bar);
      const span = (hp.len - 20) / 2;
      for (const sgn of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(4.5 * S, 4.5 * S, 30 * S, 12), handleMat);
        post.rotation.x = Math.PI / 2;
        post.position.copy(hp.vertical ? at(wx, wy + sgn * span, wz + 15) : at(wx + sgn * span, wy, wz + 15));
        g.add(post);
      }
    }
    g.traverse((o) => { o.castShadow = true; });
    group.add(g);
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
