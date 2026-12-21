// Формулы размеров: числа, + − * / ( ), min, max, round и имена (W, H, D, t, plinth, gap, inner…). Без eval.
// calc('sideHeight - plinth - 2 * t', { sideHeight: 2400, plinth: 90, t: 18 }) → { v } или { err }
export function calc(src, vars = {}) {
  const s = String(src || '').replace(/,(?=\d)(?![^(]*\))/g, '.').replace(/[×х]/g, '*').replace(/÷/g, '/').replace(/[–−]/g, '-');
  const T = s.match(/\d+(?:\.\d+)?|[A-Za-z_]\w*|[-+*/(),]|\S/g) || [];
  let i = 0;
  const fail = (e) => { throw new Error(e); };
  const FN = { min: Math.min, max: Math.max, round: (v, q = 1) => Math.round(v / q) * q };
  const prim = () => {
    const k = T[i++];
    if (k === undefined) fail('формула не закончена');
    if (k === '(') { const v = sum(); if (T[i++] !== ')') fail('не хватает скобки )'); return v; }
    if (k === '-') return -prim();
    if (k === '+') return prim();
    if (/^\d/.test(k)) return +k;
    if (/^[A-Za-z_]/.test(k)) {
      if (T[i] === '(' && Object.hasOwn(FN, k)) { i++; const a = [sum()]; while (T[i] === ',' || T[i] === ';') { i++; a.push(sum()); } if (T[i++] !== ')') fail('не хватает скобки )'); return FN[k](...a); }
      if (!Object.hasOwn(vars, k)) fail(`нет размера «${k}»`);
      return +vars[k];
    }
    return fail(`лишний знак «${k}»`);
  };
  const mul = () => { let v = prim(); while (T[i] === '*' || T[i] === '/') { const o = T[i++], q = prim(); if (o === '/' && !q) fail('деление на ноль'); v = o === '*' ? v * q : v / q; } return v; };
  const sum = () => { let v = mul(); while (T[i] === '+' || T[i] === '-') { const o = T[i++], q = mul(); v = o === '+' ? v + q : v - q; } return v; };
  try {
    if (!T.length) fail('пустая формула');
    const v = sum(); if (i < T.length) fail(`лишний знак «${T[i]}»`);
    if (!Number.isFinite(v)) fail('не число');
    return { v: Math.round(v * 100) / 100 };
  } catch (e) { return { err: e.message }; }
}
export const varsIn = (src) => [...new Set(String(src || '').match(/[A-Za-z_]\w*/g) || [])].filter((k) => !['min', 'max', 'round'].includes(k));
