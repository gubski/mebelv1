// Простая разметка для правовых документов: # заголовки, абзацы, списки «- » и «1. », таблицы «| … |», **жирный**.
// Текст экранируется; ссылки вида https://… становятся ссылками.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const inline = (s) => esc(s)
  .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
  .replace(/https?:\/\/[^\s<)]*[^\s<).,;:]/g, (u) => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`);

export function mdToHtml(md, vars = {}) {
  const text = String(md).replace(/\{\{(\w+)\}\}/g, (_, k) => (vars[k] != null ? vars[k] : `{{${k}}}`));
  const out = [];
  let list = null, table = null, para = [];
  const flush = () => {
    if (para.length) { out.push(`<p>${inline(para.join(' '))}</p>`); para = []; }
    if (list) { out.push(`<${list.t}>${list.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${list.t}>`); list = null; }
    if (table) {
      const [head, ...rows] = table;
      out.push(`<table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
      table = null;
    }
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    let mm;
    if (!line) { flush(); continue; }
    if ((mm = line.match(/^(#{1,4})\s+(.*)$/))) { flush(); out.push(`<h${mm[1].length}>${inline(mm[2])}</h${mm[1].length}>`); continue; }
    if (line.startsWith('|')) {
      if (list || para.length) flush();
      const cells = line.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      if (cells.every((c) => /^:?-+:?$/.test(c))) continue; // строка-разделитель
      (table ||= []).push(cells);
      continue;
    }
    if ((mm = line.match(/^(-|\d+\.)\s+(.*)$/))) {
      const t = mm[1] === '-' ? 'ul' : 'ol';
      if (para.length || table || (list && list.t !== t)) flush();
      (list ||= { t, items: [] }).items.push(mm[2]);
      continue;
    }
    if (list || table) flush();
    para.push(line);
  }
  flush();
  return out.join('\n');
}
