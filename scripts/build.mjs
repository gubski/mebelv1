// Собирает приложение в один файл dist/mebel.html, который открывается двойным щелчком, без сервера и интернета.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

// Рабочий поток pdf.js встраивается в файл как текст и запускается из Blob — интернет не нужен.
const workerAsText = {
  name: 'pdf-worker-text',
  setup(b) { b.onLoad({ filter: /pdf\.worker\.min\.js$/ }, (a) => ({ contents: readFileSync(a.path, 'utf8'), loader: 'text' })); },
};

// Свой фоновый поток (например, рисование текстур): import SRC from './x.js?worker' — файл собирается
// отдельно и встраивается как текст, запускается из Blob.
const workerBundle = {
  name: 'worker-bundle',
  setup(b) {
    b.onResolve({ filter: /\?worker$/ }, (a) => ({ path: resolve(a.resolveDir, a.path.replace(/\?worker$/, '')), namespace: 'worker-src' }));
    b.onLoad({ filter: /.*/, namespace: 'worker-src' }, async (a) => {
      const r = await build({ entryPoints: [a.path], bundle: true, minify: true, format: 'iife', write: false, legalComments: 'none' });
      return { contents: r.outputFiles[0].text, loader: 'text' };
    });
  },
};

// Лицензии сторонних библиотек, встроенных в файл (MIT/Apache требуют приложить текст лицензии):
// import LIC from 'virtual:licenses' → [{name, version, license, url, text}].
const BUNDLED = [['three', 'https://threejs.org'], ['fflate', 'https://github.com/101arrowz/fflate'], ['pdfjs-dist', 'https://mozilla.github.io/pdf.js/']];
const licenses = {
  name: 'licenses',
  setup(b) {
    b.onResolve({ filter: /^virtual:licenses$/ }, () => ({ path: 'licenses', namespace: 'lic' }));
    b.onLoad({ filter: /.*/, namespace: 'lic' }, () => ({
      loader: 'json',
      contents: JSON.stringify(BUNDLED.map(([n, url]) => {
        const pk = JSON.parse(readFileSync(`node_modules/${n}/package.json`, 'utf8'));
        return { name: n === 'pdfjs-dist' ? 'PDF.js' : n === 'three' ? 'three.js' : n, version: pk.version, license: pk.license, url, text: readFileSync(`node_modules/${n}/LICENSE`, 'utf8') };
      })),
    }));
  },
};

const res = await build({
  entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife',
  write: false, outdir: 'dist', loader: { '.css': 'css', '.md': 'text' }, legalComments: 'none', plugins: [workerAsText, workerBundle, licenses],
});
const js = res.outputFiles.find((f) => f.path.endsWith('.js')).text;
const css = res.outputFiles.find((f) => f.path.endsWith('.css')).text;
const html = readFileSync('src/index.html', 'utf8')
  .replace('<!--STYLE-->', () => `<style>${css}</style>`)
  .replace('<!--SCRIPT-->', () => `<script>${js.replace(/<\/script/gi, '<\\/script')}</script>`);
mkdirSync('dist', { recursive: true });
writeFileSync('dist/mebel.html', html);
console.log(`dist/mebel.html: ${(html.length / 1024).toFixed(0)} КБ`);
