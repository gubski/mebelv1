// Копирует собранное приложение (dist/mebel.html) внутрь настольной версии.
const fs = require('fs'), path = require('path');
const src = path.join(__dirname, '..', 'dist', 'mebel.html');
if (!fs.existsSync(src)) { console.error('Нет dist/mebel.html — сначала выполните npm run build в корне.'); process.exit(1); }
fs.mkdirSync(path.join(__dirname, 'app'), { recursive: true });
fs.copyFileSync(src, path.join(__dirname, 'app', 'index.html'));
console.log('app/index.html готов');
