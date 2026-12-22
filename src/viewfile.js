// «Файл для клиента»: один HTML с 3D-моделью внутри. Открывается в любом браузере без интернета и без программы.
// Ссылки нет: у программы нет своего сервера, файл отправляет сам пользователь (почта, мессенджер, свой сайт или диск).
import VIEWER from './viewer/viewer.js?worker';
import { lang } from './i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const json = (o) => JSON.stringify(o).replace(/</g, '\\u003c');
export const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode(...u8.subarray(i, i + 32768)); return btoa(s); };

// o: { title, size — строка габаритов или '', by — подпись мастерской или '', room, glb: ArrayBuffer }
export function viewHtml({ title, size = '', by = '', room = false, glb }, T, viewer = VIEWER) {
  return `<!DOCTYPE html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src blob: data:; connect-src blob: data:">
<style>*{box-sizing:border-box}html,body{height:100%;margin:0;overflow:hidden;background:#ECE6DD;color:#2E2A25;font:15px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
#v,#v canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none}
header{position:absolute;left:20px;top:18px;max-width:min(460px,calc(100% - 40px));pointer-events:none}h1{margin:0;font-size:22px;font-weight:600;letter-spacing:-.01em}header p{margin:4px 0 0;color:#6d655a}
#bar{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);display:flex;gap:4px;padding:5px;background:#FAF8F4;border-radius:14px;box-shadow:0 6px 24px rgba(60,48,30,.14);opacity:0}.ready #bar{opacity:1}
button{min-height:44px;padding:0 16px;border:0;border-radius:10px;background:none;color:inherit;font:inherit;cursor:pointer;white-space:nowrap}button:hover{background:#efe9df}button:focus-visible{outline:2px solid #5C7A67;outline-offset:1px}#open{background:#5C7A67;color:#fff}#open[hidden]{display:none}
footer{position:absolute;right:20px;top:20px;color:#6d655a;font-size:13px;text-align:right;white-space:pre-line}#load{position:absolute;inset:0;display:grid;place-items:center;color:#6d655a}.ready #load{display:none}
@media(max-width:600px){footer{top:auto;right:0;left:0;bottom:84px;text-align:center}#bar button{padding:0 11px}}@media print{#bar{display:none}}</style></head>
<body><div id="v"></div><div id="load">${esc(T.load)}</div><header><h1>${esc(title)}</h1>${size ? `<p>${esc(size)}</p>` : ''}</header>${by ? `<footer>${esc(by)}</footer>` : ''}
<div id="bar"><button id="open" aria-pressed="false">${esc(T.open)}</button><button data-v="iso">3D</button><button data-v="front">${esc(T.front)}</button><button data-v="side">${esc(T.side)}</button><button data-v="top">${esc(T.top)}</button></div>
<script type="application/json" id="d">${json({ room, t: { open: T.open, close: T.close, bad: T.bad } })}</script>
<script type="text/plain" id="g">${b64(new Uint8Array(glb))}</script>
<script>${viewer.replace(/<\/script/gi, '<\\/script')}</script></body></html>`;
}
