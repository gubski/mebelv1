import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { textureFor, SURFACE } from './textures.js';
import { handlePlace } from './drill.js';

const S = 0.001; // мм → метры

export function createView(host, { onPick, onHolo = () => {}, onMove = () => {} }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#eef0f3');
  const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 100);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.zoomToCursor = true; // колесо приближает туда, где курсор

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

  // Каждая деталь лежит в своём «держателе»: outer — для голограммы (разлёт), mover — дверь/ящик (открывание).
  let units = [], curM = null;
  const P = (x, y, z) => new THREE.Vector3((x - curM.W / 2) * S, y * S, (z - curM.D / 2) * S);
  function unitFor(p, m) {
    const outer = new THREE.Group(), mover = new THREE.Group(), inner = new THREE.Group();
    outer.add(mover); mover.add(inner); group.add(outer);
    const [x, y, z, w, h, d] = p.box;
    const u = { p, outer, mover, inner, kind: 'fixed', center: P(x + w / 2, y + h / 2, z + d / 2) };
    if (p.name === 'Дверь' && p.hinge) {
      // распашная — вокруг боковой кромки, подъёмная — вокруг верхней, откидная — вокруг нижней
      const mech = p.mech || 'hinge';
      if (mech === 'fold') {
        // гармошка: обе половины поворачиваются у петель корпуса, вторая ещё и в стыке — получается «V»
        const pv = P(p.pivotX, 0, z + d);
        mover.position.copy(pv);
        u.kind = 'door'; u.rot = 'y'; u.amt = (p.hinge === 'r' ? 1 : -1) * 1.4; u.okey = p.foldOf || p.key;
        if (p.fold === 2) {
          const joint = new THREE.Group(), jp = P(p.jointX, 0, z + d);
          mover.remove(inner); mover.add(joint); joint.add(inner);
          joint.position.copy(jp).sub(pv); inner.position.copy(jp).negate();
          u.joint = joint;
        } else inner.position.copy(pv).negate();
        units.push(u);
        return u;
      }
      const pivot = mech === 'lift' ? P(x, y + h, z + d) : mech === 'flap' ? P(x, y, z + d) : P(p.hinge === 'r' ? x + w : x, 0, z + d);
      mover.position.copy(pivot); inner.position.copy(pivot).negate();
      u.kind = 'door'; u.okey = p.key;
      if (mech === 'hinge') { u.rot = 'y'; u.amt = (p.hinge === 'r' ? 1 : -1) * 1.75; }
      else { u.rot = 'x'; u.amt = mech === 'lift' ? -1.35 : 1.5; }
    }
    if (p.name === 'Дверь-купе') {
      // купе едет вбок: передняя дверь — влево на соседнюю, задняя — вправо (крайняя правая — влево)
      u.kind = 'door'; u.okey = p.key; u.rot = 'slide'; u.track = p.track;
      u.amt = (p.track ? -1 : p.slot < p.count - 1 ? 1 : -1) * p.slideW * S;
    }
    const dk = /^(s\d+-c\d+-([di])\d+)-/.exec(p.key || '');
    if (dk) {
      const side = built0.parts.find((q) => q.key === `${dk[1]}-side-l`);
      u.kind = 'drawer'; u.slide = (side ? side.box[5] : 400) * (dk[2] === 'i' ? 0.55 : 0.7) * S;
      u.inner2 = dk[2] === 'i';
      if (u.inner2) u.inside = { sec: p.sec, y: y + h / 2, x: x + w / 2 }; else u.okey = dk[1];
    }
    units.push(u);
    return u;
  }
  let built0 = null;

  function update(m, built) {
    group.clear();
    meshes = []; units = []; curM = m; built0 = built;
    const style = m.style?.front || 'flat';
    let target = group;
    const addBox = (p, [x, y, z, w, h, d], mat, edges = true) => {
      const geo = new THREE.BoxGeometry(w * S, h * S, d * S);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set((x + w / 2 - m.W / 2) * S, (y + h / 2) * S, (z + d / 2 - m.D / 2) * S);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.part = p;
      if (edges) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat));
      target.add(mesh);
      meshes.push(mesh);
    };
    for (const p of built.parts) {
      if (p.mat === 'front' && fronts === 'hidden') continue;
      target = unitFor(p, m).inner;
      const isFrontPanel = p.name === 'Дверь' || p.name === 'Фасад ящика';
      if (!isFrontPanel || style === 'flat') addBox(p, p.box, matFor(p));
      else frontStyled(p, style, addBox);
      if (p.mirror) addBox(p, [p.box[0] + 40, p.box[1] + 60, p.box[2] + p.box[5], p.box[3] - 80, p.box[4] - 120, 2], mirrorMat, false);
      if (isFrontPanel && fronts !== 'hidden') addHandle(m, p, target);
    }
    target = group;
    for (const e of built.extras) addExtra(m, e);
    const size = `${m.W}|${m.H}|${m.D}`;
    if (!framed || size !== lastSize) { frame(m); framed = true; lastSize = size; }
    if (selected) select(selected);
    if (holo.on) holoApply(true);
    // что за какой дверью: внутренние ящики и выдвижные аксессуары открываются вместе со своей дверью
    for (const u of units) if (u.inside) u.doors = doorsAt(u.inside.sec, u.inside.y, u.inside.x);
    for (const u of units) u.t = tNow.get(u.p.key) ?? targetOf(u);
    applyMotion(true);
  }

  // Наполнение: штанга, опоры и аксессуары дизайнера.
  const metal = new THREE.MeshStandardMaterial({ color: '#b8bcc2', metalness: 0.8, roughness: 0.3 });
  const ledMat = new THREE.MeshStandardMaterial({ color: '#fff6dd', emissive: '#ffe9b0', emissiveIntensity: 1.4 });
  const mirrorMat = new THREE.MeshStandardMaterial({ color: '#c9d6de', metalness: 0.35, roughness: 0.08, emissive: '#3a4a55', emissiveIntensity: 0.25 });
  const rod = (a, b, r = 4) => {
    const len = a.distanceTo(b);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r * S, r * S, len, 8), metal);
    c.position.copy(a).add(b).multiplyScalar(0.5);
    c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    c.castShadow = true;
    return c;
  };
  function addExtra(m, e) {
    const g = new THREE.Group();
    const u = { p: { key: `extra-${units.length}` }, outer: new THREE.Group(), mover: new THREE.Group(), inner: g, kind: e.slide ? 'drawer' : 'fixed', slide: (e.slide || 0) * S, inner2: true, inside: { sec: e.sec, y: e.box ? e.box[1] + e.box[4] / 2 : e.y, x: e.box ? e.box[0] + e.box[3] / 2 : (e.x0 + e.x1) / 2 } };
    u.outer.add(u.mover); u.mover.add(g); group.add(u.outer);
    if (e.type === 'rail') {
      g.add(rod(P(e.x0, e.y, e.z), P(e.x1, e.y, e.z), 12.5));
    }
    if (e.type === 'leg') {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, e.h * S, 20), metal);
      leg.position.set((e.x - m.W / 2) * S, (e.h / 2) * S, (e.z - m.D / 2) * S);
      leg.castShadow = true;
      g.add(leg);
    }
    if (e.type === 'lift') {
      // пантограф: штанга на рычагах, крепится к боковинам
      g.add(rod(P(e.x0, e.y, e.z), P(e.x1, e.y, e.z), 12.5));
      for (const xx of [e.x0, e.x1]) { g.add(rod(P(xx, e.y, e.z), P(xx, e.y + 260, e.z - 120), 6)); g.add(rod(P(xx, e.y + 260, e.z - 120), P(xx, e.y + 520, e.z - 40), 6)); }
    }
    if (e.type === 'basket' || e.type === 'shoes' || e.type === 'trousers') {
      const [x, y, z, w, h, d] = e.box;
      const c = [[x, z], [x + w, z], [x + w, z + d], [x, z + d]];
      for (let i = 0; i < 4; i++) {
        const [ax, az] = c[i], [bx, bz] = c[(i + 1) % 4];
        g.add(rod(P(ax, y, az), P(bx, y, bz), 3));
        if (e.type === 'basket') g.add(rod(P(ax, y + h, az), P(bx, y + h, bz), 3));
        if (e.type === 'basket') g.add(rod(P(ax, y, az), P(ax, y + h, az), 3));
      }
      if (e.type === 'basket') for (let k = 1; k < 8; k++) g.add(rod(P(x + (w * k) / 8, y, z), P(x + (w * k) / 8, y, z + d), 2));
      if (e.type === 'shoes') for (let k = 0; k < 2; k++) { const zz = z + d * (0.25 + 0.5 * k); g.add(rod(P(x, y + 40 + 60 * (1 - k), zz), P(x + w, y + 40 + 60 * (1 - k), zz), 5)); }
      if (e.type === 'trousers') for (let k = 1; k < 9; k++) g.add(rod(P(x, y + h, z + (d * k) / 9), P(x + w, y + h, z + (d * k) / 9), 4));
      if (e.type === 'trousers') for (const xx of [x, x + w]) g.add(rod(P(xx, y, z), P(xx, y + h, z), 4));
    }
    if (e.type === 'led') {
      const geo = new THREE.BoxGeometry((e.x1 - e.x0) * S, 8 * S, 16 * S);
      const led = new THREE.Mesh(geo, ledMat);
      led.position.copy(P((e.x0 + e.x1) / 2, e.y - 4, e.z));
      g.add(led);
      const light = new THREE.PointLight('#ffe7b0', 0.35, 1.2);
      light.position.copy(P((e.x0 + e.x1) / 2, e.y - 80, e.z));
      g.add(light);
    }
    u.center = new THREE.Box3().setFromObject(g).getCenter(new THREE.Vector3());
    units.push(u);
  }

  // ---------- Открывание дверей и ящиков ----------
  // Состояние хранится по ключу двери/ящика, поэтому переживает перестройку модели.
  // Двери и ящики открываются все сразу (кнопка) или по одной (двойной щелчок).
  const openState = new Map(), tNow = new Map();
  let onOpenChange = () => {};
  const ease = (t) => t * t * (3 - 2 * t);
  // какие двери закрывают точку (купе — по ширине, распашные — в своей секции по высоте)
  const doorsAt = (sec, y, x) => units.filter((d) => d.kind === 'door' && (d.rot === 'slide'
    ? x >= d.p.box[0] && x <= d.p.box[0] + d.p.box[3]
    : (d.p.secs || [d.p.sec]).includes(sec) && y >= d.p.box[1] - 1 && y <= d.p.box[1] + d.p.box[4] + 1)).map((d) => d.p.key);
  function targetOf(u) {
    if (u.okey) return openState.get(u.okey) || 0;
    if (u.inside) return u.doors?.length ? Math.max(...u.doors.map((k) => openState.get(k) || 0)) : openState.get('free') || 0;
    return 0;
  }
  function applyMotion(force, dt = 1 / 60) {
    for (const u of units) {
      if (u.kind !== 'door' && u.kind !== 'drawer') continue;
      const tg = targetOf(u);
      if (!force && u.t === tg) continue;
      if (!force) u.t = tg > u.t ? Math.min(1, u.t + dt / 1.1) : Math.max(0, u.t - dt / 1.1);
      tNow.set(u.p.key, u.t);
      const k = ease(u.t);
      if (u.rot === 'y') { u.mover.rotation.y = u.amt * k; if (u.joint) u.joint.rotation.y = -2 * u.amt * k; }
      else if (u.rot === 'x') u.mover.rotation.x = u.amt * k;
      else if (u.rot === 'slide') u.mover.position.x = u.amt * k;
      else u.mover.position.z = u.slide * (u.inner2 ? ease(Math.max(0, u.t * 1.6 - 0.6)) : k);
    }
  }
  const anyOpen = () => [...openState.values()].some((v) => v);
  function setOpenAll(v) {
    // у купе открываются передние двери (уезжают на задние), иначе всё разъедется
    for (const u of units) if (u.okey) openState.set(u.okey, v && !(u.rot === 'slide' && u.track === 0) ? 1 : 0);
    openState.set('free', v ? 1 : 0);
    onOpenChange(anyOpen());
  }
  function toggle(keys) {
    if (!keys.length) return;
    const v = keys.some((k) => openState.get(k)) ? 0 : 1;
    for (const k of keys) openState.set(k, v);
    onOpenChange(anyOpen());
  }

  // ---------- Голограмма: 5 щелчков в одну точку — детали разлетаются и парят ----------
  const holo = { on: false, t: 0, start: 0 };
  const holoMat = new THREE.MeshBasicMaterial({ color: '#5fd4ff', transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const holoEdge = new THREE.LineBasicMaterial({ color: '#8fe6ff', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending });
  const holoGrid = new THREE.Group();
  {
    const grid = new THREE.PolarGridHelper(2.2, 16, 8, 96, '#2a7fa8', '#1b4d66');
    grid.material.transparent = true; grid.material.opacity = 0.6;
    holoGrid.add(grid);
    holoGrid.visible = false;
    scene.add(holoGrid);
  }
  const bgDay = new THREE.Color('#eef0f3'), bgHolo = new THREE.Color('#07131d');
  function holoApply(on) {
    for (const mesh of meshes) {
      if (on) { if (!mesh.userData.mat0) mesh.userData.mat0 = mesh.userData.base || mesh.material; mesh.material = holoMat; }
      else if (mesh.userData.mat0) { mesh.material = mesh.userData.mat0; mesh.userData.mat0 = null; mesh.userData.base = null; }
      mesh.castShadow = !on;
      for (const c of mesh.children) if (c.isLineSegments) c.material = on ? holoEdge : edgeMat;
    }
    group.traverse((o) => { if (o.isMesh && !meshes.includes(o)) { if (on) { o.userData.mat0 ||= o.material; o.material = holoMat; } else if (o.userData.mat0) { o.material = o.userData.mat0; o.userData.mat0 = null; } } if (o.isLight) o.visible = !on; });
    floor.visible = !on;
    holoGrid.visible = on;
    if (on && selected) selected = null;
  }
  function setHolo(on) {
    if (holo.on === on) return;
    holo.on = on;
    holoApply(on);
    hint.hidden = !on;
    onHolo(on);
  }
  const hint = document.createElement('div');
  hint.className = 'holo-hint';
  hint.hidden = true;
  hint.innerHTML = '<span>Режим голограммы</span><button type="button">Собрать обратно</button>';
  hint.querySelector('button').onclick = () => setHolo(false);
  host.appendChild(hint);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && holo.on) setHolo(false); });
  const clicks = [];
  function countClick(x, y) {
    const now = performance.now();
    clicks.push({ x, y, t: now });
    while (clicks.length && now - clicks[0].t > 2000) clicks.shift();
    const near = clicks.filter((c) => Math.hypot(c.x - x, c.y - y) < 30);
    if (near.length >= 5) { clicks.length = 0; setHolo(!holo.on); return true; }
    return false;
  }
  let lastTime = 0;
  function animateHolo(time) {
    const dt = Math.min(0.1, (time - lastTime) / 1000 || 0);
    lastTime = time;
    const goal = holo.on ? 1 : 0;
    if (holo.t === goal && !holo.on) return;
    holo.t = goal > holo.t ? Math.min(1, holo.t + dt / 1.4) : Math.max(0, holo.t - dt / 0.9);
    const k = ease(holo.t), s = time / 1000;
    const c = new THREE.Vector3(0, curM ? curM.H * S * 0.5 : 1, 0);
    units.forEach((u, i) => {
      const off = u.center.clone().sub(c).multiplyScalar(0.75 * k);
      const ph = i * 1.37;
      off.y += k * (0.08 + Math.sin(s * 1.3 + ph) * 0.025);
      u.outer.position.copy(off);
      u.outer.rotation.set(Math.sin(s * 0.7 + ph) * 0.06 * k, Math.sin(s * 0.5 + ph * 1.3) * 0.1 * k, 0);
    });
    holoGrid.rotation.y = s * 0.15;
    holoGrid.position.y = 0.002;
    scene.background.copy(bgDay).lerp(bgHolo, k);
    if (holo.t === 0) { scene.background.copy(bgDay); units.forEach((u) => { u.outer.position.set(0, 0, 0); u.outer.rotation.set(0, 0, 0); }); }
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
  function addHandle(m, p, target = group) {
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
    target.add(g);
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
    if (holo.on) return;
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
    if (countClick(e.clientX, e.clientY) || holo.on) return;
    const rect = renderer.domElement.getBoundingClientRect();
    ptr.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(meshes, false)[0];
    const p = hit?.object.userData.part || null;
    onPick(p, { add: e.metaKey || e.ctrlKey }); // Cmd (Mac) / Ctrl (Windows) — добавить к выделению
  });

  // Двойной щелчок: открыть/закрыть одну дверь или ящик.
  // По полке, стенке или внутреннему ящику — открывается дверь, за которой это стоит.
  renderer.domElement.addEventListener('dblclick', (e) => {
    if (holo.on) return;
    const rect = renderer.domElement.getBoundingClientRect();
    ptr.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(meshes, false)[0];
    const p = hit?.object.userData.part;
    if (!p) return;
    select(null); onPick(null);
    const u = units.find((x) => x.p === p);
    if (u?.okey) return toggle([u.okey]);
    const y = hit.point.y / S;
    const x = hit.point.x / S + curM.W / 2;
    let keys = u?.doors || doorsAt(p.sec, y, x);
    if (!keys.length && p.sec === undefined) keys = units.filter((d) => d.kind === 'door' && y >= d.p.box[1] && y <= d.p.box[1] + d.p.box[4] && x >= d.p.box[0] - 20 && x <= d.p.box[0] + d.p.box[3] + 20).map((d) => d.p.key);
    toggle(keys);
  });

  // ---------- Режим «Двигать»: полки тянутся вверх-вниз, перегородки — влево-вправо ----------
  let moveOn = false, mv = null;
  const tip = document.createElement('div');
  tip.className = 'move-tip'; tip.hidden = true;
  host.appendChild(tip);
  const movable = (p) => {
    let r = /^s(\d+)-shelf(\d+)$/.exec(p?.key || '');
    if (r) return { kind: 'shelf', si: +r[1], ci: +r[2], axis: 'y' };
    r = /^s(\d+)-partition$/.exec(p?.key || '');
    if (r) return { kind: 'partition', si: +r[1], axis: 'x' };
    return null;
  };
  // в режиме «Двигать» фасады прозрачные и не мешают достать полку
  const hitAt = (e) => {
    const rect = renderer.domElement.getBoundingClientRect();
    ptr.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    return ray.intersectObjects(meshes, false).find((h) => h.object.userData.part.mat !== 'front');
  };
  // сдвиг в мм с шагом: у полок 32 мм (система 32), у перегородок 10 мм; с Alt — без шага
  function moveCalc(mvx, d, free) {
    const r = Math.round;
    if (mvx.kind === 'shelf') {
      const cs = curM.sections[mvx.si].comps, a = cs[mvx.ci].h, tot = a + cs[mvx.ci + 1].h;
      let na = a + d; if (!free) na = Math.round(na / 32) * 32;
      na = Math.max(60, Math.min(tot - 60, na));
      return { d: na - a, text: `Отсек ниже: ${r(na)} мм · выше: ${r(tot - na)} мм` };
    }
    const ss = curM.sections, a = ss[mvx.si - 1].w, tot = a + ss[mvx.si].w;
    let na = a + d; if (!free) na = Math.round(na / 10) * 10;
    na = Math.max(100, Math.min(tot - 100, na));
    return { d: na - a, text: `Секция слева: ${r(na)} мм · справа: ${r(tot - na)} мм` };
  }
  host.addEventListener('pointerdown', (e) => {
    if (!moveOn || holo.on || e.button !== 0) return;
    const hit = hitAt(e), p = hit?.object.userData.part, mvx = movable(p);
    if (!mvx) return;
    controls.enabled = false; // не вращать камеру, пока тянем деталь
    const n = camera.getWorldDirection(new THREE.Vector3()).negate();
    mv = { ...mvx, p, start: hit.point.clone(), plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, hit.point), unit: units.find((u) => u.p === p), d: 0 };
    renderer.domElement.style.cursor = 'grabbing';
  }, true);
  addEventListener('pointermove', (e) => {
    if (!mv) {
      if (moveOn && e.target === renderer.domElement) { const mvx = movable(hitAt(e)?.object.userData.part); renderer.domElement.style.cursor = mvx ? (mvx.axis === 'y' ? 'ns-resize' : 'ew-resize') : ''; }
      return;
    }
    const rect = renderer.domElement.getBoundingClientRect();
    ptr.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const pt = ray.ray.intersectPlane(mv.plane, new THREE.Vector3());
    if (!pt) return;
    const c = moveCalc(mv, (pt[mv.axis] - mv.start[mv.axis]) / S, e.altKey);
    mv.d = c.d;
    mv.unit.outer.position[mv.axis] = c.d * S;
    tip.hidden = false; tip.textContent = c.text;
    tip.style.left = `${e.clientX - rect.left + 14}px`; tip.style.top = `${e.clientY - rect.top + 14}px`;
  });
  addEventListener('pointerup', () => {
    if (!mv) return;
    const d = mv; mv = null;
    controls.enabled = true; tip.hidden = true; renderer.domElement.style.cursor = '';
    if (Math.abs(d.d) < 0.5) { d.unit.outer.position.set(0, 0, 0); return; }
    onMove({ kind: d.kind, si: d.si, ci: d.ci, d: d.d });
  });

  // Готовые виды: спереди, сбоку, сверху, 3/4
  function viewPreset(v) {
    if (!curM) return;
    const t = new THREE.Vector3(0, curM.H * S * 0.5, 0), dist = baseDist;
    controls.target.copy(t);
    if (v === 'front') camera.position.set(0, t.y, dist);
    else if (v === 'side') camera.position.set(dist, t.y, 0);
    else if (v === 'top') camera.position.set(0, t.y + dist, 0.001);
    else if (v === 'back') camera.position.set(0, t.y, -dist);
    else return frame(curM);
    controls.update();
  }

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
  let loopT = 0;
  renderer.setAnimationLoop((time) => { const dt = Math.min(0.1, (time - loopT) / 1000 || 0); loopT = time; applyMotion(false, dt); animateHolo(time); controls.update(); renderer.render(scene, camera); });

  return {
    update,
    select,
    setFronts(v) { fronts = v; },
    reframe: (m) => frame(m),
    setZoom, zoom,
    onZoom(fn) { onZoom = fn; },
    snapshot: () => renderer.domElement.toDataURL('image/png'),
    setOpen: setOpenAll,
    toggleDoors: toggle,
    setMove(v) { moveOn = v; if (!v) renderer.domElement.style.cursor = ''; },
    viewPreset,
    isOpen: anyOpen,
    onOpenChange(fn) { onOpenChange = fn; },
    setHolo, isHolo: () => holo.on,
  };
}
