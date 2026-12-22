// Плотность, кг/м³ — типовые значения, вес выходит примерный
const DENS = { back: 850, glass: 2500, mirror: 2500, metal: 7800, stone: 2600 };
export const partKg = (p) => { const [, , , w, h, d] = p.box, v = (p.flat ? p.flat.area * p.T : p.outline || p.prism ? p.L * p.Wd * p.T : w * h * d) / 1e9; return v * (p.sheet ? 750 : DENS[p.mk] || DENS[p.mat] || 700); };
