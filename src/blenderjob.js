// Задание для Blender: что положить рядом со сценарием render.py (чисто, проверяется тестами).
import { zipSync, strToU8 } from 'fflate';
// качество Cycles: проходов на кадр (шум убирает встроенный шумодав)
export const BLENDER_Q = { draft: ['Черновик — быстро', 32], good: ['Хорошо', 128], best: ['Отлично — долго', 512] };

// имя без пробелов и знаков, плюс дата-время, чтобы новое видео не затирало старое
export function jobName(name, d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${String(name || 'video').replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 60)}_${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}`;
}
export function blenderJob({ w, h, fps, q, info, name, preview = null }) {
  return { w: Math.round(w / 2) * 2, h: Math.round(h / 2) * 2, fps, samples: (BLENDER_Q[q] || BLENDER_Q.good)[1], info, name, preview };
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
