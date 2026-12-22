// Фоновый поток: рисует большие карты текстур, пока окно программы работает дальше.
import { genMaps } from './texgen.js';
self.onmessage = (e) => {
  const { id, kind, N, Nr } = e.data;
  try {
    const r = genMaps(kind, N, Nr);
    self.postMessage({ id, ...r }, [r.col.buffer, r.nor.buffer, r.rou.buffer]);
  } catch (err) { self.postMessage({ id, error: String(err?.message || err) }); }
};
