import * as THREE from 'three';
import { textureFor, SURFACE } from './textures.js';
import { faceGeometry, flatFace } from './facegeo.js';
import { toPart, byV } from './machine.js';
import { faceAxes } from './shape.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const S = 0.001;
export const EDGE_COLORS = { thick: '#e0453a', thin: '#1f5fbf' };

// Отдельная деталь в 3D: длина по X, ширина по Y, толщина по Z; кромки подсвечены цветом.
export function createPartView(host) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = null; // фон — у рамки, чтобы совпадал с темой
  const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  scene.add(new THREE.HemisphereLight('#ffffff', '#b9bec7', 1.7));
  const sun = new THREE.DirectionalLight('#ffffff', 1.4);
  sun.position.set(2, 3, 4);
  scene.add(sun);
  const group = new THREE.Group();
  scene.add(group);
  let active = false;

  function show(p, edgeVisible) {
    group.clear();
    if (!p) return;
    const L = p.L * S, Wd = p.Wd * S, T = p.T * S;
    // фигурная деталь (срезы, скругления, круглый торец): настоящий контур, кромки по контуру не рисуем
    let geo;
    let lines = null;
    if (p.face) {
      const [ua, va] = faceAxes(p.face.ax), U = p.box[3 + ua], V = p.box[3 + va];
      const f = flatFace(p, toPart(p, U, V), byV(p, U, V)), r = faceGeometry(f, [p.L, p.Wd, p.T], S);
      geo = r.geo; lines = r.lines;
    } else if (p.outline) {
      const sh = new THREE.Shape(p.outline.map(([u, v]) => new THREE.Vector2(u * S - L / 2, v * S - Wd / 2)));
      for (const h of p.outlineHoles || []) sh.holes.push(new THREE.Path(h.map(([u, v]) => new THREE.Vector2(u * S - L / 2, v * S - Wd / 2))));
      geo = new THREE.ExtrudeGeometry(sh, { depth: T, bevelEnabled: false, curveSegments: 1 });
      geo.translate(0, 0, -T / 2);
    } else geo = new THREE.BoxGeometry(L, Wd, T);
    // развёртка текстуры: как у коробки — 0..1 по длине и ширине
    if (p.face || p.outline) { const pos = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / L + 0.5, pos.getY(i) / Wd + 0.5); }
    const board = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: p.color, map: p.texture ? textureFor(p.texture, p.L, p.Wd) : null, roughness: (SURFACE[p.texture] || SURFACE.none).roughness, metalness: (SURFACE[p.texture] || SURFACE.none).metalness }));
    board.add(new THREE.LineSegments(lines || new THREE.EdgesGeometry(geo, 30), new THREE.LineBasicMaterial({ color: '#2b2f36' })));
    group.add(board);
    // кромки: [Д1 сверху, Д2 снизу, Ш1 слева, Ш2 справа]
    const k = 0.004;
    const strips = [
      [L, k, 0, Wd / 2 + k / 2],
      [L, k, 0, -Wd / 2 - k / 2],
      [k, Wd, -L / 2 - k / 2, 0],
      [k, Wd, L / 2 + k / 2, 0],
    ];
    p.edges.forEach((e, i) => {
      if (!e || p.outline) return;
      const [w, h, x, y] = strips[i];
      const strip = new THREE.Mesh(new THREE.BoxGeometry(w, h, T * 1.02), new THREE.MeshStandardMaterial({ color: e >= edgeVisible ? EDGE_COLORS.thick : EDGE_COLORS.thin }));
      strip.position.set(x, y, 0);
      group.add(strip);
    });
    // вписать деталь целиком с учётом пропорций окна
    const fit = Math.max(Wd, L / Math.max(camera.aspect, 0.1)) * 1.35;
    const d = fit / (2 * Math.tan((camera.fov * Math.PI) / 360));
    controls.target.set(0, 0, 0);
    camera.position.set(d * 0.18, -d * 0.14, d);
    controls.update();
  }

  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  renderer.setAnimationLoop(() => { if (active) { controls.update(); renderer.render(scene, camera); } });
  let last = null, lastEv = 2;
  const show2 = (p, ev) => { last = p; lastEv = ev; show(p, ev); };
  ro.disconnect();
  new ResizeObserver(() => { resize(); if (last) show(last, lastEv); }).observe(host);
  return { show: show2, setActive(v) { active = v; if (v) resize(); } };
}
