// Собирает приложение в один файл dist/mebel.html, который открывается двойным щелчком, без сервера и интернета.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

// Рабочий поток pdf.js встраивается в файл как текст и запускается из Blob — интернет не нужен.
const workerAsText = {
  name: 'pdf-worker-text',
  setup(b) { b.onLoad({ filter: /pdf\.worker\.min\.js$/ }, (a) => ({ contents: readFileSync(a.path, 'utf8'), loader: 'text' })); },
};

const res = await build({
  entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife',
  write: false, outdir: 'dist', loader: { '.css': 'css' }, legalComments: 'none', plugins: [workerAsText],
});
const js = res.outputFiles.find((f) => f.path.endsWith('.js')).text;
const css = res.outputFiles.find((f) => f.path.endsWith('.css')).text;
const html = readFileSync('src/index.html', 'utf8')
  .replace('<!--STYLE-->', () => `<style>${css}</style>`)
  .replace('<!--SCRIPT-->', () => `<script>${js.replace(/<\/script/gi, '<\\/script')}</script>`);
mkdirSync('dist', { recursive: true });
writeFileSync('dist/mebel.html', html);
console.log(`dist/mebel.html: ${(html.length / 1024).toFixed(0)} КБ`);
