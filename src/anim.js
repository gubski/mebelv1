// Видео: готовые «кадры-сцены» и расчёт, что видно в каждый момент (чисто, без 3D — проверяется тестами).
// Сцена (shot) — { k, dur }: облёт камерой, открыть двери по очереди, выдвинуть ящики, закрыть всё,
// «собраться из деталей», плавный наезд. Состояние переходит из сцены в сцену (открытое остаётся открытым).

export const SHOTS = {
  orbit: { name: 'Облёт вокруг', dur: 6, room: true },
  doors: { name: 'Открыть двери по очереди', dur: 5, room: true },
  drawers: { name: 'Выдвинуть ящики', dur: 4, room: true },
  close: { name: 'Закрыть всё', dur: 2, room: true },
  assemble: { name: 'Собрать из деталей', dur: 5, room: false },
  push: { name: 'Наезд камеры', dur: 4, room: true },
};
// готовые наборы — одна кнопка
export const RECIPES = {
  reel: { name: 'Для Reels: облёт, двери, ящики', shots: ['assemble', 'doors', 'drawers', 'close', 'orbit'] },
  show: { name: 'Показ клиенту: двери и ящики', shots: ['push', 'doors', 'drawers', 'close'] },
  orbit: { name: 'Только облёт', shots: ['orbit'] },
  build: { name: 'Сборка из деталей', shots: ['assemble', 'orbit'] },
};
export const FORMATS = {
  vert: { name: 'Вертикально 9:16 (Reels, Shorts)', w: 1080, h: 1920 },
  wide: { name: 'Горизонтально 16:9 Full HD', w: 1920, h: 1080 },
  sq: { name: 'Квадрат 1:1', w: 1080, h: 1080 },
  k4: { name: '4K 16:9', w: 3840, h: 2160 },
};

const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const clamp = (t) => Math.max(0, Math.min(1, t));

// shots: ['orbit', …] или [{k, dur}]; keys: { doors:[…], drawers:[…] } в порядке слева направо
export function timeline(shots, keys = {}, o = {}) {
  const list = [];
  let t0 = 0;
  for (const s0 of shots) {
    const s = typeof s0 === 'string' ? { k: s0 } : s0;
    const def = SHOTS[s.k];
    if (!def) continue;
    if (o.room && !def.room) continue;
    if (s.k === 'doors' && !(keys.doors || []).length) continue;
    if (s.k === 'drawers' && !(keys.drawers || []).length) continue;
    const dur = Math.max(1, +s.dur || def.dur);
    list.push({ k: s.k, t0, dur });
    t0 += dur;
  }
  return { shots: list, total: t0, keys: { doors: keys.doors || [], drawers: keys.drawers || [] }, drift: o.drift !== false };
}

// одно за другим с перекрытием: каждый следующий начинает, когда предыдущий прошёл половину
function seq(keys, p, out, dir) {
  const n = keys.length, step = 1 / (n + 1);
  keys.forEach((k, i) => { const v = ease(clamp((p - i * step) / (2 * step))); out[k] = dir > 0 ? Math.max(out[k] || 0, v) : Math.min(out[k] ?? 1, 1 - v); });
}

// Что в момент t (секунды): az — поворот камеры (рад) от начального, dist — множитель расстояния,
// open — {ключ: 0..1}, explode — 0..1 (разлёт деталей).
export function stateAt(tl, t) {
  const st = { az: 0, dist: 1, open: {}, explode: 0 };
  // лёгкое «живое» покачивание камеры всё видео (кроме облёта — он и так движется)
  if (tl.drift && tl.total) st.az = -0.35 + 0.7 * ease(clamp(t / tl.total));
  for (const s of tl.shots) {
    if (t < s.t0) break;
    const p = clamp((t - s.t0) / s.dur);
    if (s.k === 'orbit') st.az += Math.PI * 2 * ease(p);
    else if (s.k === 'push') st.dist *= 1 - 0.22 * ease(p);
    else if (s.k === 'assemble') st.explode = 1 - ease(p);
    else if (s.k === 'doors') seq(tl.keys.doors, p, st.open, 1);
    else if (s.k === 'drawers') seq(tl.keys.drawers, p, st.open, 1);
    else if (s.k === 'close') for (const k of Object.keys(st.open)) st.open[k] = Math.min(st.open[k], 1 - ease(p));
  }
  return st; // прошедшие сцены остаются в конечном виде (наезд, открытые двери)
}

export const frameCount = (tl, fps) => Math.max(1, Math.round(tl.total * fps));
