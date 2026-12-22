// Собирает приложение в один файл dist/mebel.html, который открывается двойным щелчком, без сервера и интернета.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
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
const BUNDLED = [['polygon-clipping', 'https://github.com/mfogel/polygon-clipping'], ['splaytree', 'https://github.com/w8r/splay-tree'], ['robust-predicates', 'https://github.com/mourner/robust-predicates'],
  ['three', 'https://threejs.org'], ['fflate', 'https://github.com/101arrowz/fflate'], ['pdfjs-dist', 'https://mozilla.github.io/pdf.js/'],
  ['@anthropic-ai/sdk', 'https://github.com/anthropics/anthropic-sdk-typescript'], ['@opentelemetry/api', 'https://github.com/open-telemetry/opentelemetry-js'],
  ['standardwebhooks', 'https://github.com/standard-webhooks/standard-webhooks'], ['@stablelib/base64', 'https://github.com/StableLib/stablelib'], ['fast-sha256', 'https://github.com/dchest/fast-sha256-js'],
  ['three-gpu-pathtracer', 'https://github.com/gkjohnson/three-gpu-pathtracer'], ['three-mesh-bvh', 'https://github.com/gkjohnson/three-mesh-bvh'], ['mp4-muxer', 'https://github.com/Vanilagy/mp4-muxer'],
  ['@fontsource-variable/inter', 'https://rsms.me/inter/'], ['@fontsource/ibm-plex-mono', 'https://github.com/IBM/plex']];
// текст лицензии: все файлы LICENSE*/NOTICE пакета; если их нет — стандартный текст MIT с автором из package.json
const MIT = (who) => `MIT License\n\nCopyright (c) ${who}\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.\n`;
function licText(n, pk) {
  const fs = readdirSync(`node_modules/${n}`).filter((f) => /^(licen[cs]e|notice)/i.test(f)).sort();
  if (fs.length) return fs.map((f) => readFileSync(`node_modules/${n}/${f}`, 'utf8')).join('\n\n');
  const a = pk.author; return MIT(typeof a === 'string' ? a : a?.name || `${n} authors`);
}
const licenses = {
  name: 'licenses',
  setup(b) {
    b.onResolve({ filter: /^virtual:licenses$/ }, () => ({ path: 'licenses', namespace: 'lic' }));
    b.onLoad({ filter: /.*/, namespace: 'lic' }, () => ({
      loader: 'json',
      contents: JSON.stringify(BUNDLED.map(([n, url]) => {
        const pk = JSON.parse(readFileSync(`node_modules/${n}/package.json`, 'utf8'));
        return { name: n === 'pdfjs-dist' ? 'PDF.js' : n === 'three' ? 'three.js' : n === '@fontsource-variable/inter' ? 'Inter (шрифт)' : n === '@fontsource/ibm-plex-mono' ? 'IBM Plex Mono (шрифт)' : n, version: pk.version, license: pk.license, url, text: licText(n, pk) };
      })),
    }));
  },
};

const res = await build({
  entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife',
  write: false, outdir: 'dist', loader: { '.css': 'css', '.md': 'text', '.py': 'text', '.woff2': 'dataurl' }, legalComments: 'none', plugins: [workerAsText, workerBundle, licenses],
});
const js = res.outputFiles.find((f) => f.path.endsWith('.js')).text;
const css = res.outputFiles.find((f) => f.path.endsWith('.css')).text;
const html = readFileSync('src/index.html', 'utf8')
  .replace('<!--STYLE-->', () => `<style>${css}</style>`)
  .replace('<!--SCRIPT-->', () => `<script>${js.replace(/<\/script/gi, '<\\/script')}</script>`);
mkdirSync('dist', { recursive: true });
writeFileSync('dist/mebel.html', html);
console.log(`dist/mebel.html: ${(html.length / 1024).toFixed(0)} КБ`);
