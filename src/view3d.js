import { thickAx } from './joints.js';
import { cutOf } from './room.js';
import { compAt, sectionAt } from './cfg.js';
import { innerDims, manualDims } from './dims.js';
import * as THREE from 'three';
import { tr } from './i18n.js';
import { uAuto } from './units.js';
import { manyFingers, longTouch } from './touch.js';
import { faceGeometry } from './facegeo.js';
import { createCut3d } from './cut3d.js';
import { drillMap } from './drill.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createNav3d } from './nav3d.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { WebGLPathTracer, DenoiseMaterial } from 'three-gpu-pathtracer';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { texSet, boxUV, SURFACE } from './textures.js';
import { TILE } from './texgen.js';
import { grow, insidePoly, isPoly, linkOf, wallAt, wallIds, wallOf } from './walls.js';
import { MARKS, isRound } from './wallmarks.js';
import { modelNow, loadModel, placeModel } from './assets.js';
import { thingObject } from './things3d.js';
import { APPL_THING, isThing } from './things.js';
import { handlePlace } from './drill.js';
import { FRONT_STYLES, HANDLES, GOLA, handleOf } from './model.js';
import { flatProfile } from './shape.js';
import { roomProps } from './props.js';
import { hardwarePlace, fitPlace } from './hardware.js';
import { createEdit3d } from './edit3d.js';
import { snapAlong } from './guides.js';

const S = 0.001; // мм → метры

export function createView(host, { onPick, onHolo = () => {}, onMove = () => {}, roomDrag = null, onEdit = null, onLive = () => {}, panelAt = () => null, onDbl = () => false, onDim = null, onAdd = null, onHover = null, grabs = () => false, topOf, onPad = () => {} }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // мягкость — shadow.radius (PCFSoft в three 0.18x убран)
  host.appendChild(renderer.domElement);
  // «Реалистично»: студийный свет-отражение (RoomEnvironment — программно, без картинок), мягкие тени,
  // затенение в углах и стыках (GTAO), скруглённые на 1 мм кромки деталей, лак с бликом.
  // Выключается в меню «Вид» — для слабых компьютеров.
  let real = true, shellShown = false;
  const envScene = new RoomEnvironment();
  const envTex = new THREE.PMREMGenerator(renderer).fromScene(envScene, 0.04).texture;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#ECE6DD');
  const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 100);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.zoomToCursor = true; // колесо приближает туда, где курсор

  const hemi = new THREE.HemisphereLight('#ffffff', '#b9bec7', 1.6);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffffff', 1.6);
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.002; sun.shadow.radius = 4;
  sun.position.set(-2.2, 4.2, 3.2); // свет сверху-слева-спереди: фасады не плоские, тень видна справа
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096); // настольное приложение: тени чётче
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 });
  scene.add(sun);
  // пол: в обычном виде — только тень; в реалистичном — матовый «студийный» пол цвета фона, уходящий в туман
  // (на нём тень и затенение у основания видны по-настоящему; прозрачный пол затенение углов стирает)
  const shadowFloor = new THREE.ShadowMaterial({ opacity: 0.18 });
  const studioFloor = new THREE.MeshStandardMaterial({ color: '#ECE6DD', roughness: 1 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), shadowFloor);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  // постобработка: обычный кадр → затенение углов → тонировка цвета
  // свой буфер с 4× сглаживанием: без него постобработка теряет сглаживание краёв («лесенка»)
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));
  const gtao = new GTAOPass(scene, camera, 300, 200);
  gtao.updateGtaoMaterial({ radius: 0.07, distanceExponent: 2, thickness: 0.5, scale: 1, samples: 16 });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 10, rings: 2, samples: 16 }); // сглаживание «зерна»
  gtao.blendIntensity = 0.75;
  composer.addPass(gtao);
  // вечером лампы и подсветка слегка светятся ореолом (порог высокий — светятся только сами лампы, не стены)
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.25, 0.35, 2.5);
  bloom.enabled = false;
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  // Свет: 'studio' (ровный студийный), 'day' (солнце, в помещении — через окно), 'evening' (тёплые лампы, подсветка).
  let light = 'studio', lastRoom = null;
  const rig = new THREE.Group(); scene.add(rig);
  const lampMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffd9a8', emissiveIntensity: 6, roughness: 0.4 });
  const SUN0 = [-2.2, 4.2, 3.2];
  const ledMat = new THREE.MeshStandardMaterial({ color: '#fff6dd', emissive: '#ffe9b0', emissiveIntensity: 1.4 });
  function applyLight() {
    rig.clear();
    const night = light === 'evening', day = light === 'day', R = roomMode ? lastRoom : null;
    sun.visible = !night; bloom.enabled = night;
    sun.color.set(day ? '#fff0d8' : '#ffffff');
    sun.intensity = real ? (day ? 3.4 : 1.6) : 1.6;
    if (real) { scene.environmentIntensity = night ? 0.06 : day ? 0.65 : 0.5; hemi.intensity = night ? 0.04 : 0.35; renderer.toneMappingExposure = night ? 1.15 : 0.92; }
    ledMat.emissiveIntensity = night ? 4 : 1.4;
    // солнце: в помещении днём — снаружи через первое окно (пятно света на полу), иначе как обычно
    if (R) {
      const { W: RW, H: RH, D: RD } = R.room, win = day ? (R.openings || []).find((o) => o.kind === 'window') : null;
      if (win) {
        const c = win.u + win.w / 2, out = 3.2, up = (win.y + win.h) * S + 2.2;
        const w = wallOf(R, win.wall), [wx, wz] = wallAt(R, win.wall, c), sh = win.wall === 'b' ? 0.9 : -0.9;
        sun.position.set((wx - RW / 2) * S - w.n[0] * out + w.t[0] * sh, up, (wz - RD / 2) * S - w.n[1] * out + w.t[1] * sh);
      } else sun.position.set(RW * S * 0.3, RH * S * 2, RD * S * 1.2);
      if (night) {
        // потолочные светильники сеткой ~1,5 м, чуть ниже потолка
        const nx = Math.max(1, Math.round(RW / 1600)), nz = Math.max(1, Math.round(RD / 1600));
        for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
          const x = ((i + 0.5) / nx - 0.5) * RW * S, z = ((j + 0.5) / nz - 0.5) * RD * S, y = (RH - 30) * S;
          if (isPoly(R) && !insidePoly(R.room.pts, x / S + RW / 2, z / S + RD / 2)) continue;
          const pl = new THREE.PointLight('#ffe4c4', 9, 0, 2); pl.position.set(x, y - 0.06, z); rig.add(pl);
          const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 24), lampMat); disc.position.set(x, y, z); rig.add(disc);
        }
      }
    } else {
      sun.position.set(...(day ? [-3.0, 3.6, 2.4] : SUN0));
      if (night && curM) {
        const H = (curM.H || 2000) * S, W = (curM.W || 1000) * S;
        for (const sx of [-1, 1]) { const pl = new THREE.PointLight('#ffd6a0', 7, 0, 2); pl.position.set(sx * (W / 2 + 0.6), H + 0.5, 1.4); rig.add(pl); }
      }
    }
  }
  function applyQuality() {
    scene.environment = real ? envTex : null;
    renderer.toneMapping = real ? THREE.NeutralToneMapping : THREE.NoToneMapping;
    scene.environmentIntensity = 0.5;
    renderer.toneMappingExposure = real ? 0.92 : 1;
    hemi.intensity = real ? 0.35 : 1.6;
    sun.intensity = real ? 1.6 : 1.6;
    edgeMat.opacity = real ? 0.16 : 0.55;
    floor.material = real && !shellShown ? studioFloor : shadowFloor; // в помещении свой пол
    studioFloor.color.copy(scene.background).multiplyScalar(1.12);
    scene.fog = real ? new THREE.Fog(scene.background, 14, 38) : null;
    applyLight();
  }

  const group = new THREE.Group();
  scene.add(group);
  // Размеры на 3D: габариты ширина / высота / глубина, линии поверх деталей.
  const dimsG = new THREE.Group();
  scene.add(dimsG);
  const dimMat = new THREE.LineBasicMaterial({ color: '#1f5fbf', depthTest: false, transparent: true, toneMapped: false });
  function dimLabel(text, size) {
    text = uAuto(tr(text));
    const c = document.createElement('canvas'), fs = 64;
    const g = c.getContext('2d');
    g.font = `600 ${fs}px system-ui, sans-serif`;
    const w = Math.ceil(g.measureText(text).width) + 28;
    c.width = w; c.height = fs + 24;
    g.font = `600 ${fs}px system-ui, sans-serif`;
    g.fillStyle = 'rgba(255,255,255,.92)'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#1f5fbf'; g.textBaseline = 'middle'; g.fillText(text, 14, c.height / 2 + 2);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, toneMapped: false }));
    sp.scale.set(size * c.width / c.height, size, 1);
    sp.renderOrder = 11;
    return sp;
  }
  const manMat = new THREE.LineBasicMaterial({ color: '#b0523e', depthTest: false, transparent: true, toneMapped: false }), dotGeo = new THREE.SphereGeometry(1, 10, 8);
  const dotMat = ['#1f5fbf', '#b0523e'].map((color) => new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, toneMapped: false }));
  let lastBuilt = null;
  function buildDims(m, built) {
    for (const o of [...dimsG.children]) { if (o.geometry !== dotGeo && !o.isSprite) o.geometry?.dispose(); if (o.isSprite) { o.material.map?.dispose(); o.material.dispose(); } }
    dimsG.clear();
    if (!m) return;
    const { W, H, D } = m, off = Math.max(80, Math.max(W, H) * 0.05), tk = off * 0.35, lab = Math.max(W, H, D) * 0.035 * S;
    const V = (x, y, z) => new THREE.Vector3((x - W / 2) * S, y * S, (z - D / 2) * S);
    const seg = (pts) => { const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), dimMat); l.renderOrder = 10; dimsG.add(l); };
    const put = (text, v, k) => { const sp = dimLabel(text, lab); sp.userData.dim = { path: k, v: m[k] }; sp.position.copy(v); dimsG.add(sp); };
    if (look.dims) {
    // ширина — спереди внизу
    const zw = D + off;
    seg([V(0, 0, D), V(0, 0, zw + tk), V(W, 0, D), V(W, 0, zw + tk), V(0, 0, zw), V(W, 0, zw), V(-tk, 0, zw + tk), V(tk, 0, zw - tk), V(W - tk, 0, zw + tk), V(W + tk, 0, zw - tk)]);
    put(`${Math.round(W)}`, V(W / 2, 0, zw + off * 0.6), 'W');
    // высота — справа спереди
    const xh = W + off;
    seg([V(W, 0, D), V(xh + tk, 0, D), V(W, H, D), V(xh + tk, H, D), V(xh, 0, D), V(xh, H, D), V(xh - tk, -tk, D), V(xh + tk, tk, D), V(xh - tk, H - tk, D), V(xh + tk, H + tk, D)]);
    put(`${Math.round(H)}`, V(xh + off * 0.9, H / 2, D), 'H');
    // глубина — справа сверху
    seg([V(W, H, 0), V(xh + tk, H, 0), V(xh, H, 0), V(xh, H, D), V(xh - tk, H, -tk), V(xh + tk, H, tk), V(xh - tk, H, D - tk), V(xh + tk, H, D + tk)]);
    put(`${Math.round(D)}`, V(xh + off * 0.9, H + off * 0.3, D / 2), 'D');
    }
    // внутренние: ширины секций и высоты отсеков; поставленные вручную
    const own = (d, mat, k) => {
      const A = V(...d.a), B = V(...d.b), l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([A, B]), mat); l.renderOrder = 10; dimsG.add(l);
      for (const q of [A, B]) { const s = new THREE.Mesh(dotGeo, dotMat[mat === dimMat ? 0 : 1]); s.position.copy(q); s.scale.setScalar(lab * 0.09); s.renderOrder = 10; dimsG.add(s); }
      const sp = dimLabel(String(d.v).replace('.', ','), lab * k); if (d.node) sp.userData.dim = { node: d.node, v: d.v }; sp.position.copy(A).add(B).multiplyScalar(0.5); dimsG.add(sp);
    };
    if (look.dimsIn) innerDims(m, off).forEach((d) => own(d, dimMat, 0.72));
    if (built) manualDims(m, built.parts).forEach((d) => own(d, manMat, 0.8));
  }
  // root — куда кладутся детали текущего изделия; в помещении у каждого модуля свой держатель.
  // pre — приставка к ключам (id модуля), чтобы двери разных модулей открывались отдельно.
  let root = group, pre = '', curItem = null, roomMode = false;
  const edgeMat = new THREE.LineBasicMaterial({ color: '#2b2f36', transparent: true, opacity: 0.55 });
  applyQuality();
  const selMat = new THREE.MeshStandardMaterial({ color: '#79a588', roughness: 0.55, emissive: '#1d3324', emissiveIntensity: 0.25 });
  let meshes = [], selected = null, fronts = 'solid', framed = false, lastSize = [0, 0, 0];

  // Материал детали: общий набор карт (цвет, рельеф, блеск) на материал; развёртку в мм делает addBox.
  const matFor = (p) => {
    if (p.look === 'mirror') return new THREE.MeshStandardMaterial({ color: p.color, roughness: real ? 0.03 : 0.3, metalness: real ? 1 : 0.2 });
    if (p.mat === 'glass' || p.look === 'glass') return new THREE.MeshPhysicalMaterial({ color: p.color, roughness: 0.04, transmission: real ? 0.92 : 0, transparent: !real, opacity: real ? 1 : 0.35, thickness: p.T * S, ior: 1.5 });
    const isFront = p.mat === 'front';
    const ghost = isFront && fronts === 'ghost';
    // без выбранной текстуры в реалистичном виде — едва заметная структура плиты (ЛДСП не бывает «заливкой»)
    const tk = p.texture || (real && p.decor && !p.hw ? 'board' : null);
    const surf = SURFACE[p.texture] || SURFACE.none, ts = tk ? texSet(tk) : null;
    // polygonOffset: грань чуть «отодвинута», чтобы линии рёбер не пропадали пунктиром
    const o = { color: p.color, map: ts?.map || null, roughness: surf.roughness, metalness: surf.metalness, transparent: ghost, opacity: ghost ? 0.18 : 1, depthWrite: !ghost, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 };
    if (ts && real) {
      if (ts.normalMap) o.normalMap = ts.normalMap;
      o.normalScale = new THREE.Vector2(ts.bump, ts.bump);
      if (ts.roughnessMap) { o.roughnessMap = ts.roughnessMap; o.roughness = Math.min(1, surf.roughness / 0.7); }
      // фото-материал из пакета: шероховатость и металл — по его картам
      if (ts.pbr) { o.roughness = ts.roughnessMap ? 1 : 0.6; if (ts.metalnessMap) { o.metalnessMap = ts.metalnessMap; o.metalness = 1; } }
    }
    if (p.surf) { // свой материал: шероховатость, лак, металл, прозрачность заданы числами
      const q = p.surf, c = (q.clear || 0) / 100;
      if (q.rough != null) { o.roughness = Math.max(0.03, q.rough / 100); delete o.roughnessMap; }
      if (q.metal != null) { o.metalness = q.metal / 100; delete o.metalnessMap; }
      if (c && !real) { o.transparent = true; o.opacity = Math.min(o.opacity, 1 - c); }
      const mt = real ? new THREE.MeshPhysicalMaterial({ ...o, clearcoat: (q.coat || 0) / 100, clearcoatRoughness: 0.06, ...(c && !ghost ? { transmission: c, thickness: p.T * S, ior: 1.5 } : {}) }) : new THREE.MeshStandardMaterial(o);
      mt.userData.tk = ts ? tk : null; return mt;
    }
    // глянец (эмаль, акрил, лак): прозрачный слой лака с бликом поверх цвета
    const mt = real && surf.roughness < 0.3
      ? new THREE.MeshPhysicalMaterial({ ...o, roughness: Math.max(0.25, surf.roughness * 2), clearcoat: 1, clearcoatRoughness: surf.roughness * 0.6 })
      : new THREE.MeshStandardMaterial(o);
    mt.userData.tk = ts ? tk : null; // по какой текстуре делать развёртку (addBox)
    return mt;
  };
  // сдвиг рисунка детали в мм — по ключу, постоянный: соседние детали не копируют друг друга
  const hashShift = (k, t) => { let h = 2166136261; for (const ch of String(k)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return [(h % 997) / 997 * t[0], ((h >>> 10) % 991) / 991 * t[1]]; };

  // Каждая деталь лежит в своём «держателе»: outer — для голограммы (разлёт), mover — дверь/ящик (открывание).
  let units = [], curM = null, curPhoto = null;
  const P = (x, y, z) => new THREE.Vector3((x - curM.W / 2) * S, y * S, (z - curM.D / 2) * S);
  function unitFor(p, m) {
    const outer = new THREE.Group(), mover = new THREE.Group(), inner = new THREE.Group();
    outer.add(mover); mover.add(inner); root.add(outer);
    const [x, y, z, w, h, d] = p.box;
    const u = { p, outer, mover, inner, kind: 'fixed', center: P(x + w / 2, y + h / 2, z + d / 2), pre, tkey: pre + p.key };
    if ((p.name === 'Дверь' || p.name === 'Дверь гнутая') && p.hinge) {
      // распашная — вокруг боковой кромки, подъёмная — вокруг верхней, откидная — вокруг нижней
      const mech = p.mech || 'hinge';
      if (mech === 'fold') {
        // гармошка: обе половины поворачиваются у петель корпуса, вторая ещё и в стыке — получается «V»
        const pv = P(p.pivotX, 0, z + d);
        mover.position.copy(pv);
        u.kind = 'door'; u.rot = 'y'; u.amt = (p.hinge === 'r' ? 1 : -1) * 1.4; u.okey = pre + (p.foldOf || p.key);
        if (p.fold === 2) {
          const joint = new THREE.Group(), jp = P(p.jointX, 0, z + d);
          mover.remove(inner); mover.add(joint); joint.add(inner);
          joint.position.copy(jp).sub(pv); inner.position.copy(jp).negate();
          u.joint = joint;
        } else inner.position.copy(pv).negate();
        units.push(u);
        return u;
      }
      // гнутая дверь круглого торца: петли у корпуса — ось задана в детали (pivot [x, z])
      const pivot = p.pivot ? P(p.pivot[0], 0, p.pivot[1]) : mech === 'lift' ? P(x, y + h, z + d) : mech === 'flap' ? P(x, y, z + d) : P(p.hinge === 'r' ? x + w : x, 0, z + d);
      mover.position.copy(pivot); inner.position.copy(pivot).negate();
      u.kind = 'door'; u.okey = pre + (p.okey || p.key);
      if (mech === 'hinge') { u.rot = 'y'; u.amt = (p.hinge === 'r' ? 1 : -1) * (p.pivot ? 1.45 : 1.75); }
      else { u.rot = 'x'; u.amt = mech === 'lift' ? -1.35 : 1.5; }
    }
    if (p.name === 'Дверь-купе') {
      // купе едет вбок: передняя дверь — влево на соседнюю, задняя — вправо (крайняя правая — влево)
      u.kind = 'door'; u.okey = pre + p.key; u.rot = 'slide'; u.track = p.track;
      u.amt = (p.track ? -1 : p.slot < p.count - 1 ? 1 : -1) * p.slideW * S;
    }
    const dk = /^(s\d.*-c\d+-([di])\d+)-/.exec(p.key || '');
    if (dk) {
      const side = built0.parts.find((q) => q.key === `${dk[1]}-side-l`);
      u.kind = 'drawer'; u.slide = (side ? side.box[5] : 400) * (dk[2] === 'i' ? 0.55 : 0.7) * S;
      u.inner2 = dk[2] === 'i';
      if (u.inner2) u.inside = { sec: p.sec, y: y + h / 2, x: x + w / 2 }; else u.okey = pre + dk[1];
    }
    units.push(u);
    return u;
  }
  let built0 = null;

  let target = group;
  // деталь-коробка: координаты в системе текущего изделия (curM), кладётся в target
  const turnMesh = (mesh, p) => { if (p.tilt.q) mesh.quaternion.set(...p.tilt.q); else mesh.rotation[p.tilt.ax] = (p.tilt.deg * Math.PI) / 180; };
  const addBox = (p, [x, y, z, w, h, d], mat, edges = true) => {
    const box = new THREE.BoxGeometry(w * S, h * S, d * S);
    // реалистично: кромка скруглена на 1 мм (у тонких деталей меньше) — ловит свет, как настоящая
    const rr = Math.min(p.mat === 'top' ? 3 : 1, Math.min(w, h, d) / 3); // столешница — кромка мягче
    const geo = real && rr > 0.2 ? new RoundedBoxGeometry(w * S, h * S, d * S, 2, rr * S) : box;
    // текстура в настоящем масштабе: волокна вдоль длинной стороны детали; фасады — общий рисунок
    // на всё изделие (соседние фасады продолжают друг друга), остальные — свой кусок листа
    if (mat.map && mat.userData.tk) {
      const ts = texSet(mat.userData.tk), dims = [w, h, d], thin = dims.indexOf(Math.min(...dims));
      const gx = [0, 1, 2].filter((k) => k !== thin).sort((a, b) => dims[b] - dims[a] || (a === 1 ? -1 : 1)), grain = typeof p.grain === 'number' ? p.grain : gx[p.grain === 'w' ? 1 : 0];
      const front = p.mat === 'front' || p.mat === 'top';
      boxUV(geo, { size: dims, org: front ? [x, y, z] : [0, 0, 0], grain, tile: ts.tile, shift: front ? [0, 0] : hashShift(p.id || p.key, ts.tile), S });
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set((x + w / 2 - curM.W / 2) * S, (y + h / 2) * S, (z + d / 2 - curM.D / 2) * S);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.part = p;
    if (edges) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(box), edgeMat));
    target.add(mesh);
    meshes.push(mesh);
    return mesh;
  };
  // плоская деталь с формой и обработкой: контур, вырезы, отверстия, пазы (facegeo.js)
  const addFace = (p, [x, y, z, w, h, d], mat) => {
    const { ax } = p.face, size = [w, h, d], { geo, lines } = faceGeometry(p.face, size, S);
    if (mat.map && mat.userData.tk) {
      const ts = texSet(mat.userData.tk), thin = ax;
      const gx = [0, 1, 2].filter((k) => k !== thin).sort((a, b) => size[b] - size[a] || (a === 1 ? -1 : 1)), grain = typeof p.grain === 'number' ? p.grain : gx[p.grain === 'w' ? 1 : 0];
      const front = p.mat === 'front' || p.mat === 'top';
      boxUV(geo, { size, org: front ? [x, y, z] : [0, 0, 0], grain, tile: ts.tile, shift: front ? [0, 0] : hashShift(p.id || p.key, ts.tile), S });
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set((x + w / 2 - curM.W / 2) * S, (y + h / 2) * S, (z + d / 2 - curM.D / 2) * S);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.part = p;
    mesh.add(new THREE.LineSegments(lines, edgeMat));
    target.add(mesh);
    meshes.push(mesh);
    return mesh;
  };
  // фигурная деталь: контур в плане (x, z), вытянутый вверх (см. shape.js). Развёртка текстуры в мм:
  // сверху/снизу — по плану, по бокам — вдоль контура и по высоте.
  const addPrism = (p, pr, mat) => {
    const sh = new THREE.Shape(pr.pts.map(([x, z]) => new THREE.Vector2(x * S, z * S)));
    for (const hpts of pr.holes || []) sh.holes.push(new THREE.Path(hpts.map(([x, z]) => new THREE.Vector2(x * S, z * S))));
    const bv = real && pr.bevel ? Math.min(pr.bevel, pr.h / 3) : 0;
    const geo = new THREE.ExtrudeGeometry(sh, { depth: (pr.h - 2 * bv) * S, steps: 1, curveSegments: 1, bevelEnabled: bv > 0, bevelThickness: bv * S, bevelSize: bv * S, bevelSegments: 2 });
    // контур лежит в плоскости XY, вытягивается по Z: поворачиваем так, чтобы Y контура стал Z мира, а вытяжка — вверх
    geo.rotateX(Math.PI / 2);
    geo.translate(-curM.W / 2 * S, (pr.y0 + pr.h - bv) * S, -curM.D / 2 * S);
    geo.computeVertexNormals();
    if (mat.map && mat.userData.tk) {
      const ts = texSet(mat.userData.tk), pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
      const k = 1 / S, tw = ts.tile[0], th = ts.tile[1];
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i) * k + curM.W / 2, y = pos.getY(i) * k, z = pos.getZ(i) * k + curM.D / 2, ny = Math.abs(nor.getY(i));
        if (ny > 0.7) uv.setXY(i, x / tw, z / th);
        else uv.setXY(i, (x * Math.abs(nor.getZ(i)) + z * Math.abs(nor.getX(i))) / tw, y / th);
      }
      uv.needsUpdate = true;
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.part = p;
    // линии рёбер — только у гладких деталей (у рифлёных их сотни)
    if (pr.pts.length < 80) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 40), edgeMat));
    target.add(mesh);
    meshes.push(mesh);
    return mesh;
  };
  // Стороны плиты разного цвета: треугольники, лежащие точно в плоскости лица или изнанки, уходят в свою сетку
  function splitSides(p, list) {
    const ax = p.tilt && p.mat === 'front' ? 2 : thickAx(p), size = p.box.slice(3), gx = [0, 1, 2].filter((k) => k !== ax).sort((a, b) => size[b] - size[a] || (a === 1 ? -1 : 1)), grain = typeof p.grain === 'number' ? p.grain : gx[p.grain === 'w' ? 1 : 0], other = gx.find((k) => k !== grain);
    const org = [curM.W / 2, 0, curM.D / 2], front = p.mat === 'front';
    for (const mesh of list) {
      const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone(), pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv, off = mesh.position, tris = { 0: [], '+': [], '-': [] };
      const at = (i, a) => (pos.getComponent(i, a) + off.getComponent(a)) / S + org[a];
      for (let i = 0; i < pos.count; i += 3) {
        const on = (k) => { const c = p.box[ax] + (k === '+' ? size[ax] : 0); return [0, 1, 2].every((j) => Math.abs(at(i + j, ax) - c) < 0.3); };
        tris[p.sides['+'] && on('+') ? '+' : p.sides['-'] && on('-') ? '-' : 0].push(i);
      }
      const pick = (L, k) => {
        const g = new THREE.BufferGeometry(), A = new Float32Array(L.length * 9), N = new Float32Array(L.length * 9), U = new Float32Array(L.length * 6), ts = k && p.sides[k].texture ? texSet(p.sides[k].texture) : k && real ? texSet('board') : null, sh = ts && !front ? hashShift(p.key + k, ts.tile) : [0, 0];
        L.forEach((i, n) => { for (let j = 0; j < 3; j++) { for (let a = 0; a < 3; a++) { A[n * 9 + j * 3 + a] = pos.getComponent(i + j, a); N[n * 9 + j * 3 + a] = nor.getComponent(i + j, a); }
          if (ts) { U[n * 6 + j * 2] = (at(i + j, other) + sh[0]) / ts.tile[0]; U[n * 6 + j * 2 + 1] = (at(i + j, grain) + sh[1]) / ts.tile[1]; } else if (uv) { U[n * 6 + j * 2] = uv.getX(i + j); U[n * 6 + j * 2 + 1] = uv.getY(i + j); } } });
        g.setAttribute('position', new THREE.BufferAttribute(A, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); return g;
      };
      for (const k of ['+', '-']) if (tris[k].length) {
        const d = p.sides[k], q = new THREE.Mesh(pick(tris[k], k), matFor({ ...p, color: d.color, texture: d.texture || null, decor: d.key }));
        q.castShadow = q.receiveShadow = true; q.userData.part = mesh.userData.part; q.userData.side = k; q.position.copy(mesh.position); q.quaternion.copy(mesh.quaternion); mesh.parent.add(q); meshes.push(q);
      }
      if (tris['+'].length || tris['-'].length) { mesh.geometry.dispose(); mesh.geometry = pick(tris[0], 0); }
      geo.dispose();
    }
  }
  function drawModel(m, built) {
    curM = m; built0 = built;
    const style = m.style?.front || 'flat';
    const byKey = new Map();
    for (const p of built.parts) {
      if (p.mat === 'front' && fronts === 'hidden') continue;
      target = unitFor(p, m).inner;
      byKey.set(p.key, target);
      const pp = pre ? { ...p, id: pre + p.key, item: curItem } : p;
      const isFrontPanel = p.name === 'Дверь' || p.name === 'Фасад ящика';
      let mesh = null; const n0 = meshes.length;
      // фасад под углом (угловой модуль): держатель повёрнут вокруг середины двери, внутри — как прямая дверь с ручкой
      if (isFrontPanel && p.tilt?.ax === 'y') {
        const c = P(p.box[0] + p.box[3] / 2, 0, p.box[2] + p.box[5] / 2), a = new THREE.Group(), b = new THREE.Group();
        a.position.copy(c); a.rotation.y = (p.tilt.deg * Math.PI) / 180; b.position.copy(c).negate(); a.add(b); target.add(a); target = b;
      }
      if (p.prism) addPrism(pp, p.prism, matFor(p));
      // рельефный фасад с одними сверлениями остаётся рельефным; вырезы и форма — плоская деталь с контуром
      else if (p.face && !(isFrontPanel && style !== 'flat' && !p.outline)) mesh = addFace(pp, p.box, matFor(p));
      else if (!isFrontPanel || style === 'flat') mesh = addBox(pp, p.box, matFor(p));
      else frontStyled(pp, style, addBox);
      if (p.sides) splitSides(p, meshes.slice(n0).filter((q) => q.userData.part === pp && !/glass/i.test(q.material.type)));
      // наклонная деталь («С нуля»): поворот вокруг своего центра
      if (mesh && p.tilt && !(isFrontPanel && p.tilt.ax === 'y')) { turnMesh(mesh, p); for (const q of meshes.slice(n0)) if (q.userData.side) turnMesh(q, p); }
      // отверстия в торцах: тёмный кружок на торце
      if (p.edgeHoles && mesh) for (const h of p.edgeHoles) {
        const c = new THREE.Mesh(new THREE.CylinderGeometry((h.d / 2) * S, (h.d / 2) * S, 0.8 * S, 20), HWM.dark), n = new THREE.Vector3(); n.setComponent(h.f % 3, h.f < 3 ? -1 : 1);
        c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
        c.position.copy(P(...h.at)).sub(P(p.box[0] + p.box[3] / 2, p.box[1] + p.box[4] / 2, p.box[2] + p.box[5] / 2)); mesh.add(c);
      }
      if (p.mirror) addBox(pp, [p.box[0] + 40, p.box[1] + 60, p.box[2] + p.box[5], p.box[3] - 80, p.box[4] - 120, 2], mirrorMat, false);
      if (isFrontPanel && fronts !== 'hidden') addHandle(m, p, target);
    }
    target = root;
    for (const e of built.extras) addExtra(m, e);
    drawHardware(m, built, byKey);
  }
  // Фурнитура в 3D: петли, направляющие, конфирматы, эксцентрики, шканты, полкодержатели.
  // Петля и внутренняя шина направляющей лежат в держателе своей двери/ящика — открываются вместе с ними.
  // Каждая штука — отдельная «деталь» для щелчка (userData.part.hw), в выделении показывается справка.
  const HWM = {
    steel: new THREE.MeshStandardMaterial({ color: '#b9bec6', metalness: 0.35, roughness: 0.35 }),
    zinc: new THREE.MeshStandardMaterial({ color: '#d4c47a', metalness: 0.3, roughness: 0.4 }),
    wood: new THREE.MeshStandardMaterial({ color: '#d9b27c', roughness: 0.8 }),
    plastic: new THREE.MeshStandardMaterial({ color: '#f1f1ee', roughness: 0.6 }),
    dark: new THREE.MeshStandardMaterial({ color: '#3a3d42', metalness: 0.5, roughness: 0.45 }),
    nickel: new THREE.MeshStandardMaterial({ color: '#d5d8dd', metalness: 0.85, roughness: 0.22 }),
    cap: new THREE.MeshStandardMaterial({ color: '#8f949b', metalness: 0.1, roughness: 0.5 }),
    screw: new THREE.MeshStandardMaterial({ color: '#7d828a', metalness: 0.75, roughness: 0.35 }),
    black: new THREE.MeshStandardMaterial({ color: '#2a2b2e', metalness: 0.6, roughness: 0.4 }),
    brass: new THREE.MeshStandardMaterial({ color: '#c39a4e', metalness: 0.85, roughness: 0.28 }),
    white: new THREE.MeshStandardMaterial({ color: '#f4f3ef', roughness: 0.45 }),
    glow: new THREE.MeshStandardMaterial({ color: '#fff3d6', emissive: '#ffd79a', emissiveIntensity: 1.6 }),
  };
  for (const mt of Object.values(HWM)) mt.userData.keep = true;
  let hwItems = [];
  function drawHardware(m, built, byKey) {
    // в помещении крепёж не рисуем, только фурнитуру, поставленную вручную (она часть вида)
    const list = roomMode ? fitPlace(m, built) : hardwarePlace(m, built);
    if (!roomMode) hwItems = list;
    list.forEach((h, i) => {
      const g = new THREE.Group(), part = { id: `hw:${i}`, key: `hw:${i}`, name: h.name, hw: h, mat: 'hw', group: 'Фурнитура' };
      g.userData.hwGroup = true;
      for (const pr of h.prims) {
        let mesh;
        const mt = HWM[pr.m || h.mat] || HWM.steel;
        if (pr.t === 'cyl') {
          const a = P(...pr.a), b = P(...pr.b), len = Math.max(a.distanceTo(b), 1e-4);
          mesh = new THREE.Mesh(new THREE.CylinderGeometry(pr.r * S, (pr.r2 ?? pr.r) * S, len, 24), mt);
          mesh.position.copy(a).add(b).multiplyScalar(0.5);
          mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
        } else {
          const [x, y, z, w, hh, d] = pr.box;
          const sw = Math.max(w, 0.1), sh = Math.max(hh, 0.1), sd = Math.max(d, 0.1);
          const rr = pr.t === 'rbox' ? Math.min(pr.r || 1, sw / 2 - 0.01, sh / 2 - 0.01, sd / 2 - 0.01) : 0;
          mesh = new THREE.Mesh(rr > 0.05 ? new RoundedBoxGeometry(sw * S, sh * S, sd * S, 2, rr * S) : new THREE.BoxGeometry(sw * S, sh * S, sd * S), mt);
          mesh.position.copy(P(x + w / 2, y + hh / 2, z + d / 2));
        }
        mesh.castShadow = true;
        mesh.userData.part = part; mesh.userData.hw = true;
        // фурнитура, поставленная вручную: примитивы в местных координатах, место и направления — в frame
        if (h.frame) {
          const f = h.frame, off = P(0, 0, 0), M = new THREE.Matrix4().makeBasis(new THREE.Vector3(...f.A), new THREE.Vector3(...f.B), new THREE.Vector3(...f.N)).setPosition(P(...f.o));
          mesh.position.sub(off); mesh.updateMatrix(); mesh.applyMatrix4(M);
        }
        g.add(mesh); meshes.push(mesh);
      }
      (h.key && byKey.get(h.key) || root).add(g);
      g.userData.hw = h;
      if (!h.fit) hwGroups.push(g);
    });
  }
  let hwGroups = [];
  function settle() {
    if (selected) select(selected);
    if (holo.on) holoApply(true);
    // что за какой дверью: внутренние ящики и выдвижные аксессуары открываются вместе со своей дверью
    for (const u of units) if (u.inside) u.doors = doorsAt(u.inside.sec, u.inside.y, u.inside.x, u.pre);
    for (const u of units) u.t = tNow.get(u.tkey) ?? targetOf(u);
    applyMotion(true);
    applyLook();
  }
  let lastDraw = null;
  function update(m, built) {
    lastDraw = () => update(m, built);
    group.clear();
    meshes = []; units = []; root = group; pre = ''; curItem = null; roomMode = false; target = group; hwGroups = [];
    shellOn(false); gizmoOn(null);
    drawModel(m, built);
    Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 }); sun.shadow.camera.updateProjectionMatrix();
    applyLight();
    buildDims(m, built); lastBuilt = [m, built]; applyMarks();
    // камеру заново ставим только при заметном изменении габаритов: правка одной детали не должна сбивать вид
    const size = [m.W, m.H, m.D], k = m.type === 'free' ? 1.6 : 1.02;
    if (!framed || size.some((v, i) => Math.max(v, 1) / Math.max(+lastSize[i] || 1, 1) > k || Math.max(+lastSize[i] || 1, 1) / Math.max(v, 1) > k)) { frame(m); framed = true; lastSize = size; }
    settle();
  }

  // Наполнение: штанга, опоры и аксессуары дизайнера.
  const rubberMat = new THREE.MeshStandardMaterial({ color: '#2c2d30', roughness: 0.75 });
  const metal = new THREE.MeshStandardMaterial({ color: '#b8bcc2', metalness: 0.8, roughness: 0.3 });
  const mirrorMat = new THREE.MeshStandardMaterial({ color: '#c9d6de', metalness: 0.35, roughness: 0.08, emissive: '#3a4a55', emissiveIntensity: 0.25 });
  const rod = (a, b, r = 4) => {
    const len = a.distanceTo(b);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r * S, r * S, len, 8), metal);
    c.position.copy(a).add(b).multiplyScalar(0.5);
    c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    c.castShadow = true;
    return c;
  };
  const hobMat = new THREE.MeshPhysicalMaterial({ color: '#0d0e10', roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05 });
  const hobLine = new THREE.MeshBasicMaterial({ color: '#4a4d52' });
  const stoolFrame = new THREE.MeshStandardMaterial({ color: '#1d1e21', metalness: 0.6, roughness: 0.4 });
  const stoolFabric = new THREE.MeshStandardMaterial({ color: '#e9e3d9', roughness: 0.95 });
  // барный стул (для вида, эксперимент): чёрная рама, мягкое сиденье и полукруглая спинка, спинкой от острова
  function barStool(e) {
    const g = new THREE.Group(), h = e.h, a = 190;
    const rodM = (p1, p2, r0) => { const c = rod(p1, p2, r0); c.material = stoolFrame; return c; };
    const at = (dx, y, dz) => P(e.x + dx, y, e.z + dz);
    for (const [dx, dz] of [[-a, -a], [a, -a], [a, a], [-a, a]]) g.add(rodM(at(dx * 1.08, 0, dz * 1.08), at(dx * 0.9, h - 40, dz * 0.9), 9));
    for (const yy of [280, h - 40]) for (const [p1, p2] of [[[-a, -a], [a, -a]], [[a, -a], [a, a]], [[a, a], [-a, a]], [[-a, a], [-a, -a]]]) { const k = yy === 280 ? 1.04 : 0.9; g.add(rodM(at(p1[0] * k, yy, p1[1] * k), at(p2[0] * k, yy, p2[1] * k), 7)); }
    // сиденье: мягкая «подушка» (тело вращения)
    const prof = [[0, 0], [215, 0], [232, 18], [236, 45], [228, 72], [205, 85], [0, 88]].map(([r0, y0]) => new THREE.Vector2(r0 * S, y0 * S));
    const seat = new THREE.Mesh(new THREE.LatheGeometry(prof, 48), stoolFabric);
    seat.position.copy(at(0, h - 40, 0)); seat.castShadow = true; g.add(seat);
    // спинка: дуга-«подкова» со стороны сидящего
    const back = new THREE.Mesh(new THREE.TorusGeometry(205 * S, 45 * S, 16, 40, Math.PI * 1.15), stoolFabric);
    back.rotation.x = -Math.PI / 2; back.rotation.z = Math.PI / 2 - (Math.PI * 1.15) / 2; // дуга спинки — со стороны сидящего (от острова)
    back.scale.set(1, 1, 1.9);
    back.position.copy(at(0, h + 105, 0)); back.castShadow = true; g.add(back);
    for (const dx of [-a * 0.75, a * 0.75]) g.add(rodM(at(dx, h - 40, -a * 0.6), at(dx, h + 60, -a * 0.75), 7));
    return g;
  }
  function addExtra(m, e) {
    const g = new THREE.Group();
    const u = { p: { key: `extra-${units.length}` }, outer: new THREE.Group(), mover: new THREE.Group(), inner: g, kind: e.slide ? 'drawer' : 'fixed', slide: (e.slide || 0) * S, inner2: true, inside: { sec: e.sec, y: e.box ? e.box[1] + e.box[4] / 2 : e.y, x: e.box ? e.box[0] + e.box[3] / 2 : (e.x0 + e.x1) / 2 } };
    u.outer.add(u.mover); u.mover.add(g); root.add(u.outer);
    u.pre = pre; u.tkey = u.p.key;
    if (e.type === 'rail') {
      g.add(rod(P(e.x0, e.y, e.z), P(e.x1, e.y, e.z), 12.5));
    }
    // матрас, основание с ламелями, лежанка; металлическое подстолье; крючок
    if (e.type === 'slab') {
      const [x, y, z, w, h, d] = e.box, r = Math.min(e.soft || 2, h / 2.1);
      const b = new THREE.Mesh(new RoundedBoxGeometry(w * S, h * S, d * S, e.soft ? 5 : 1, r * S), new THREE.MeshStandardMaterial({ color: e.color, roughness: 0.95 }));
      b.position.set((x + w / 2 - m.W / 2) * S, (y + h / 2) * S, (z + d / 2 - m.D / 2) * S); b.castShadow = b.receiveShadow = true; g.add(b);
    }
    if (e.type === 'pole') {
      const cyl = (r, h, y) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r * S, r * S, h * S, 40), metal); c.position.set((e.x - m.W / 2) * S, (y + h / 2) * S, (e.z - m.D / 2) * S); c.castShadow = true; g.add(c); };
      cyl(38, e.h - 12, 12); cyl(e.base, 12, 0); cyl(Math.min(150, e.base), 8, e.h - 8);
    }
    if (e.type === 'hook') {
      const at = (x, y, z) => new THREE.Vector3((x - m.W / 2) * S, y * S, (z - m.D / 2) * S), y = e.y;
      const pl = new THREE.Mesh(new THREE.BoxGeometry(18 * S, 64 * S, 5 * S), metal); pl.position.copy(at(e.x, y - 8, e.z + 2.5)); g.add(pl, rod(at(e.x, y - 30, e.z + 4), at(e.x, y - 34, e.z + 34), 4), rod(at(e.x, y - 34, e.z + 34), at(e.x, y - 8, e.z + 42), 4), rod(at(e.x, y + 12, e.z + 4), at(e.x, y + 22, e.z + 50), 4));
    }
    if (e.type === 'leg') {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry((e.r || 20) * S, (e.r || 24) * S, e.h * S, 24), metal);
      leg.position.set((e.x - m.W / 2) * S, (e.h / 2) * S, (e.z - m.D / 2) * S);
      leg.castShadow = true;
      g.add(leg);
    }
    if (e.type === 'wheel') {
      // мебельное колесо: площадка, вилка и само колесо
      const r = e.h * 0.375, P0 = [(e.x - m.W / 2) * S, (e.z - m.D / 2) * S];
      const w = new THREE.Mesh(new THREE.CylinderGeometry(r * S, r * S, 22 * S, 28), rubberMat); w.rotation.z = Math.PI / 2; w.position.set(P0[0], r * S, P0[1]);
      const pl = new THREE.Mesh(new THREE.BoxGeometry(42 * S, 3 * S, 42 * S), metal); pl.position.set(P0[0], (e.h - 1.5) * S, P0[1]);
      g.add(w, pl);
      for (const sx of [-14, 14]) { const f = new THREE.Mesh(new THREE.BoxGeometry(2.5 * S, (e.h - r) * S, 18 * S), metal); f.position.set(P0[0] + sx * S, (r + (e.h - r) / 2) * S, P0[1]); g.add(f); }
    }
    if (e.type === 'hob') {
      // варочная панель: чёрное стекло
      const [x, y, z, w, h, d] = e.box;
      const hob = new THREE.Mesh(new THREE.BoxGeometry(w * S, h * S, d * S), hobMat);
      hob.position.copy(P(x + w / 2, y + h / 2, z + d / 2)); hob.receiveShadow = true;
      g.add(hob);
      for (const [cx, cz, r0] of [[0.3, 0.32, 95], [0.7, 0.32, 80], [0.3, 0.72, 80], [0.7, 0.72, 95]]) {
        const ring = new THREE.Mesh(new THREE.RingGeometry((r0 - 3) * S, r0 * S, 48), hobLine);
        ring.rotation.x = -Math.PI / 2; ring.position.copy(P(x + w * cx, y + h + 0.3, z + d * cz)); g.add(ring);
      }
    }
    if (e.type === 'sink') {
      // мойка: бортик по вырезу и чаша под столешницей
      const [x, y, z, w, h, d] = e.box, T = m.rules.topT || 38, dp = (e.deep || 180) + T, bx = (a, b, c, l, k, q) => { const o = new THREE.Mesh(new THREE.BoxGeometry(l * S, k * S, q * S), metal); o.position.copy(P(a + l / 2, b + k / 2, c + q / 2)); o.castShadow = o.receiveShadow = true; g.add(o); };
      const i = 24; bx(x, y, z, w, h, i); bx(x, y, z + d - i, w, h, i); bx(x, y, z + i, i, h, d - 2 * i); bx(x + w - i, y, z + i, i, h, d - 2 * i);
      const [a, c, l, q] = [x + i, z + i, w - 2 * i, d - 2 * i]; bx(a, y - dp, c, l, 2, q); bx(a - 2, y - dp, c, 2, dp, q); bx(a + l, y - dp, c, 2, dp, q); bx(a - 2, y - dp, c - 2, l + 4, dp, 2); bx(a - 2, y - dp, c + q, l + 4, dp, 2);
    }
    if (e.type === 'stool') g.add(barStool(e));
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
    if (e.type === 'dryer') {
      // два яруса решёток: снизу — для чашек, сверху — для тарелок (поперечные прутья)
      const [x, y, z, w, h, d] = e.box;
      for (const yy of [y, y + h * 0.62]) {
        const c = [[x, z], [x + w, z], [x + w, z + d], [x, z + d]];
        for (let i = 0; i < 4; i++) { const [ax, az] = c[i], [bx, bz] = c[(i + 1) % 4]; g.add(rod(P(ax, yy, az), P(bx, yy, bz), 3)); }
        const n = Math.max(6, Math.round(w / 40));
        for (let k = 1; k < n; k++) g.add(rod(P(x + (w * k) / n, yy, z), P(x + (w * k) / n, yy + (yy === y ? 0 : 60), z + d), 2));
      }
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
  const doorsAt = (sec, y, x, pf = '') => units.filter((d) => d.kind === 'door' && d.pre === pf && (d.rot === 'slide'
    ? x >= d.p.box[0] && x <= d.p.box[0] + d.p.box[3]
    : (d.p.secs || [d.p.sec]).includes(sec) && y >= d.p.box[1] - 1 && y <= d.p.box[1] + d.p.box[4] + 1)).map((d) => d.okey);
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
      tNow.set(u.tkey, u.t);
      const k = ease(u.t);
      if (u.rot === 'y') { u.mover.rotation.y = u.amt * k; if (u.joint) u.joint.rotation.y = -2 * u.amt * k; }
      else if (u.rot === 'x') u.mover.rotation.x = u.amt * k;
      else if (u.rot === 'slide') u.mover.position.x = u.amt * k;
      else u.mover.position.z = u.slide * (u.inner2 ? ease(Math.max(0, u.t * 1.6 - 0.6)) : k);
    }
    if (cutter.on()) cutter.tick();
  }
  const anyOpen = () => [...openState.values()].some((v) => v);
  function setOpenAll(v) {
    // у купе открываются передние двери (уезжают на задние), иначе всё разъедется
    for (const u of units) if (u.okey) openState.set(u.okey, v && !(u.rot === 'slide' && u.track === 0) ? 1 : 0);
    openState.set('free', v ? 1 : 0);
    onOpenChange(anyOpen()); if (level?.cover) setLevel(level);
  }
  function toggle(keys) {
    if (!keys.length) return;
    const v = keys.some((k) => openState.get(k)) ? 0 : 1;
    for (const k of keys) openState.set(k, v);
    onOpenChange(anyOpen()); if (level?.cover) setLevel(level);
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
  const bgDay = new THREE.Color('#ECE6DD'), bgHolo = new THREE.Color('#07131d');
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
    if (on) setLevel(null);
    if (holo.on === on) return;
    holo.on = on;
    holoApply(on);
    hint.hidden = !on;
    gizmoHelper.visible = !on && !!gz;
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

  // Фасады с рельефом (m.style.front, FRONT_STYLES): рамка — плоская фигура с вырезом, вытянутая на толщину с фаской;
  // филёнка утоплена; рифлёный — профиль с рейками, вытянутый по высоте; пазы — настоящие канавки; стекло в рамке.
  const glassMat = new THREE.MeshPhysicalMaterial({ color: '#e4f0ec', roughness: 0.04, metalness: 0, transmission: 0.95, thickness: 4 * S, ior: 1.5, specularIntensity: 1 });
  const tintGlassMat = new THREE.MeshPhysicalMaterial({ color: '#4a4f55', roughness: 0.06, metalness: 0, transmission: 0.55, thickness: 4 * S, ior: 1.5 });
  // рифлёное стекло: вертикальные полоски в карте нормалей (шаг REED мм)
  const REED = 12;
  const reedNormal = (() => {
    const c = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (!c) return null;
    c.width = 64; c.height = 4;
    const g = c.getContext('2d'), img = g.createImageData(64, 4);
    for (let x = 0; x < 64; x++) {
      const nx = Math.sin(((x + 0.5) / 64) * Math.PI * 2) * 0.8, v = [Math.round((nx * 0.5 + 0.5) * 255), 128, Math.round(Math.sqrt(1 - nx * nx * 0.64) * 255)];
      for (let y = 0; y < 4; y++) img.data.set([...v, 255], (y * 64 + x) * 4);
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  })();
  const reedMats = new Map(); // ширина стекла (мм, округлённо) → материал со своим числом полосок
  const reedMat = (w) => {
    const k = Math.max(1, Math.round(w / REED));
    if (!reedMats.has(k)) {
      const n = reedNormal?.clone();
      if (n) { n.repeat.set(k, 1); n.needsUpdate = true; }
      reedMats.set(k, new THREE.MeshPhysicalMaterial({ color: '#eef3ef', roughness: 0.12, transmission: 0.9, thickness: 4 * S, ior: 1.5, normalMap: n, normalScale: new THREE.Vector2(1.6, 1.6) }));
    }
    return reedMats.get(k);
  };
  // плоская фигура [x, y, w, h] (с вырезом hole или без) толщиной dep от z0 к лицу, фаска bev по краям лица
  function relief(p, [x, y, w, h], hole, z0, dep, bev, mat) {
    const rect = (X, Y, W, H) => [[X, Y], [X + W, Y], [X + W, Y + H], [X, Y + H]].map(([a, b]) => new THREE.Vector2((a - x - w / 2) * S, (b - y - h / 2) * S));
    const sh = new THREE.Shape(rect(x, y, w, h));
    if (hole) sh.holes.push(new THREE.Path(rect(...hole).reverse()));
    const bv = Math.max(0, Math.min(bev, dep / 2 - 0.5, w / 6, h / 6));
    const geo = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.5, dep - 2 * bv) * S, steps: 1, curveSegments: 1, bevelEnabled: bv > 0, bevelThickness: bv * S, bevelSize: bv * S, bevelOffset: -bv * S, bevelSegments: 1 });
    // вытяжка от 0 до dep − 2bv, фаска добавляет bv спереди и сзади: сдвигаем, чтобы деталь занимала ровно z0 … z0 + dep
    geo.translate(0, 0, (-dep / 2 + bv) * S);
    if (mat.map && mat.userData.tk) { const ts = texSet(mat.userData.tk); boxUV(geo, { size: [w, h, dep], org: [x, y, z0], grain: 1, tile: ts.tile, S }); }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set((x + w / 2 - curM.W / 2) * S, (y + h / 2) * S, (z0 + dep / 2 - curM.D / 2) * S);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.part = p;
    if (!real) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), edgeMat));
    target.add(mesh);
    meshes.push(mesh);
    return mesh;
  }
  function frontStyled(p, style, addBox) {
    const st = FRONT_STYLES[style] || FRONT_STYLES.flat;
    const [x, y, z, w, h, d] = p.box;
    const door = p.name === 'Дверь', mat = st.alu ? profMat : matFor(p);
    if (style === 'fluted') {
      const dep = 4, f = { rib: st.rib || 30, gap: 0, dep };
      addPrism(p, { pts: flatProfile(x, x + w, z + d - dep, d - dep, 1, f), y0: y, h, bevel: 0 }, matFor(p));
      return;
    }
    if (style === 'groove') {
      // рамка, канавка 6 мм глубиной 4 мм и середина на всю толщину
      const k = Math.min(70, w / 5, h / 5), g = 6;
      relief(p, [x, y, w, h], [x + k, y + k, w - 2 * k, h - 2 * k], z, d, 1, mat);
      addBox(p, [x + k, y + k, z, w - 2 * k, h - 2 * k, d - 4], mat);
      relief(p, [x + k + g, y + k + g, w - 2 * k - 2 * g, h - 2 * k - 2 * g], null, z + d - 6, 6, 1, mat);
      return;
    }
    const f = Math.min(st.frame || 60, w / 3, h / 3);
    const inner = [x + f, y + f, w - 2 * f, h - 2 * f];
    const bev = st.alu ? 1 : style === 'frame' ? 5 : style === 'slim' ? 1.5 : 2.5;
    relief(p, [x, y, w, h], inner, z, d, bev, mat);
    const glass = st.glass && door;
    if (glass) {
      const gm = st.alu ? tintGlassMat : st.glass === 'рифлёное' ? reedMat(inner[2]) : glassMat;
      addBox(p, [inner[0] - 1, inner[1] - 1, z + d * 0.45, inner[2] + 2, inner[3] + 2, 4], gm, false);
      return;
    }
    // филёнка: у классики — приподнятая с широкой фаской, у остальных — плоская, утоплена на 5 мм
    const pm = st.alu ? matFor(p) : mat;
    if (st.raised) relief(p, [inner[0] + 2, inner[1] + 2, inner[2] - 4, inner[3] - 4], null, z, d - 3, Math.min(12, inner[2] / 5, inner[3] / 5), pm);
    else addBox(p, [inner[0], inner[1], z, inner[2], inner[3], d - (st.alu ? 2 : 5)], pm);
  }
  const handleMat = new THREE.MeshStandardMaterial({ color: '#2a2b2e', metalness: 0.85, roughness: 0.3, side: THREE.DoubleSide });
  const leatherMat = new THREE.MeshStandardMaterial({ color: '#6b4026', roughness: 0.65 });
  // рифлёный стержень: продольные рёбра по окружности
  const knurlGeo = (r, len) => {
    const g = new THREE.CylinderGeometry(r, r, len, 48, 1);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i), vz = pos.getZ(i), rr = Math.hypot(vx, vz);
      if (rr < 1e-6) continue;
      const a = Math.atan2(vz, vx), k = (Math.round((a / (Math.PI * 2)) * 48) % 2 === 0 ? 1 : 0.86);
      pos.setX(i, (vx / rr) * r * k); pos.setZ(i, (vz / rr) * r * k);
    }
    g.computeVertexNormals();
    return g;
  };
  function addHandle(m, p, target = group) {
    const kind = handleOf(m, p.key);
    if (kind === 'push') return;
    handleMat.color.set(m.style.handleColor || '#2a2b2e');
    const [bx, by, bz, bw, bh, bd] = p.box;
    if (kind === 'edge') { edgeProfile(m, p, target); return; }
    if (kind === 'gola') { if (p.gola) golaProfile(m, p, target); return; }
    // ручка не выбрана: в реалистичном виде рисуем обычную скобу 128 мм, чтобы фасад не выглядел «голым»
    // (только картинка: в спецификации по-прежнему «Ручка»)
    const hp = handlePlace(kind === 'any' && real ? { ...m, style: { ...m.style, handle: 'bar128' } } : m, p);
    if (!hp) return;
    const shape = (HANDLES[hp.kind] || HANDLES.bar128).shape || 'round';
    // система детали → мир: у двери длина вдоль y, у фасада ящика — вдоль x
    let wx = p.name === 'Дверь' ? bx + hp.y : bx + hp.x, wy = p.name === 'Дверь' ? by + hp.x : by + hp.y;
    const wz = bz + bd;
    const at = (xx, yy, zz) => new THREE.Vector3((xx - m.W / 2) * S, yy * S, (zz - m.D / 2) * S);
    const g = new THREE.Group();
    const mesh = (geo, mat = handleMat) => { const o = new THREE.Mesh(geo, mat); g.add(o); return o; };
    // вдоль ручки: по y (вертикально) или по x
    const along = (o) => { if (!hp.vertical) o.rotation.z = Math.PI / 2; return o; };
    const L = hp.len;
    if (shape === 'knob') {
      mesh(new THREE.SphereGeometry(14 * S, 24, 16)).position.copy(at(wx, wy, wz + 24));
      const st = mesh(new THREE.CylinderGeometry(5 * S, 7 * S, 14 * S, 16)); st.rotation.x = Math.PI / 2; st.position.copy(at(wx, wy, wz + 7));
    } else if (shape === 'tab') {
      // накладка на торец: у ящика — по верхнему краю, у двери — по краю против петель
      const door = p.name === 'Дверь', side = p.hinge === 'r' ? bx : bx + bw;
      if (door) { wx = side; }
      else wy = by + bh;
      const lip = mesh(new THREE.BoxGeometry((door ? 2 : L) * S, (door ? L : 2) * S, 26 * S));
      lip.position.copy(at(door ? wx : wx, wy, wz - 11));
      const face = mesh(new THREE.BoxGeometry((door ? 14 : L) * S, (door ? L : 14) * S, 2 * S));
      face.position.copy(door ? at(wx + (p.hinge === 'r' ? 7 : -7), wy, wz + 1) : at(wx, wy - 7, wz + 1));
      const fl = mesh(new THREE.BoxGeometry((door ? 2 : L) * S, (door ? L : 2) * S, 12 * S));
      fl.position.copy(door ? at(wx + (p.hinge === 'r' ? 14 : -14), wy, wz + 6) : at(wx, wy - 14, wz + 6));
    } else if (shape === 'cup') {
      // ракушка: полуцилиндр открытой стороной вниз на пластине
      const plate = mesh(new THREE.BoxGeometry((hp.vertical ? 34 : L) * S, (hp.vertical ? L : 34) * S, 3 * S));
      plate.position.copy(at(wx, wy, wz + 1.5));
      // полуцилиндр выпуклой стороной наружу (+z), ось вдоль ручки, сплющен по глубине
      const cup = mesh(new THREE.CylinderGeometry(16 * S, 16 * S, (L - 16) * S, 24, 1, true, -Math.PI / 2, Math.PI));
      cup.scale.set(1, 1, 0.7);
      if (!hp.vertical) cup.rotation.z = Math.PI / 2;
      cup.position.copy(at(wx, wy, wz + 3));
    } else if (shape === 'leather') {
      // петля торчит наружу: дуга тора в плоскости x–z; у вертикальной — повёрнута вокруг оси z
      const loop = new THREE.Mesh(new THREE.TorusGeometry(22 * S, 3.2 * S, 10, 24, Math.PI), leatherMat);
      loop.rotation.x = Math.PI / 2;
      const lg = new THREE.Group(); lg.add(loop); lg.rotation.z = hp.vertical ? Math.PI / 2 : 0;
      lg.position.copy(at(wx, wy, wz)); g.add(lg);
      for (const sgn of [-1, 1]) { const sc = mesh(new THREE.CylinderGeometry(4 * S, 4 * S, 3 * S, 16)); sc.rotation.x = Math.PI / 2; sc.position.copy(hp.vertical ? at(wx, wy + sgn * 22, wz + 4) : at(wx + sgn * 22, wy, wz + 4)); }
    } else {
      const span = hp.span || (HANDLES[hp.kind]?.holes || [-64, 64]).reduce((a, b) => Math.max(a, Math.abs(b)), 0) || (L - 20) / 2;
      const postAt = (sgn, zz) => (hp.vertical ? at(wx, wy + sgn * span, zz) : at(wx + sgn * span, wy, zz));
      if (shape === 'square') {
        along(mesh(new THREE.BoxGeometry(10 * S, L * S, 14 * S))).position.copy(at(wx, wy, wz + 32));
        for (const sgn of [-1, 1]) mesh(new THREE.BoxGeometry(10 * S, 10 * S, 26 * S)).position.copy(postAt(sgn, wz + 13));
      } else if (shape === 'tbar') {
        along(mesh(new THREE.BoxGeometry(14 * S, L * S, 4 * S))).position.copy(at(wx, wy, wz + 30));
        for (const sgn of [-1, 1]) { const ps = mesh(new THREE.CylinderGeometry(5 * S, 5 * S, 28 * S, 16)); ps.rotation.x = Math.PI / 2; ps.position.copy(postAt(sgn, wz + 14)); }
      } else {
        along(mesh(shape === 'knurl' ? knurlGeo(7 * S, L * S) : new THREE.CylinderGeometry(6 * S, 6 * S, L * S, 20))).position.copy(at(wx, wy, wz + 30));
        for (const sgn of [-1, 1]) { const ps = mesh(new THREE.CylinderGeometry(4.5 * S, 4.5 * S, 30 * S, 14)); ps.rotation.x = Math.PI / 2; ps.position.copy(postAt(sgn, wz + 15)); }
      }
    }
    g.traverse((o) => { o.castShadow = true; });
    if (hp.rot) { // повёрнута: крутим вокруг середины ручки
      const c0 = at(wx, wy, 0); c0.z = 0;
      const h = new THREE.Group(); h.position.copy(c0); h.rotation.z = ((p.name === 'Дверь' ? -1 : 1) * hp.rot * Math.PI) / 180;
      g.position.sub(c0); h.add(g); target.add(h); return;
    }
    target.add(g);
  }
  // Gola: алюминиевый профиль над фасадом (фасад стал ниже на GOLA): задняя стенка канала и нижняя полка
  function golaProfile(m, p, target) {
    const [bx, by, bz, bw, bh] = p.box, y0 = by + bh, gap = m.rules.gap || 2, x0 = bx - gap / 2, w = bw + gap;
    const at = (xx, yy, zz) => new THREE.Vector3((xx - m.W / 2) * S, yy * S, (zz - m.D / 2) * S);
    const add = (b) => { const o = new THREE.Mesh(new THREE.BoxGeometry(b[3] * S, b[4] * S, b[5] * S), profMat); o.position.copy(at(b[0] + b[3] / 2, b[1] + b[4] / 2, b[2] + b[5] / 2)); o.castShadow = o.receiveShadow = true; target.add(o); };
    const back = bz - 26;
    add([x0, y0 + 2, back, w, GOLA - 2, 1.5]); // задняя стенка канала
    add([x0, y0 + 2, back, w, 1.5, 26]); // полка над фасадом
    add([x0, y0 + GOLA - 1.5, back, w, 1.5, 10]); // верхний загиб
    const dark = new THREE.Mesh(new THREE.BoxGeometry(w * S, (GOLA - 4) * S, 24 * S), golaShadow);
    dark.position.copy(at(x0 + w / 2, y0 + 2 + (GOLA - 4) / 2 + 1.5, back + 13));
    target.add(dark);
  }
  const golaShadow = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.35, depthWrite: false });
  // «Профиль по торцу»: алюминиевая планка по верхнему краю ящика / по краю двери против петель
  const profMat = new THREE.MeshStandardMaterial({ color: '#b9bcc0', metalness: 0.9, roughness: 0.28 });
  function edgeProfile(m, p, target) {
    const [bx, by, bz, bw, bh, bd] = p.box, t = 14, out = 16;
    const door = p.name === 'Дверь' && (p.mech || 'hinge') === 'hinge';
    const b = door ? [p.hinge === 'r' ? bx : bx + bw - t, by, bz + bd - 2, t, bh, out] : [bx, by + bh - t, bz + bd - 2, bw, t, out];
    const geo = new THREE.BoxGeometry(b[3] * S, b[4] * S, b[5] * S);
    const mesh = new THREE.Mesh(geo, profMat);
    mesh.position.set((b[0] + b[3] / 2 - m.W / 2) * S, (b[1] + b[4] / 2) * S, (b[2] + b[5] / 2 - m.D / 2) * S);
    mesh.castShadow = true;
    target.add(mesh);
  }

  // ---------- Помещение: стены, пол, проёмы, модули на своих местах, техника ----------
  const shell = new THREE.Group();
  scene.add(shell);
  const wallMat = new THREE.MeshStandardMaterial({ color: '#f3f1ec', roughness: 0.95 });
  const floorMat = new THREE.MeshStandardMaterial({ color: '#e6d3b3', roughness: 0.8 });
  const winMat = new THREE.MeshPhysicalMaterial({ color: '#eef6fa', roughness: 0.03, transmission: 0.97, thickness: 8 * S, ior: 1.5 });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 });
  function shellOn(on) { shell.visible = on; floor.visible = !on || !holo.on; if (shellShown !== on) { shellShown = on; applyQuality(); } }
  // uv: { kind, org [мм], grain } — текстура в настоящем масштабе (пол, стены)
  const box = (w, h, d, mat, uv) => {
    const geo = new THREE.BoxGeometry(w * S, h * S, d * S);
    if (uv) { const ts = texSet(uv.kind); if (ts) boxUV(geo, { size: [w, h, d], org: uv.org || [0, 0, 0], grain: uv.grain, tile: ts.tile, S }); }
    const g = new THREE.Mesh(geo, mat); g.castShadow = false; g.receiveShadow = true; return g;
  };
  // пол — паркетная доска (в ванной — камень), стены — окрашенная штукатурка
  function shellMaps(R, fl) {
    const fk = fl?.tex || (R.roomType === 'bath' ? 'tiles' : 'parquet');
    floorMat.color.set(fl?.color || '#e6d3b3');
    for (const [mt, k] of [[floorMat, fk], [wallMat, 'plaster']]) {
      const ts = texSet(k);
      mt.map = ts.map; mt.normalMap = real ? ts.normalMap : null; mt.normalScale.set(ts.bump, ts.bump);
      mt.roughnessMap = real ? ts.roughnessMap : null; mt.needsUpdate = true;
    }
    return fk;
  }
  let roomDims = null;
  const holders = new Map(); // id элемента → { holder, c: центр в плане, R }
  // стены стоят на WG мм за границей комнаты: иначе грань стены и задняя/боковая стенка шкафа
  // в одной плоскости и мерцают (кажется, что шкаф «влез» в стену)
  const WG = 2;
  // стена из кусков вокруг проёмов — в своей системе: x вдоль стены, z внутрь комнаты (как у модулей)
  let wallGs = []; // { g, w } — стены, за которыми стоит камера, не рисуются
  const T = 80;
  function wallGroup(R, w) { const { W: RW, D: RD } = R.room, g = new THREE.Group(); g.position.set((w.a[0] - RW / 2) * S, 0, (w.a[1] - RD / 2) * S); g.rotation.y = (w.r * Math.PI) / 180; shell.add(g); return g; }
  const plaster = (g, x, y, z, w, h, d) => { const m = box(w, h, d, wallMat, { kind: 'plaster', org: [x, y, 0], grain: 1 }); m.position.set((x + w / 2) * S, (y + h / 2) * S, (z + d / 2) * S); g.add(m); return m; };
  function drawWall(R, id, H) {
    const w = wallOf(R, id), g = wallGroup(R, w), len = w.len, front = w.n[1] < -0.3;
    // куски без проёмов: по высотам каждого столбца (проёмы могут стоять один над другим)
    const O = R.openings.filter((o) => o.wall === id).map((o) => { const y0 = o.kind === 'window' || o.kind === 'niche' ? Math.min(H, o.y || 0) : 0; return { ...o, a: Math.max(0, o.u), b: Math.min(len, o.u + o.w), y0, y1: Math.min(H, y0 + o.h) }; }).filter((o) => o.b > o.a && o.y1 > o.y0);
    const us = [...new Set([0, len, ...O.flatMap((o) => [o.a, o.b])])].sort((a, b) => a - b), top = H - (w.i % 2) * 0.5; // верх соседних стен не в одной плоскости
    for (let i = 0; i < us.length - 1; i++) {
      const [a, b] = [us[i], us[i + 1]]; if (b - a < 0.5) continue;
      let y = 0; for (const o of O.filter((q) => q.a < b - 0.1 && q.b > a + 0.1).sort((p, q) => p.y0 - q.y0)) { if (o.y0 > y + 0.5) plaster(g, a, y, -T - WG, b - a, o.y0 - y, T); y = Math.max(y, o.y1); }
      if (y < top - 0.5) plaster(g, a, y, -T - WG, b - a, top - y, T);
    }
    for (const o of O) {
      const w0 = o.b - o.a, h0 = o.y1 - o.y0, put = (m, x, y, z) => { m.position.set(x * S, y * S, z * S); g.add(m); };
      if (o.kind === 'window') {
        put(box(w0, h0, 8, winMat), o.a + w0 / 2, o.y0 + h0 / 2, -T / 2);
        put(box(w0, 50, T + 40, frameMat), o.a + w0 / 2, o.y0 + 25, -T / 2 - 20); // подоконник
        put(box(40, h0, 60, frameMat), o.a + w0 / 2, o.y0 + h0 / 2, -T / 2);
      }
      if (o.kind === 'niche') { // ниша: задняя стенка, бока, верх и низ
        const d = o.d || 600, e = 30;
        plaster(g, o.a - e, Math.max(0, o.y0 - e), -d - WG - e, w0 + 2 * e, h0 + 2 * e, e); plaster(g, o.a - e, o.y0, -d - WG, e, h0, d - 0.5); plaster(g, o.b, o.y0, -d - WG, e, h0, d - 0.5);
        if (o.y1 < H - 1) plaster(g, o.a - e, o.y1, -d - WG, w0 + 2 * e, e, d - 0.5); if (o.y0 > 1) plaster(g, o.a - e, o.y0 - e, -d - WG, w0 + 2 * e, e, d - 0.5); else put(box(w0, 20, d, floorMat), o.a + w0 / 2, -11, -d / 2 - WG);
      }
    }
    for (const k of (R.marks || []).filter((q) => q.wall === id)) drawMark(g, k);
    // угол в начале стены: клин, чтобы сверху не было щели
    const [pid, , deg] = linkOf(R, id, 0);
    if (deg < 179) { const p = wallOf(R, pid), c = 1 + p.n[0] * w.n[0] + p.n[1] * w.n[1], { W: RW, D: RD } = R.room, o = T + WG, P = [[-p.n[0] * WG, -p.n[1] * WG], [-p.n[0] * o, -p.n[1] * o], [(-(p.n[0] + w.n[0]) * o) / c, (-(p.n[1] + w.n[1]) * o) / c], [-w.n[0] * o, -w.n[1] * o], [-w.n[0] * WG, -w.n[1] * WG]].map(([x, z]) => [x + w.a[0] - RW / 2, z + w.a[1] - RD / 2]);
      const m = slab(P, 0, H, wallMat, 'plaster'); m.castShadow = true; shell.add(m); wallGs.push({ g: m, ws: [w, p], R }); }
    if (front) g.traverse((m) => { m.castShadow = false; }); // передние стены не загораживают свет комнаты
    wallGs.push({ g, ws: [w], R });
  }
  // плита по контуру в плане (мм от середины комнаты): пол, клин в углу, колонна
  function slab(P, y0, h, mat, kind) {
    const geo = new THREE.ExtrudeGeometry(new THREE.Shape(P.map(([x, z]) => new THREE.Vector2(x * S, z * S))), { depth: h * S, bevelEnabled: false });
    geo.rotateX(Math.PI / 2); geo.translate(0, (y0 + h) * S, 0); geo.computeVertexNormals();
    const [tw, th] = TILE[kind] || [600, 600], pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i) / S, y = pos.getY(i) / S, z = pos.getZ(i) / S; if (Math.abs(nor.getY(i)) > 0.7) uv.setXY(i, x / tw, z / th); else uv.setXY(i, (x * Math.abs(nor.getZ(i)) + z * Math.abs(nor.getX(i))) / tw, y / th); }
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; return m;
  }
  // розетки, выводы труб, решётки — на стене, в натуральную величину
  function drawMark(g, k) {
    const K = MARKS[k.kind]; if (!K) return;
    const put = (m, x, y, z) => { m.position.set(x * S, y * S, z * S); m.userData.prop = true; g.add(m); }, plate = (w, h, d, c, x = k.u, y = k.y, z = 0) => put(box(w, h, d, propMat(c, 'ceramic')), x, y, z + d / 2);
    const tube = (r, l, c, x, y) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r * S, r * S, l * S, 24), propMat(c, k.kind === 'cable' ? 'fabric' : 'steel')); m.rotation.x = Math.PI / 2; put(m, x, y, l / 2); };
    if (k.kind === 'socket') { plate(k.w, k.h, 9, '#f4f2ee'); tube(Math.min(k.w, k.h) * 0.27, 10, '#8d8a85', k.u, k.y); }
    else if (k.kind === 'switch') { plate(k.w, k.h, 9, '#f4f2ee'); plate(k.w * 0.7, k.h * 0.7, 4, '#ffffff', k.u, k.y, 9); }
    else if (k.kind === 'vent') { plate(k.w, k.h, 8, '#e9e7e2'); for (let i = 1; i < 7; i++) plate(k.w * 0.84, k.h * 0.045, 3, '#8f8c86', k.u, k.y - k.h / 2 + (k.h * i) / 7, 8); }
    else tube(k.w / 2, k.kind === 'cable' ? 90 : 60, K.c, k.u, k.y);
  }
  // стена между камерой и комнатой прячется: внутрь видно с любой стороны
  function cutWalls() {
    for (const { g, ws, R } of wallGs) g.visible = ws.some((w) => (camera.position.x / S + R.room.W / 2 - w.a[0]) * w.n[0] + (camera.position.z / S + R.room.D / 2 - w.a[1]) * w.n[1] > 0);
  }
  const applMat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, metalness: 0.15 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1b1c1f', roughness: 0.15, metalness: 0.3 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#c3c7cc', roughness: 0.25, metalness: 0.85 });
  // R — помещение, b — результат buildRoom; opt.walls — показывать стены
  let roomGen = 0;
  const libPhMat = new THREE.MeshStandardMaterial({ color: '#9fb4d0', transparent: true, opacity: 0.35, depthWrite: false });
  // ---------- Декор помещения (props.js): не детали — не выбираются, не в спецификации ----------
  const inners = new Map();
  const PROP_MAT = {};
  function propMat(c, m) {
    const k = `${c}|${m}`;
    if (PROP_MAT[k]) return PROP_MAT[k];
    const o = { color: c };
    if (m === 'steel') Object.assign(o, { metalness: 0.9, roughness: 0.25 });
    else if (m === 'ceramic') Object.assign(o, { roughness: 0.25, clearcoat: 0.6 });
    else if (m === 'glass') Object.assign(o, { roughness: 0.05, transmission: 0.9, thickness: 3 * S, ior: 1.5 });
    else if (m === 'leaf') Object.assign(o, { roughness: 0.55, sheen: 0.4, sheenColor: '#a6c98a' });
    else if (m === 'fabric') Object.assign(o, { roughness: 0.95, sheen: 0.6, sheenRoughness: 0.8, sheenColor: '#ffffff' });
    else Object.assign(o, { roughness: m === 'wood' ? 0.6 : 0.8 });
    return (PROP_MAT[k] = new THREE.MeshPhysicalMaterial(o));
  }
  function propMesh(q, W, D) {
    let geo, pos;
    if (q.t === 'box') {
      const r = Math.min(4, Math.min(...q.s) / 4);
      geo = new RoundedBoxGeometry(q.s[0] * S, q.s[1] * S, q.s[2] * S, 2, r * S);
      pos = [q.p[0] + q.s[0] / 2, q.p[1] + q.s[1] / 2, q.p[2] + q.s[2] / 2];
    } else if (q.t === 'cyl') {
      geo = new THREE.CylinderGeometry((q.r2 ?? q.r) * S, q.r * S, q.h * S, 28);
      pos = [q.p[0], q.p[1] + q.h / 2, q.p[2]];
    } else {
      geo = new THREE.IcosahedronGeometry(q.r * S, 2);
      pos = q.p;
    }
    const mesh = new THREE.Mesh(geo, propMat(q.c, q.m));
    mesh.position.set((pos[0] - W / 2) * S, pos[1] * S, (pos[2] - D / 2) * S);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.prop = true;
    return mesh;
  }
  function drawProps(R, b, RW, RD) {
    const pr = roomProps(R, b);
    for (const { id, prims } of pr.items) {
      const h = inners.get(id); if (!h) continue;
      for (const q of prims) h.inner.add(propMesh(q, h.W, h.D));
    }
    for (const q of pr.room) shell.add(propMesh(q, RW, RD));
  }

  // модели догружаются по одной: перерисовываем помещение один раз на пачку
  let redrawT = 0;
  const redrawSoon = () => { clearTimeout(redrawT); redrawT = setTimeout(() => { if (roomMode && lastDraw) lastDraw(); }, 60); };
  function updateRoom(R, b, opt = {}) {
    roomGen++;
    lastDraw = () => updateRoom(R, b, opt);
    group.clear(); shell.clear();
    meshes = []; units = []; root = group; target = group; roomMode = true; curPhoto = R.photo || null; holders.clear(); inners.clear(); hwGroups = [];
    const { W: RW, H: RH, D: RD } = R.room;
    const roomM = { W: RW, H: RH, D: RD };
    shellOn(true);
    // пол и стены
    const fk = shellMaps(R, opt.floor);
    if (isPoly(R)) shell.add(slab(grow(R, 80).map(([x, z]) => [x - RW / 2, z - RD / 2]), -21, 20, floorMat, fk));
    else { const fl = box(RW + 160, 20, RD + 160, floorMat, { kind: fk, grain: 2 }); fl.position.set(0, -11 * S, 0); fl.receiveShadow = true; shell.add(fl); }
    wallGs = [];
    if (opt.walls !== false) for (const w of wallIds(R)) if (isPoly(R) || w !== 'f' || (R.openings || []).some((o) => o.wall === 'f' && o.kind === 'niche') || (R.marks || []).some((k) => k.wall === 'f')) drawWall(R, w, RH);
    for (const c of R.cols || []) {
      const h = c.h || RH - (c.y || 0), y = c.y || 0, x = (c.x - RW / 2) * S, z = (c.z - RD / 2) * S;
      const m = isRound(c) ? new THREE.Mesh(new THREE.CylinderGeometry((c.w / 2) * S, (c.w / 2) * S, h * S, 40), c.kind === 'pipe' ? propMat('#e6e3dd', 'ceramic') : wallMat) : box(c.w, h, c.d, wallMat, { kind: 'plaster', grain: 1 });
      m.position.set(x, (y + h / 2) * S - 0.0003, z); m.rotation.y = ((c.rot || 0) * Math.PI) / 180; m.castShadow = m.receiveShadow = true; shell.add(m);
    }
    cutWalls();
    // тени на всю комнату
    const k = Math.max(RW, RD) * S * 0.75 + 0.5;
    Object.assign(sun.shadow.camera, { left: -k, right: k, top: k, bottom: -k }); sun.shadow.camera.updateProjectionMatrix();
    lastRoom = R; applyLight();
    for (const e of b.items) {
      const it = e.it;
      const holder = new THREE.Group();
      holder.position.set((e.O[0] - RW / 2) * S, e.O[1] * S, (e.O[2] - RD / 2) * S);
      holder.rotation.y = (e.r * Math.PI) / 180;
      group.add(holder);
      holders.set(it.id, { holder, c: [e.box[0] + e.box[3] / 2, e.box[2] + e.box[5] / 2], y0: e.box[1], hh: e.box[4], R });
      const inner = new THREE.Group();
      holder.add(inner);
      inners.set(it.id, { inner, W: e.m ? e.m.W : it.W, D: e.m ? e.m.D : it.D });
      if (e.m) {
        inner.position.set((e.m.W / 2) * S, 0, (e.m.D / 2) * S);
        root = inner; pre = `${it.id}:`; curItem = it.id;
        drawModel(e.m, e.built);
        // мойка, варочная, духовка — поверх модуля
        curM = e.m; target = inner;
        const tag = { id: `${it.id}:appl`, item: it.id, name: 'Техника', mat: 'appl', key: 'appl' };
        const topY = (R.worktop.on && it.underTop ? e.m.H + R.worktop.T : e.m.H);
        const cut = cutOf(it), Dt = e.m.D + (R.worktop.on && it.underTop ? R.worktop.over : 0), cx = e.m.W / 2, cz = Dt / 2;
        if (cut && e.m.type !== 'corner') {
          const w = cut.w, d = cut.h, x0 = cx - w / 2, z0 = cz - d / 2;
          if (it.hob) addBox(tag, [x0 - 10, topY, z0 - 10, w + 20, 6, d + 20], hobMat, false);
          else { // мойка: бортик на столешнице и чаша в вырезе
            const b = 14, h = 180, X = x0 + 30, Z = z0 + 75, W1 = w - 60, D1 = d - 105, y = topY - h;
            addBox(tag, [x0 - b, topY, z0 - b, w + 2 * b, 2, Z - z0 + b], steelMat, false); addBox(tag, [x0 - b, topY, Z + D1, w + 2 * b, 2, z0 + d + b - Z - D1], steelMat, false);
            addBox(tag, [x0 - b, topY, Z, X - x0 + b, 2, D1], steelMat, false); addBox(tag, [X + W1, topY, Z, x0 + w + b - X - W1, 2, D1], steelMat, false);
            addBox(tag, [X, y, Z, W1, 2, D1], steelMat, false);
            addBox(tag, [X - 2, y, Z - 2, 2, h, D1 + 4], steelMat, false); addBox(tag, [X + W1, y, Z - 2, 2, h, D1 + 4], steelMat, false);
            addBox(tag, [X, y, Z - 2, W1, h, 2], steelMat, false); addBox(tag, [X, y, Z + D1, W1, h, 2], steelMat, false);
            addBox(tag, [cx - 12, topY + 2, z0 + 22, 24, 260, 24], steelMat, false); addBox(tag, [cx - 10, topY + 242, z0 + 46, 20, 20, 170], steelMat, false); // смеситель
          }
        }
        if (it.oven) {
          const P0 = e.m.rules.base === 'legs' ? e.m.rules.legH : e.m.rules.base === 'plinth' ? e.m.rules.plinth : 0;
          const c0 = e.m.sections[0]?.comps[0]?.h || 150, y0 = P0 + 2 * e.m.rules.t + c0 + 4;
          // между боковинами (с зазором 1 мм) и на 1 мм впереди их кромок: совпадающие грани мерцали бы
          const t = e.m.rules.t, ow = Math.min(595, e.m.W - 2 * t - 2);
          addBox(tag, [(e.m.W - ow) / 2, y0, e.m.D - 549, ow, Math.min(595, e.m.H - y0 - t - 2), 550], darkMat, false);
        }
        root = group; pre = ''; curItem = null; target = group;
      } else {
        // техника и мебель «для плана» — коробка своего цвета
        curM = { W: it.W, D: it.D, H: it.H };
        inner.position.set((it.W / 2) * S, 0, (it.D / 2) * S);
        target = inner;
        const tag = { id: `${it.id}:appl`, item: it.id, name: it.name, mat: 'appl', key: 'appl' };
        const T3 = isThing(it.thing) ? it.thing : APPL_THING[it.a]; // техника «для плана» рисуется вещью 3D-библиотеки
        const put = (o, k) => { o.traverse((m) => { if (m.isMesh) { m.userData.part = tag; m.userData.asset = k; meshes.push(m); } }); target.add(o); };
        if (T3) { const o = thingObject(T3, it.W, it.H, it.D, it.c, S, true); o.position.set((-it.W / 2) * S, 0, (-it.D / 2) * S); put(o, T3); } // модель — от угла, группа — от середины
        else if (it.asset) {
          // модель из пакета: копия образца, растянутая в габариты элемента; пока грузится — прозрачная коробка
          const t = modelNow(it.asset);
          if (t) {
            const o = placeModel(t, it.W, it.H, it.D, S);
            put(o, it.asset);
          } else {
            addBox(tag, [0, 0, 0, it.W, it.H, it.D], libPhMat, false);
            const gen = roomGen;
            loadModel(it.asset).then((r) => { if (r && gen === roomGen) redrawSoon(); });
          }
        } else if (it.lib) {
          // старая загруженная модель (3D-модели больше не загружаются) — полупрозрачная коробка её размера
          addBox(tag, [0, 0, 0, it.W, it.H, it.D], libPhMat);
        } else addBox(tag, [0, 0, 0, it.W, it.H, it.D], applMat('#dcdfe3')); // посудомойка: спереди — фасад кухни
        target = group;
      }
    }
    if (opt.props !== false) drawProps(R, b, RW, RD);
    // общие детали помещения (столешница, цоколь, фасад посудомойки) — уже в координатах комнаты
    curM = roomM; root = group; target = group;
    for (const p of b.parts) if (!p.item || p.key0 === 'front') {
      const mesh = p.face ? addFace(p, p.box, matFor(p)) : addBox(p, p.box, matFor(p));
      if (mesh && p.tilt) turnMesh(mesh, p);
    }
    if (!framed || lastSize !== `room|${RW}|${RD}|${RH}`) { frameRoom(R); framed = true; lastSize = `room|${RW}|${RD}|${RH}`; }
    gizmoOn(opt.sel);
    settle();
  }
  function frameRoom(R) {
    nav.land(); nav.st.under = false; controls.maxDistance = Infinity; controls.maxPolarAngle = Math.PI;
    if (camera.fov !== 35) { camera.fov = 35; camera.updateProjectionMatrix(); }
    const { W: RW, H: RH, D: RD } = R.room, r = Math.max(RW, RD) * S;
    controls.target.set(0, RH * S * 0.32, -RD * S * 0.12);
    camera.position.set(r * 0.55, RH * S * 1.6, RD * S * 0.5 + r * 1.45);
    controls.update();
    baseDist = camera.position.distanceTo(controls.target);
    onZoom(1);
  }

  // ---------- Вид: разлёт деталей и прозрачность (ползунки) ----------
  // ---------- Разрез, отверстия и кромка на модели (cut3d.js) ----------
  const cutter = createCut3d({ S, scene, renderer });
  function applyCut() {
    const on = !roomMode && !holo.on && !look.explode && lastBuilt ? look.cut : null;
    if (!on && !cutter.on()) return;
    const ids = new Set([].concat(selected ?? [])), hid = edit ? edit.st.hidden : new Set();
    cutter.apply(group, on, { m: curM, parts: lastBuilt[1].parts.filter((p) => fronts !== 'hidden' || p.mat !== 'front'), units, hidden: hid, picked: new Set(lastBuilt[1].parts.filter((p) => ids.has(p.id)).map((p) => p.key)) });
    gtao.enabled = !ortho && !on;
  }
  function applyMarks() {
    const on = !roomMode && !holo.on && lastBuilt && (look.holes || look.bands); if (!on) { cutter.clearMarks(); return; }
    const [m, b] = lastBuilt, by = new Map(units.map((u) => [u.p.key, u]));
    cutter.drawMarks({ m, parts: b.parts.filter((p) => fronts !== 'hidden' || p.mat !== 'front'), holes: look.holes ? drillMap(m, b) : null, bands: !!look.bands, inner: (k) => by.get(k)?.inner || group });
  }
  const look = { explode: 0, ghost: 0, dims: false, hw: true, wire: false, fade: false };
  function applyLook() {
    unfade();
    dimsG.visible = !roomMode && !holo.on && !look.explode;
    const k = look.explode;
    const c = new THREE.Vector3(0, curM ? curM.H * S * 0.5 : 1, 0);
    if (!holo.on) for (const u of units) {
      if (roomMode) { u.outer.position.set(0, 0, 0); continue; }
      if (!k) { u.outer.position.set(0, 0, 0); continue; }
      u.outer.position.copy(u.center.clone().sub(c).multiplyScalar(1.2 * k));
    }
    const hid = edit ? edit.st.hidden : new Set();
    for (const u of units) u.outer.visible = u.p.key ? !hid.has(u.p.key) : !edit?.st.only;
    for (const g of hwGroups) { // при разлёте крепёж висел бы в воздухе; у спрятанных деталей крепёж тоже не виден
      const h = g.userData.hw;
      g.visible = look.hw !== false && !look.explode && (!hid.size || (h?.joint ? h.joint.split('|').every((k) => !hid.has(k)) : !!h?.key));
    }
    edgeMat.opacity = look.wire ? 0.9 : 0.55;
    for (const mesh of meshes) {
      const mt = mesh.userData.base || mesh.material;
      if (!mt || mt === selMat || mt === holoMat) continue;
      mt.visible = !look.wire || !!mesh.userData.hw;
      if (mt.userData.keep) continue; // фурнитура при прозрачности остаётся видна
      if (look.ghost > 0) {
        if (mt.userData.op0 === undefined) mt.userData.op0 = mt.opacity;
        mt.transparent = true; mt.opacity = Math.min(mt.userData.op0, 1 - 0.85 * look.ghost); mt.depthWrite = look.ghost < 0.3;
      } else if (mt.userData.op0 !== undefined) { mt.opacity = mt.userData.op0; mt.transparent = mt.userData.op0 < 1; mt.depthWrite = mt.userData.op0 >= 1; delete mt.userData.op0; }
    }
    refade(); applyCut();
  }

  let baseDist = 1, onZoom = () => {};
  // Параллельная проекция: очень узкий угол с очень далёкой точки — линии остаются параллельными (сходимость < 0,1 %),
  // а управление, стрелки, тени и снимки работают как обычно.
  let ortho = false;
  const F0 = 35, FO = 0.6, FK = Math.tan((F0 * Math.PI) / 360) / Math.tan((FO * Math.PI) / 360);
  function lens() { // угол и пределы видимости под текущий режим
    camera.fov = ortho ? FO : F0;
    const d = camera.position.distanceTo(controls.target);
    camera.near = ortho ? Math.max(0.5, d - 40) : 0.05; camera.far = ortho ? d + 120 : 100;
    camera.updateProjectionMatrix();
    if (scene.fog) { scene.fog.near = 14 + (ortho ? d : 0); scene.fog.far = 38 + (ortho ? d : 0); }
    gtao.enabled = !ortho && !cutter.on();
  }
  function setOrtho(on) {
    if (!!on === ortho) return;
    const off = camera.position.clone().sub(controls.target).multiplyScalar(on ? FK : 1 / FK);
    ortho = !!on; baseDist *= on ? FK : 1 / FK;
    camera.position.copy(controls.target).add(off); lens(); controls.update();
  }
  controls.addEventListener('change', () => { if (ortho) lens(); });
  // приблизить к выбранным деталям (без выбора — всё изделие)
  function zoomTo(keys) {
    const bs = units.filter((u) => keys.includes(u.p.key) && u.p.box).map((u) => u.p.box);
    if (!bs.length || roomMode) return roomMode ? null : frame(curM);
    const b = new THREE.Box3();
    for (const q of bs) { b.expandByPoint(new THREE.Vector3((q[0] - curM.W / 2) * S, q[1] * S, (q[2] - curM.D / 2) * S)); b.expandByPoint(new THREE.Vector3((q[0] + q[3] - curM.W / 2) * S, (q[1] + q[4]) * S, (q[2] + q[5] - curM.D / 2) * S)); }
    const c = b.getCenter(new THREE.Vector3()), r = Math.max(0.12, b.getSize(new THREE.Vector3()).length() / 2);
    const dir = camera.position.clone().sub(controls.target).normalize(), vf = (camera.fov * Math.PI) / 360;
    controls.target.copy(c); camera.position.copy(c).addScaledVector(dir, (r * 1.25) / Math.sin(Math.min(vf, Math.atan(Math.tan(vf) * camera.aspect))));
    controls.update(); onZoom(zoom());
  }
  function frame(m) {
    nav.land(); nav.st.under = false; controls.maxDistance = Infinity; controls.maxPolarAngle = Math.PI;
    camera.fov = F0; camera.near = 0.05; camera.far = 100; camera.updateProjectionMatrix();
    const r = Math.max(m.W, m.H, m.D) * S;
    controls.target.set(0, m.H * S * 0.5, 0);
    camera.position.set(r * 0.9, m.H * S * 0.62, r * 1.9 + m.D * S);
    if (ortho) { camera.position.sub(controls.target).multiplyScalar(FK).add(controls.target); }
    lens();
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
    unfade();
    selected = id;
    const ids = new Set(Array.isArray(id) ? id : [id]);
    for (const mesh of meshes) {
      const on = ids.has(mesh.userData.part.id);
      if (on && !mesh.userData.base) {
        mesh.userData.base = mesh.material;
        // модель из пакета: не заливать красным (теряется вид) — лёгкий красный отсвет поверх её материала
        if (mesh.userData.asset) { const tint = (mt) => { const c = mt.clone(); if (c.emissive) { c.emissive.set('#5c7a67'); c.emissiveIntensity = 0.2; } c.userData = { ...c.userData, selTint: true }; return c; }; mesh.material = Array.isArray(mesh.material) ? mesh.material.map(tint) : tint(mesh.material); }
        else mesh.material = selMat;
      }
      if (!on && mesh.userData.base) { if (mesh.userData.asset) [mesh.material].flat().forEach((mt) => mt.dispose()); mesh.material = mesh.userData.base; mesh.userData.base = null; }
    }
    refade();
    applyCut();
  }

  // ---------- Уровень: рамка вокруг выбранного узла, всё, что вне уровня, приглушено ----------
  let level = null;
  const lvlG = new THREE.Group(), lvlMat = new THREE.LineBasicMaterial({ color: '#5c7a67', depthTest: false, transparent: true }), faded = new WeakMap();
  lvlG.renderOrder = 9; scene.add(lvlG);
  const fadeOf = (mt) => { let f = faded.get(mt); if (!f) { f = mt.clone(); f.transparent = true; f.opacity = Math.min(mt.opacity, 0.13); f.depthWrite = false; f.userData = { ...mt.userData, keep: true }; faded.set(mt, f); } return f; };
  function unfade() { for (const q of meshes) if (q.userData.full) { q.material = q.userData.full; q.userData.full = null; q.castShadow = q.userData.cs; } }
  function refade() {
    const on = level && !roomMode && !holo.on && curM;
    lvlG.visible = !!on;
    if (!on || !(level.keep || level.cover?.size)) return;
    for (const q of meshes) {
      const p = q.userData.part, h = p?.hw;
      if (q.userData.full || q.userData.base || !p) continue;
      if (!level.keep) { const k = h ? h.key : p.key; if (!k || !level.cover.has(k) || openKey(k)) continue; } // только закрытые фасады, за которыми стоит выбранное
      else if (h ? (h.joint ? h.joint.split('|').some((k) => level.keep.has(k)) : h.key && level.keep.has(h.key)) : level.keep.has(p.key) || !p.key || /^extra-/.test(p.key)) continue;
      q.userData.full = q.material; q.userData.cs = q.castShadow; q.castShadow = false;
      q.material = Array.isArray(q.material) ? q.material.map(fadeOf) : fadeOf(q.material);
    }
  }
  // «+» в пустом отсеке: щелчок — что туда поставить
  const plus = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#5c7a67'; g.beginPath(); g.arc(64, 64, 58, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 10; g.lineCap = 'round'; g.beginPath(); g.moveTo(64, 36); g.lineTo(64, 92); g.moveTo(36, 64); g.lineTo(92, 64); g.stroke(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, toneMapped: false }); })();
  function setLevel(o) {
    unfade(); level = o;
    lvlG.children.forEach((c) => { if (!c.isSprite) c.geometry.dispose(); }); lvlG.clear();
    for (const a of (curM && o?.adds) || []) { const q = new THREE.Sprite(plus); q.position.set((a.at[0] - curM.W / 2) * S, a.at[1] * S, (a.at[2] - curM.D / 2) * S); q.scale.setScalar(a.r * S); q.renderOrder = 12; q.userData.add = a.node; lvlG.add(q); }
    if (o?.box && curM) {
      const [x, y, z, w, h, d] = o.box, g = new THREE.BoxGeometry(w * S + 0.004, h * S + 0.004, d * S + 0.004), l = new THREE.LineSegments(new THREE.EdgesGeometry(g), lvlMat); g.dispose();
      l.position.set((x + w / 2 - curM.W / 2) * S, (y + h / 2) * S, (z + d / 2 - curM.D / 2) * S); l.renderOrder = 9; lvlG.add(l);
    }
    refade();
  }
  const openKey = (k) => { const u = units.find((x) => x.p.key === k); return !!(u?.okey && openState.get(u.okey)); };
  // первая деталь под курсором; сквозь приглушённые двери и прозрачные фасады щелчок проходит внутрь
  // то, что отрезано плоскостью, щелчком не выбирается; срез выбирает свою деталь
  const hits = () => { const l = ray.intersectObjects(cutter.on() ? [...shown(), ...cutter.caps().filter((q) => q.visible)] : shown(), false); return cutter.on() ? l.filter((h) => h.object.userData.cap || !cutter.hidesPt(h.point)) : l; };
  const hitTop = () => {
    const hs = hits(), see = !roomMode && fronts === 'ghost';
    const thru = (h) => { const o = h.object.userData, p = o.part || {}; return (o.full && (level?.cover || /^Дверь/.test(p.name || ''))) || (see && (p.mat === 'front' || p.hw?.key && units.some((u) => u.p.key === p.hw.key && u.p.mat === 'front'))); };
    return hs.find((h) => !thru(h)) || (see ? hs[0] : undefined);
  };
  const ptOf = (hit) => (hit && curM && !roomMode ? [hit.point.x / S + curM.W / 2, hit.point.y / S] : null);

  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  let down = null, edit = null, quiet = 0;
  // спрятанные детали щелчком не выбираются
  const shown = () => (edit?.st.hidden.size ? meshes.filter((q) => { const p = q.userData.part, h = p.hw; return h ? q.parent?.visible !== false : !edit.st.hidden.has(p.key); }) : meshes);
  renderer.domElement.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (manyFingers(e)) return;
    if (edit?.clickTool()) { edit.click(e); return; }
    if (edit?.busy()) return;
    const rect = renderer.domElement.getBoundingClientRect();
    ptr.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const add = e.metaKey || e.ctrlKey || longTouch(e);
    if (!roomMode && !holo.on && !add) {
      const q = ray.intersectObjects([...(dimsG.visible && onDim ? dimsG.children : []), ...(lvlG.visible && onAdd ? lvlG.children : [])].filter((c) => c.isSprite && (c.userData.dim || c.userData.add)), false)[0]?.object.userData;
      if (q?.dim) { down = null; quiet = performance.now(); onDim(q.dim, e.clientX, e.clientY); return; }
      if (q?.add) { down = null; quiet = performance.now(); onAdd(q.add, e.clientX, e.clientY); return; }
    }
    const hit = hitTop();
    if ((!roomMode && (!hit || holo.on) && countClick(e.clientX, e.clientY)) || holo.on) return; // пасхалка: 5 щелчков по пустому месту
    const p = hit?.object.userData.part || null;
    onPick(p, { add, pt: ptOf(hit) }); // Cmd (Mac) / Ctrl (Windows) — добавить к выделению
  });

  // Двойной щелчок: открыть/закрыть одну дверь или ящик.
  // По полке, стенке или внутреннему ящику — открывается дверь, за которой это стоит.
  renderer.domElement.addEventListener('dblclick', (e) => {
    if (holo.on || edit?.clickTool() || performance.now() - quiet < 500) return;
    const rect = renderer.domElement.getBoundingClientRect();
    ptr.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hit = hitTop();
    const p = hit?.object.userData.part;
    if (!p) return;
    if (!roomMode && onDbl(p, ptOf(hit))) return;
    if (!roomMode) { select(null); onPick(null); }
    const u = units.find((x) => x.p === p || (p.item && x.pre + x.p.key === p.id));
    if (u?.okey) return toggle([u.okey]);
    if (roomMode) {
      // в помещении: щелчок по корпусу модуля открывает все его двери и ящики
      const pf = p.item ? `${p.item}:` : null;
      if (u?.doors?.length) return toggle(u.doors);
      if (pf) return toggle([...new Set(units.filter((x) => x.pre === pf && x.okey).map((x) => x.okey))]);
      return;
    }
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
    const r = /^((?:s\d.*-)?s(\d+))-(shelf(\d+)|partition)$/.exec(p?.key || '');
    if (r) return r[4] != null ? { kind: 'shelf', sec: r[1], si: +r[2], ci: +r[4], axis: 'y' } : { kind: 'partition', sec: r[1], si: +r[2], axis: 'x' };
    return null;
  };
  const rayAt = (e) => { const r = renderer.domElement.getBoundingClientRect(); ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ptr, camera); };
  // выбранную полку видно с торца — это несколько точек экрана, поэтому берём её и рядом с кромкой
  function grabAt(e) {
    for (const [x, y] of [[0, 0], [0, -4], [0, 4], [-4, 0], [4, 0], [0, -8], [0, 8], [-8, 0], [8, 0]]) { rayAt({ clientX: e.clientX + x, clientY: e.clientY + y }); const h = hitTop(), p = h?.object.userData.part; if (p?.key && movable(p) && grabs(p)) return h; }
    return null;
  }
  // в режиме «Двигать» фасады прозрачные и не мешают достать полку
  const hitAt = (e) => {
    const rect = renderer.domElement.getBoundingClientRect();
    ptr.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    return ray.intersectObjects(meshes, false).find((h) => h.object.userData.part.mat !== 'front' && !cutter.hidesPt(h.point));
  };
  // сдвиг в мм с шагом: у полок 32 мм (система 32), у перегородок 10 мм; с Alt — без шага
  function moveCalc(mvx, d, free) {
    const r = Math.round;
    const gb = curM.guides?.length && edit?.st.guides !== false && units.find((u) => u.p.key === mvx.key)?.p.box, gs = gb && !free ? snapAlong(curM, gb, mvx.axis === 'y' ? 1 : 0, d) : null;
    if (gs != null) { d = gs; free = true; } // к линии разметки — точно, без шага
    if (mvx.kind === 'shelf') {
      const cs = sectionAt(curM, mvx.sec).comps, a = cs[mvx.ci].h, tot = a + cs[mvx.ci + 1].h;
      let na = a + d; if (!free) na = Math.round(na / 32) * 32;
      na = Math.max(60, Math.min(tot - 60, na));
      return { d: na - a, text: `Отсек ниже: ${r(na)} мм · выше: ${r(tot - na)} мм` };
    }
    const up = mvx.sec.replace(/-?s\d+$/, ''), ss = up ? compAt(curM, up).sub : curM.sections, a = ss[mvx.si - 1].w, tot = a + ss[mvx.si].w;
    let na = a + d; if (!free) na = Math.round(na / 10) * 10;
    na = Math.max(100, Math.min(tot - 100, na));
    return { d: na - a, text: `Секция слева: ${r(na)} мм · справа: ${r(tot - na)} мм` };
  }
  host.addEventListener('pointerdown', (e) => {
    if (holo.on || roomMode || e.button !== 0 || e.target !== renderer.domElement || edit?.busy()) return;
    let hit; if (moveOn) hit = hitAt(e); else hit = grabAt(e);
    const p = hit?.object.userData.part, mvx = movable(p);
    if (!mvx || (!moveOn && !grabs(p))) return;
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
    onMove({ kind: d.kind, sec: d.sec, si: d.si, ci: d.ci, d: d.d });
  });

  // ---------- Помещение: модуль тянется мышью по полу ----------
  // Точка под курсором ищется на горизонтальной плоскости на высоте, где схватили; куда встанет
  // модуль (стена, отступ, прилипание) решает roomDrag.calc — так же, как на плане.
  let rd = null;
  const cursorAt = (e, plane) => {
    const rect = renderer.domElement.getBoundingClientRect();
    ptr.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    return ray.ray.intersectPlane(plane, new THREE.Vector3());
  };
  // Shift — вверх-вниз (плоскость повёрнута к камере), иначе по полу. Стрелки у выбранного модуля — по одной оси.
  // Куда встанет (стена, прилипание, столкновения) решает roomDrag.calc; null — туда нельзя, модуль стоит где был.
  const holderAt = (h, r) => {
    const { W: RW, D: RD } = h.R.room;
    h.holder.position.set((r.O[0] - RW / 2) * S, r.O[1] * S, (r.O[2] - RD / 2) * S);
    h.holder.rotation.y = (r.r * Math.PI) / 180;
  };
  const showTip = (e, text) => {
    const rect = renderer.domElement.getBoundingClientRect();
    tip.hidden = false; tip.textContent = text;
    tip.style.left = `${e.clientX - rect.left + 14}px`; tip.style.top = `${e.clientY - rect.top + 14}px`;
  };
  host.addEventListener('pointerdown', (e) => {
    if (!roomMode || !roomDrag || holo.on || moveOn || e.button !== 0 || e.target !== renderer.domElement || gizmo.axis) return;
    const rect = renderer.domElement.getBoundingClientRect();
    ptr.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(meshes, false)[0], id = hit?.object.userData.part?.item, h = id && holders.get(id);
    if (!h || gz?.id !== id) return; // тянется только выбранный модуль — остальное поворачивает вид
    controls.enabled = false; // тянем модуль, а не крутим камеру
    const up = e.shiftKey;
    let plane;
    if (up) { const n = camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize().negate(); plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, hit.point); }
    else plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -hit.point.y);
    rd = { id, h, plane, up, start: hit.point.clone(), sx: e.clientX, sy: e.clientY, moved: false, np: null };
  }, true);
  addEventListener('pointermove', (e) => {
    if (!rd) return;
    if (!rd.moved && Math.hypot(e.clientX - rd.sx, e.clientY - rd.sy) < 5) return;
    const pt = cursorAt(e, rd.plane);
    if (!pt) return;
    rd.moved = true;
    const at = rd.up ? { y: rd.h.y0 + (pt.y - rd.start.y) / S } : { x: rd.h.c[0] + (pt.x - rd.start.x) / S, z: rd.h.c[1] + (pt.z - rd.start.z) / S };
    const r = roomDrag.calc(rd.id, at, e.altKey);
    renderer.domElement.style.cursor = rd.up ? 'ns-resize' : 'grabbing';
    if (!r) { showTip(e, 'Здесь занято — выключите «Столкновения», чтобы ставить внахлёст'); return; }
    rd.np = r.np;
    holderAt(rd.h, r);
    showTip(e, r.text);
  });
  addEventListener('pointerup', () => {
    if (!rd) return;
    const d = rd; rd = null;
    controls.enabled = true; tip.hidden = true; renderer.domElement.style.cursor = '';
    if (d.moved && d.np) roomDrag.commit(d.id, d.np);
  });
  // стрелки (x — красная, y — зелёная, z — синяя) у выбранного модуля; держим их за «точку» в центре верха модуля
  const gizmo = new TransformControls(camera, renderer.domElement);
  gizmo.setSize(0.8); gizmo.setSpace('world');
  const gizmoPt = new THREE.Object3D(); scene.add(gizmoPt);
  const gizmoHelper = gizmo.getHelper(); scene.add(gizmoHelper);
  let gz = null; // { id, h, last }
  gizmo.addEventListener('dragging-changed', (ev) => {
    controls.enabled = !ev.value;
    if (!gz) return;
    if (!ev.value) { tip.hidden = true; if (gz.np) roomDrag.commit(gz.id, gz.np); gz.np = null; }
  });
  gizmo.addEventListener('objectChange', () => {
    if (!gz || !gizmo.dragging) return;
    const { W: RW, D: RD } = gz.h.R.room;
    const at = { x: gizmoPt.position.x / S + RW / 2, z: gizmoPt.position.z / S + RD / 2, y: gizmoPt.position.y / S - gz.h.hh };
    const r = roomDrag.calc(gz.id, at, false);
    const ev = gz.lastEv || { clientX: 0, clientY: 0 };
    if (!r) { showTip(ev, 'Здесь занято — выключите «Столкновения», чтобы ставить внахлёст'); return; }
    gz.np = r.np; holderAt(gz.h, r); showTip(ev, r.text);
  });
  renderer.domElement.addEventListener('pointermove', (e) => { if (gz) gz.lastEv = e; });
  function gizmoOn(id) {
    const h = id && roomMode && roomDrag && holders.get(id);
    gz = h ? { id, h, np: null } : null;
    if (!h) { gizmo.detach(); gizmoHelper.visible = false; return; }
    const { W: RW, D: RD } = h.R.room;
    gizmoPt.position.set((h.c[0] - RW / 2) * S, (h.y0 + h.hh) * S, (h.c[1] - RD / 2) * S);
    gizmo.attach(gizmoPt); gizmoHelper.visible = !holo.on;
  }
  // правка деталей мышью: сдвиг, поворот, размер, зеркало, рамка, измерения, панели, отверстия (edit3d.js)
  if (onEdit) edit = createEdit3d({ host, renderer, scene, camera, controls, S, tip, get: () => ({ m: curM, units, meshes, room: roomMode, holo: holo.on, cut: cutter.on() ? cutter.hidesPt : null }), onEdit, onLive, panelAt, own: (p) => moveOn && !!movable(p) });
  // ---------- камера, ручки, подсветка под курсором (nav3d.js) ----------
  const nav = createNav3d({ host, dom: renderer.domElement, scene, camera, controls, S, ortho: () => ortho, topOf, onPad,
    box: () => (curM ? [[-curM.W * S / 2, 0, -curM.D * S / 2], [curM.W * S / 2, curM.H * S, curM.D * S / 2]] : null),
    hit: (e) => { rayAt(e); return hits()[0]?.point || null; } });
  // рамка детали — по её сетке (наклонные и гнутые тоже), нескольких — по общему коробу в осях ящика
  function framesOf(keys) {
    const us = keys.map((k) => units.find((u) => u.p.key === k && u.p.box)).filter(Boolean); if (!us.length) return [];
    if (us.length === 1) { const q = meshes.find((o) => o.userData.part === us[0].p); if (q) return [meshFrame(q)]; }
    const by = new Map(); for (const u of us) { const g = by.get(u.okey || '') || { u, b: new THREE.Box3() }; by.set(u.okey || '', g); const [x, y, z, w, h, d] = u.p.box; g.b.expandByPoint(new THREE.Vector3((x - curM.W / 2) * S, y * S, (z - curM.D / 2) * S)); g.b.expandByPoint(new THREE.Vector3((x + w - curM.W / 2) * S, (y + h) * S, (z + d - curM.D / 2) * S)); }
    return [...by.values()].map((g) => { g.u.inner.updateWorldMatrix(true, false); return { min: g.b.min, max: g.b.max, mx: g.u.inner.matrixWorld.clone() }; });
  }
  const meshFrame = (q) => { if (!q.geometry.boundingBox) q.geometry.computeBoundingBox(); q.updateWorldMatrix(true, false); return { min: q.geometry.boundingBox.min, max: q.geometry.boundingBox.max, mx: q.matrixWorld.clone() }; };
  const itemFrame = (id) => { const b = new THREE.Box3(); for (const q of meshes) if (q.userData.part?.item === id) { if (!q.geometry.boundingBox) q.geometry.computeBoundingBox(); q.updateWorldMatrix(true, false); b.union(q.geometry.boundingBox.clone().applyMatrix4(q.matrixWorld)); } return b.isEmpty() ? [] : [{ min: b.min, max: b.max, mx: new THREE.Matrix4() }]; };
  const corners = (fs) => fs.flatMap((f) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new THREE.Vector3(i & 1 ? f.max.x : f.min.x, i & 2 ? f.max.y : f.min.y, i & 4 ? f.max.z : f.min.z).applyMatrix4(f.mx)));
  const boxFrame = ([x, y, z, w, h, d]) => ({ min: new THREE.Vector3((x - curM.W / 2) * S, y * S, (z - curM.D / 2) * S), max: new THREE.Vector3((x + w - curM.W / 2) * S, (y + h) * S, (z + d - curM.D / 2) * S), mx: new THREE.Matrix4() });
  let hovEv = null, hovOn = false;
  const unhover = () => { hovEv = null; if (hovOn) { hovOn = false; nav.hover(null, ''); renderer.domElement.style.cursor = ''; } };
  renderer.domElement.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'touch') { unhover(); return; } if (onHover) hovEv = e; });
  renderer.domElement.addEventListener('pointerleave', unhover);
  // камера проехала под неподвижным курсором — после остановки смотрим заново, что под ним
  let lastEv = null, camWas = '', camMoved = false;
  function hoverAgain() {
    if (hovEv) lastEv = hovEv;
    const c = camera.position, q = camera.quaternion, now = [c.x, c.y, c.z, q.x, q.y, q.z].map((v) => v.toFixed(3)).join();
    if (now !== camWas) { camWas = now; camMoved = true; } else if (camMoved) { camMoved = false; if (hovOn) hovEv = lastEv; }
  }
  function doHover() { // не чаще раза за кадр
    const e = hovEv; if (!e) return; hovEv = null;
    if (!curM || holo.on || moveOn || mv || rd || edit?.busy() || (edit && !roomMode && edit.st.tool !== 'sel') || gizmo.axis) { if (hovOn) { hovOn = false; nav.hover(null, ''); } return; }
    const g = roomMode ? null : grabAt(e); rayAt(e); const hit = g || hitTop(), p = hit?.object.userData.part, r = p && onHover(p, ptOf(hit));
    if (!r) { if (hovOn) { hovOn = false; nav.hover(null, ''); renderer.domElement.style.cursor = ''; } return; }
    hovOn = true; const same = r.on;
    nav.hover(same ? null : r.item ? itemFrame(r.item) : r.keys?.length ? framesOf(r.keys) : [meshFrame(hit.object)], r.text, e);
    renderer.domElement.style.cursor = r.cursor || 'pointer';
  }
  // ручки: { id, at [мм], axis, text, title, live(d, alt) → { d, text, box?, move? }, done, click }; move — ключ детали, которая едет вместе с ручкой
  function setKnobs(list) {
    const push = (key, i, d) => { const u = units.find((x) => x.p.key === key); if (u) { u.outer.position.set(0, 0, 0); u.outer.position.setComponent(i, d * S); } };
    nav.setKnobs((list || []).map((k) => ({ ...k, at: new THREE.Vector3((k.at[0] - curM.W / 2) * S, k.at[1] * S, (k.at[2] - curM.D / 2) * S),
      live: (d, alt) => { const r = k.live(d, alt); if (!r) return null; if (k.move) push(k.move, k.axis, r.d); return { ...r, frames: r.box ? [boxFrame(r.box)] : null }; },
      cancel: () => { if (k.move) push(k.move, k.axis, 0); } })));
  }
  // полка или перегородка: что будет при сдвиге на d
  const shiftOf = (key, d, free) => { const p = units.find((u) => u.p.key === key)?.p, q = movable(p); return q ? { ...moveCalc(q, d, free), mv: q } : null; };

  // Готовые виды: спереди, сбоку, сверху, 3/4
  // «Как фото»: камера на высоте глаз, смотрит горизонтально — вертикали остаются вертикальными,
  // объектив пошире (как у интерьерного фотографа). В помещении — от передней стены внутрь.
  // Камера, с которой снято фото (найдена в «Комнате по фото»): 3D-вид совпадает со снимком
  function photoView(P, R0) {
    const { W, D } = R0, d = new THREE.Vector3(...P.dir), dist = Math.max(1, P.eye[2] * S * 0.8);
    const tv = Math.tan((P.fov * Math.PI) / 360), need = Math.max(tv, (tv * P.ar) / camera.aspect); // снимок помещается целиком
    camera.fov = Math.min(110, (Math.atan(need) * 360) / Math.PI); camera.updateProjectionMatrix();
    camera.position.set((P.eye[0] - W / 2) * S, P.eye[1] * S, (P.eye[2] - D / 2) * S);
    controls.target.copy(camera.position).addScaledVector(d, dist); controls.update();
  }
  function eyeView() {
    camera.fov = 50; camera.updateProjectionMatrix();
    const vf = (camera.fov * Math.PI) / 360, hf = Math.atan(Math.tan(vf) * camera.aspect);
    if (roomMode) {
      const { W: RW, D: RD } = curM, y = 1.55;
      camera.fov = 60; camera.updateProjectionMatrix();
      camera.position.set(RW * S * 0.15, y, RD * S / 2 - 0.1);
      controls.target.set(-RW * S * 0.05, 0.85, -RD * S / 2); // чуть вниз — видно и столешницу, и низ
    } else {
      const W = curM.W * S, H = curM.H * S, D = curM.D * S, y = Math.min(1.6, Math.max(0.9, H * 0.62));
      const dist = Math.max(W * 1.15 / 2 / Math.tan(hf), Math.max(H - y, y) * 1.2 / Math.tan(vf)) + D;
      camera.position.set(W * 0.32, y, dist);
      controls.target.set(0, y - 0.05, 0);
    }
    controls.update();
  }
  function viewPreset(v) {
    if (!curM) return;
    nav.st.under = v === 'bottom'; nav.land(); controls.minPolarAngle = 0; controls.maxPolarAngle = Math.PI; controls.maxDistance = Infinity;
    if (v === 'eye') { if (ortho) setOrtho(false); return roomMode && curPhoto ? photoView(curPhoto, curM) : eyeView(); }
    if (v === 'isom') setOrtho(true);
    if (camera.fov !== (ortho ? FO : F0)) lens();
    const t = new THREE.Vector3(0, curM.H * S * (roomMode ? 0.35 : 0.5), 0), dist = baseDist;
    controls.target.copy(t);
    if (v === 'front') camera.position.set(0, t.y, dist);
    else if (v === 'side') camera.position.set(dist, t.y, 0);
    else if (v === 'top') camera.position.set(0, t.y + dist, 0.001);
    else if (v === 'back') camera.position.set(0, t.y, -dist);
    else if (v === 'left') camera.position.set(-dist, t.y, 0);
    else if (v === 'bottom') camera.position.set(0, t.y - dist, 0.001);
    else if (v === 'isom') camera.position.copy(t).add(new THREE.Vector3(1, Math.SQRT2 * Math.tan((35.2644 * Math.PI) / 180), 1).normalize().multiplyScalar(dist)); // равные углы ко всем трём осям
    else return roomMode ? frameRoom({ room: curM }) : frame(curM);
    controls.update();
  }

  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    camera.aspect = w / Math.max(h, 1);
    camera.updateProjectionMatrix();
    composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(Math.max(w, 1), Math.max(h, 1));
  };
  let quietUi = false;
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();
  let loopT = 0;
  const loop = (time) => { if (!host.clientWidth || !host.clientHeight) { loopT = time; return; } // скрытый вид не рисуем
    const dt = Math.min(0.1, (time - loopT) / 1000 || 0); loopT = time; applyMotion(false, dt); animateHolo(time); nav.tick(); if (!nav.st.fly) controls.update(); if (roomMode) cutWalls(); hoverAgain(); doHover(); nav.show(!holo.on && !quietUi); host.parentElement?.classList.toggle('v3-drag', !!(mv || rd) || nav.dragging()); nav.place(); if (real && !holo.on) composer.render(); else renderer.render(scene, camera); };
  renderer.setAnimationLoop(loop);

  // ---------- «Видео»: кадр за кадром по расписанию сцен (anim.js) ----------
  // Двери и ящики в порядке слева направо (в одной колонке — сверху вниз); у купе — как «Открыть двери».
  function animKeys() {
    const pick = (f) => {
      const seen = new Map();
      for (const u of units) if (f(u) && u.okey && !seen.has(u.okey)) seen.set(u.okey, u);
      return [...seen.values()].sort((a, b) => (Math.round(a.center.x * 10) - Math.round(b.center.x * 10)) || (b.center.y - a.center.y)).map((u) => u.okey);
    };
    return { doors: pick((u) => u.kind === 'door' && !(u.rot === 'slide' && u.track === 0)), drawers: pick((u) => u.kind === 'drawer') };
  }
  // один кадр расписания: камера cam вокруг точки tgt, двери/ящики, разлёт
  function poseAt(st, sph0, tgt, cam) {
    const sp = sph0.clone();
    sp.theta += st.az; sp.radius *= st.dist;
    cam.position.copy(tgt).add(new THREE.Vector3().setFromSpherical(sp)); cam.lookAt(tgt);
    openState.clear();
    for (const [k, v] of Object.entries(st.open)) openState.set(k, v);
    for (const u of units) if (u.kind === 'door' || u.kind === 'drawer') u.t = targetOf(u);
    applyMotion(true);
    look.explode = roomMode ? 0 : st.explode; applyLook();
  }
  // сцена → двоичный glTF; служебное (рёбра, размеры, выделение, точечные лампы) прячем, материалы — без подсветки
  async function toGlb(parts, more = [], animations = [], { tex = 2048, jpeg = false } = {}) {
    const undo = [], swap = (obj, k, v) => { undo.push([obj, k, obj[k]]); obj[k] = v; }, ex = new THREE.Group();
    for (const g of parts) g.traverse((c) => {
      if (!c.visible) return;
      if (c.isMesh && jpeg) for (const q of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) for (const mt of [c.userData.base || c.material].flat()) if (mt?.[q] && mt[q].userData.mimeType !== 'image/jpeg') swap(mt[q].userData, 'mimeType', 'image/jpeg');
      if (c.isLine || c.isLineSegments || c.isSprite || c.isPoints || c.isLight) swap(c, 'visible', false);
      else if (c.isMesh && c.userData.base && (c.material === selMat || c.userData.asset)) swap(c, 'material', c.userData.base);
    });
    // сведения о деталях (размеры, кромка, материалы) в файл модели не попадают
    for (const g of parts) g.traverse((c) => { for (const o of [c, ...(c.material ? [c.material].flat() : [])]) if (o && Object.keys(o.userData).length) swap(o, 'userData', {}); });
    try {
      for (const g of [...parts, ...more]) ex.add(g);
      return await new GLTFExporter().parseAsync(ex, { binary: true, animations, maxTextureSize: tex, onlyVisible: true });
    } finally {
      for (const g of parts) scene.add(g);
      for (let i = undo.length - 1; i >= 0; i--) { const [obj, k, v] = undo[i]; obj[k] = v; }
    }
  }
  // 3D-модель целиком (метры, материалы и текстуры внутри) — для Blender, SketchUp, просмотра в телефоне
  async function exportGlb() {
    if (holo.on) throw new Error('выйдите из голограммы');
    return toGlb([group, ...(shell.visible ? [shell] : [])]);
  }
  // Для Blender: вся сцена + анимация (камера, двери, ящики, разлёт) одним файлом GLB и описание света.
  // Анимация записывается по кадрам (каждый кадр — ключ), поэтому в Blender движение точно такое же, как в программе.
  async function exportAnim(o) {
    if (holo.on) throw new Error('выйдите из голограммы');
    setOrtho(false);
    const n = o.frames, fps = o.fps || 30, tgt = controls.target.clone();
    const cam0 = camera.position.clone(), open0 = new Map(openState), look0 = { ...look };
    const sph0 = new THREE.Spherical().setFromVector3(cam0.clone().sub(tgt));
    const cam = new THREE.PerspectiveCamera(camera.fov, o.w / o.h, 0.05, 200); cam.name = 'Camera';
    const objs = [...new Set([...units.flatMap((u) => [u.kind === 'door' || u.kind === 'drawer' ? u.mover : null, u.joint, roomMode ? null : u.outer]).filter(Boolean), cam])];
    const P = objs.map(() => []), Q = objs.map(() => []), times = [];
    try {
      for (let i = 0; i < n; i++) {
        poseAt(o.stateAt(i / fps), sph0, tgt, cam);
        times.push(i / fps);
        objs.forEach((ob, j) => { P[j].push(ob.position.x, ob.position.y, ob.position.z); Q[j].push(ob.quaternion.x, ob.quaternion.y, ob.quaternion.z, ob.quaternion.w); });
      }
    } finally {
      openState.clear(); for (const [k, v] of open0) openState.set(k, v);
      for (const u of units) if (u.kind === 'door' || u.kind === 'drawer') u.t = targetOf(u);
      applyMotion(true); Object.assign(look, look0); applyLook();
      camera.position.copy(cam0); controls.update();
    }
    // только то, что движется (камера — всегда)
    const moves = (a, k) => a.some((v, i) => Math.abs(v - a[i % k]) > 1e-6);
    const tracks = [];
    objs.forEach((ob, j) => {
      if (ob === cam || moves(P[j], 3)) tracks.push(new THREE.VectorKeyframeTrack(`${ob.uuid}.position`, times, P[j]));
      if (ob === cam || moves(Q[j], 4)) tracks.push(new THREE.QuaternionKeyframeTrack(`${ob.uuid}.quaternion`, times, Q[j]));
    });
    if (o.view) { const q = tracks.filter((t) => !t.name.startsWith(cam.uuid)); return toGlb([group, ...(shell.visible ? [shell] : [])], [], q.length ? [new THREE.AnimationClip('open', -1, q)] : [], { tex: 1024, jpeg: true }); }
    const clip = new THREE.AnimationClip('Mebel', -1, tracks);
    // свет для Blender: направление солнца, лампы «Вечера», цвета фона и пола
    const lamps = [];
    rig.traverse((c) => { if (c.isPointLight) { const v = c.getWorldPosition(new THREE.Vector3()); lamps.push({ p: [v.x, v.y, v.z], c: `#${c.color.getHexString()}` }); } });
    const info = { light, room: roomMode, real, sun: sun.visible ? sun.position.toArray() : null, lamps,
      bg: `#${scene.background.getHexString()}`, floor: `#${studioFloor.color.getHexString()}`, size: curM ? [curM.W * S, curM.H * S, curM.D * S] : null };
    return { glb: await toGlb([group, ...(shell.visible ? [shell] : []), rig], [cam], [clip]), info };
  }
  // o: { w, h, fps, frames, stateAt(t) → {az, dist, open, explode}, onFrame(canvas, i, n) (может ждать), stop() }
  // Камера — от текущего ракурса: поворот вокруг точки, на которую смотрим. Экран после записи — как был.
  async function record(o) {
    const w = Math.round(o.w / 2) * 2, h = Math.round(o.h / 2) * 2, n = o.frames, fps = o.fps || 30;
    const cam0 = camera.position.clone(), tgt = controls.target.clone(), asp = camera.aspect, pr = renderer.getPixelRatio();
    const open0 = new Map(openState), look0 = { ...look }, sph0 = new THREE.Spherical().setFromVector3(cam0.clone().sub(tgt));
    const undo = [];
    const swap = (obj, k, v) => { undo.push([obj, k, obj[k]]); obj[k] = v; };
    scene.traverse((c) => { if (c.isMesh && c.userData.base && (c.material === selMat || c.userData.asset)) swap(c, 'material', c.userData.base); });
    swap(gizmoHelper, 'visible', false);
    renderer.setAnimationLoop(null);
    let done = 0;
    try {
      renderer.setPixelRatio(1); renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
      composer.setPixelRatio(1); composer.setSize(w, h);
      look.dims = false;
      for (let i = 0; i < n && !o.stop?.(); i++) {
        poseAt(o.stateAt(i / fps), sph0, tgt, camera);
        if (real && !holo.on) composer.render(); else renderer.render(scene, camera);
        await o.onFrame(renderer.domElement, i, n);
        done = i + 1;
      }
    } finally {
      for (let i = undo.length - 1; i >= 0; i--) { const [obj, k, v] = undo[i]; obj[k] = v; }
      openState.clear(); for (const [k, v] of open0) openState.set(k, v);
      for (const u of units) if (u.kind === 'door' || u.kind === 'drawer') u.t = targetOf(u);
      applyMotion(true);
      Object.assign(look, look0); applyLook();
      camera.position.copy(cam0); controls.target.copy(tgt); camera.aspect = asp;
      renderer.setPixelRatio(pr); resize(); controls.update();
      renderer.setAnimationLoop(loop);
    }
    return { frames: done, w, h };
  }

  // ---------- «Фото»: честный расчёт света (трассировка путей) ----------
  // Отдельный рендерер и холст: живой вид не трогаем. Сцена та же: на время подготовки прячем служебное
  // (рёбра, размеры, стрелки, подсветку выбора), потом сразу возвращаем — дальше считается копия.
  // o: { w, h, samples, host (куда показать холст), onProgress(n, total), stop() → true чтобы закончить }
  async function photo(o) {
    // three 0.187 убрал этот кусок шейдера, а трассировщик 0.0.28 его подключает (функции из него не нужны при переводе куба в развёртку)
    if (THREE.ShaderChunk.cube_uv_reflection_fragment === undefined) THREE.ShaderChunk.cube_uv_reflection_fragment = '';
    const w = Math.max(64, Math.round(o.w)), h = Math.max(64, Math.round(o.h)), total = o.samples || 256;
    const pr = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
    pr.setPixelRatio(1); pr.setSize(w, h, false);
    pr.toneMapping = THREE.NeutralToneMapping; pr.toneMappingExposure = o.exposure ?? (light === 'evening' ? 1.1 : 0.85);
    if (o.host) { o.host.innerHTML = ''; o.host.appendChild(pr.domElement); }
    const cam = camera.clone(); cam.aspect = w / h; cam.updateProjectionMatrix();
    // окружение для расчёта: та же «студия», но в кубической карте этого рендерера
    const cubeRT = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType });
    new THREE.CubeCamera(0.05, 50, cubeRT).update(pr, envScene);
    const undo = [];
    const swap = (obj, k, v) => { undo.push([obj, k, obj[k]]); obj[k] = v; };
    scene.traverse((c) => {
      if (!c.visible) return;
      if (c.isLine || c.isLineSegments || c.isSprite || c.isPoints) swap(c, 'visible', false);
      else if (c.isMesh && c.userData.base && (c.material === selMat || c.userData.asset)) swap(c, 'material', c.userData.base);
    });
    swap(gizmoHelper, 'visible', false); swap(dimsG, 'visible', false);
    if (shellShown) swap(floor, 'visible', false); else swap(floor, 'material', studioFloor);
    swap(scene, 'environment', cubeRT.texture); swap(scene, 'fog', null);
    swap(scene, 'environmentIntensity', o.envIntensity ?? (light === 'evening' ? 0.06 : light === 'day' ? 0.6 : 0.5));
    const pt = new WebGLPathTracer(pr);
    Object.assign(pt, { renderDelay: 0, minSamples: 1, fadeDuration: 0, rasterizeScene: true, filterGlossyFactor: 0.4, bounces: 8, transmissiveBounces: 6, multipleImportanceSampling: true });
    pt.tiles.set(w * h > 2.5e6 ? 3 : 2, w * h > 2.5e6 ? 3 : 2); // большой кадр — по кусочкам, чтобы видеокарта не «зависала»
    let url = null;
    try {
      pt.setScene(scene, cam);
    } finally {
      for (let i = undo.length - 1; i >= 0; i--) { const [obj, k, v] = undo[i]; obj[k] = v; }
    }
    try {
      const tick = () => new Promise((r) => requestAnimationFrame(r));
      // показ: тонировка как в живом виде + лёгкое сглаживание «зерна» (края деталей не размываются)
      const dq = new FullScreenQuad(new DenoiseMaterial({ map: pt.target.texture, sigma: 2.5, kSigma: 1, threshold: 0.1, premultipliedAlpha: pr.getContextAttributes().premultipliedAlpha }));
      pt.renderToCanvas = false;
      let shown = 0;
      while (pt.samples < total && !o.stop?.()) {
        pt.renderSample();
        const n = Math.floor(pt.samples);
        if (n !== shown) { shown = n; dq.material.threshold = n > 200 ? 0.03 : n > 60 ? 0.06 : 0.1; dq.render(pr); o.onProgress?.(n, total); }
        await tick();
      }
      dq.render(pr); dq.material.dispose();
      url = pr.domElement.toDataURL('image/png');
      return { url, samples: Math.floor(pt.samples), w, h };
    } finally {
      pt.dispose(); cubeRT.dispose();
      if (!o.keepCanvas) { pr.dispose(); pr.forceContextLoss(); }
    }
  }

  // рамка уровня и приглушение — только в работе, на снимках и видео их нет
  const clean = (fn) => async (o) => { const l = level, c = look.cut; look.cut = null; setLevel(null); applyLook(); try { return await fn(o); } finally { look.cut = c; setLevel(l); applyLook(); } };
  return {
    update,
    updateRoom,
    setLook(o) {
      if ('real' in o && !!o.real !== real) { real = !!o.real; applyQuality(); lastDraw?.(); lens(); }
      if ('light' in o && o.light !== light) { light = ['day', 'evening'].includes(o.light) ? o.light : 'studio'; applyLight(); }
      const redim = ('dims' in o && o.dims !== look.dims) || ('dimsIn' in o && o.dimsIn !== look.dimsIn); Object.assign(look, o); if (redim && lastBuilt) buildDims(...lastBuilt); applyLook(); if ('holes' in o || 'bands' in o) applyMarks();
    },
    // тёмная тема: тёмный фон сцены (голограмма потом вернётся к этому же фону)
    setDark(on) { bgDay.set(on ? '#2A2D31' : '#ECE6DD'); if (!holo.on && holo.t === 0) scene.background.copy(bgDay); applyQuality(); lens(); },
    look: () => ({ ...look }),
    isRoom: () => roomMode,
    hwList: () => hwItems,
    select,
    setFronts(v) { fronts = v; },
    reframe: (m) => frame(m),
    // то же, но камера плавно доезжает (кнопки и клавиши)
    go: (v) => { const o = ortho; if (v === 'isom' && !o) return viewPreset(v); nav.smooth(() => viewPreset(v)); },
    fit: () => { if (curM) nav.smooth(() => (roomMode ? frameRoom({ room: curM }) : frame(curM))); },
    focus: (keys) => { if (curM) nav.smooth(() => zoomTo(keys)); },
    zoomBy: (k) => nav.smooth(() => setZoom(zoom() * k)),
    turn: (a, b) => nav.smooth(() => { const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)); s.theta += a; s.phi = Math.max(0.05, Math.min(Math.PI / 2, s.phi + b)); camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(s)); controls.update(); }),
    setKnobs, shiftOf, cancelKnob: () => nav.cancelKnob(),
    // панель рядом с выбранным: keys — детали, box — короб узла [x, y, z, w, h, d], item — вещь в помещении
    setBar(el, o) { nav.setBar(el, el && (() => (!curM ? [] : corners(o.item ? itemFrame(o.item) : o.box ? [boxFrame(o.box)] : framesOf(o.keys.slice(0, 60)))))); },
    openKeys: (keys) => keys.some(openKey),
    nav,
    setZoom, zoom,
    onZoom(fn) { onZoom = fn; },
    // снимок: без размера — как на экране; {w, h} — отрисовать заново в этом размере (Full HD, 4K), экран не меняется
    snapshot(o = null) {
      if (level) { const l = level; setLevel(null); try { if (!o) { if (real) composer.render(); else renderer.render(scene, camera); } return this.snapshot(o); } finally { setLevel(l); } }
      if (!o) return renderer.domElement.toDataURL('image/png');
      const pr = renderer.getPixelRatio(), cw = host.clientWidth, ch = host.clientHeight, asp = camera.aspect;
      const max = renderer.capabilities.maxTextureSize || 4096, k = Math.min(1, max / Math.max(o.w, o.h));
      const w = Math.round(o.w * k), h = Math.round(o.h * k);
      // кадр шире/уже экрана: камера та же, по высоте как на экране
      try {
        renderer.setPixelRatio(1); renderer.setSize(w, h, false);
        camera.aspect = w / h; camera.updateProjectionMatrix();
        composer.setPixelRatio(1); composer.setSize(w, h);
        if (roomMode) cutWalls(); if (real && !holo.on) composer.render(); else renderer.render(scene, camera);
        return renderer.domElement.toDataURL('image/png');
      } finally {
        renderer.setPixelRatio(pr); camera.aspect = asp; resize();
        if (!cw || !ch) camera.updateProjectionMatrix();
      }
    },
    photo: clean(photo), animKeys, record: clean(record), exportAnim: clean(exportAnim), exportGlb: clean(exportGlb),
    setLevel,
    setOpen: setOpenAll,
    toggleDoors: toggle,
    setMove(v) { moveOn = v; if (!v) renderer.domElement.style.cursor = ''; },
    // положение камеры в мм изделия — для запомненных видов
    camera: () => (curM ? { p: [camera.position.x / S, camera.position.y / S, camera.position.z / S].map((v) => Math.round(v)), t: [controls.target.x / S, controls.target.y / S, controls.target.z / S].map((v) => Math.round(v)), o: ortho } : null),
    fly(c) { setOrtho(!!c.o); nav.smooth(() => { nav.land(); controls.minPolarAngle = 0; controls.maxPolarAngle = Math.PI; controls.maxDistance = Infinity; controls.target.set(...c.t.map((v) => v * S)); camera.position.set(...c.p.map((v) => v * S)); camera.lookAt(controls.target); }); },
    viewPreset, setOrtho, isOrtho: () => ortho, zoomTo,
    edit, setHidden(keys) { if (edit) { edit.st.hidden = new Set(keys); applyLook(); } },
    isOpen: anyOpen,
    onOpenChange(fn) { onOpenChange = fn; },
    setHolo, isHolo: () => holo.on,
  };
}
