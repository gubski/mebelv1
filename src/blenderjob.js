// Задание для Blender: что положить рядом со сценарием render.py (чисто, проверяется тестами).
import { zipSync, strToU8 } from 'fflate';
// качество: [название, проходов на кадр, движок]. EEVEE — быстрый движок Blender (как игра, на видеокарте),
// Cycles — честный расчёт света (шум убирает встроенный шумодав), в разы дольше
export const BLENDER_Q = {
  fast: ['Быстро — EEVEE, минуты', 64, 'eevee'],
  draft: ['Черновик — Cycles', 32, 'cycles'],
  good: ['Хорошо — Cycles', 128, 'cycles'],
  best: ['Отлично — Cycles, долго', 512, 'cycles'],
};
// кино снимают с частотой 24 кадра в секунду: на пятую часть меньше кадров, чем 30
export const BLENDER_FPS = 24;

// имя без пробелов и знаков, плюс дата-время, чтобы новое видео не затирало старое
export function jobName(name, d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${String(name || 'video').replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 60)}_${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}`;
}
export function blenderJob({ w, h, fps, q, info, name, preview = null }) {
  const Q = BLENDER_Q[q] || BLENDER_Q.fast;
  return { w: Math.round(w / 2) * 2, h: Math.round(h / 2) * 2, fps, samples: Q[1], engine: Q[2], draft: q === 'draft' || q === 'fast', info, name, preview };
}
// архив для запуска вручную (браузер): сцена, задание, сценарий render.py, инструкция
export function blenderZip(glb, job, { py, readme }) {
  return zipSync({
    'scene.glb': new Uint8Array(glb),
    'job.json': strToU8(JSON.stringify(job, null, 1)),
    'render.py': strToU8(py),
    'README.txt': strToU8(readme),
  }, { level: 6 });
}
