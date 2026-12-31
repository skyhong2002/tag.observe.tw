// Standalone review sheet. The site ships only media-colors.json.
import { mkdir, writeFile } from 'node:fs/promises';
import { getPalette } from 'colorthief';
import sharp from 'sharp';
import catalog from '../app/data/media-catalog.json' with { type: 'json' };
import overrides from '../app/data/media-color-overrides.json' with { type: 'json' };
import names from '../app/data/media-names.json' with { type: 'json' };
import colors from '../web/src/lib/media-colors.json' with { type: 'json' };
import { contrast } from './gen-media-colors.ts';

const escapeHtml = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function sample(color: string, background: string) {
  const ratio = contrast(color, background).toFixed(2);
  return `<div class="sample" style="background:${background}">
    <svg width="80" height="24" aria-hidden="true"><path d="M0 18L17 9L33 14L55 5L80 12" stroke="${color}" stroke-width="2.5" fill="none"/></svg>
    <code>${color}</code><small>${ratio}∶1</small></div>`;
}

const reviews = new Map(Object.entries(overrides));
const outlets = new Map(Object.entries(names.media));
const rows: string[] = [];
const paletteById = new Map(Object.entries(colors));
for (const id of new Set([...catalog.categories.news, ...paletteById.keys()])) {
  const pair = paletteById.get(id);
  if (!pair) continue;
  const [light, dark] = pair;
  const file = `web/public/favicons/${id}.png`;
  const logo = await sharp(file).resize(64, 64).png().toBuffer();
  const palette = await getPalette(file, { colorCount: 6, quality: 1 });
  const candidates = (palette ?? [])
    .filter((c) => c.population > 0)
    .sort((a, b) => b.population - a.population)
    .map((c) => `<button aria-label="${c.hex()}" title="${c.hex()}" style="background:${c.hex()}"></button>`)
    .join('');
  const choice = reviews.get(id);
  const kind = choice ? '人工校色' : light === '#52525b' && dark === '#d4d4d8' ? '中性備援' : '自動取色';
  const note = choice ? `<p><code>${escapeHtml(choice.color)}</code> · ${escapeHtml(choice.reason)}</p>` : '';
  rows.push(`<article data-kind="${kind}">
    <header><img width="36" height="36" alt="" src="data:image/png;base64,${logo.toString('base64')}">
    <div><b>${escapeHtml(outlets.get(id)?.name ?? id)}</b><br><code>${escapeHtml(id)}</code></div><small>${kind}</small></header>
    <section>${sample(light, '#ffffff')}${sample(dark, '#0a0a0a')}</section>
    <footer><code>Color Thief</code>${candidates}</footer>${note}</article>`);
}

await mkdir('artifacts', { recursive: true });
await writeFile(
  'artifacts/media-colors.html',
  `<!doctype html>
<html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>媒體品牌色表 · 新文易數</title>
<style>
*{box-sizing:border-box}body{max-width:1260px;margin:auto;padding:20px;color:#20232a;background:#f5f5f4;font:15px/1.5 system-ui,sans-serif}
h1{font-size:26px;margin:0}p,footer,small,header code,output{color:#585e68}p{margin:6px 0 0}
nav,header,footer{display:flex;align-items:center;gap:10px}
nav{position:sticky;top:0;padding:16px 0;background:#f5f5f4;flex-wrap:wrap}
input,select{font:inherit;padding:7px 10px;border:1px solid #bbb;border-radius:6px;background:white;color:inherit}input{width:min(55%,320px)}
main{display:grid;gap:14px;grid-template-columns:repeat(auto-fill,minmax(min(345px,100%),1fr))}
article{border:1px solid #ddd;border-radius:12px;padding:16px;background:white}
header div{min-width:0;overflow-wrap:anywhere}header small{margin-left:auto;white-space:nowrap}
section{display:flex;border:1px solid #ddd;border-radius:7px;overflow:hidden;margin:14px 0}
.sample{width:50%;text-align:center;padding:10px 0}.sample:last-child,.sample:last-child small{color:white}
svg{display:block;margin:0 auto 6px}.sample small{margin-left:6px;font-size:12px}
footer,article p{font-size:13px}footer{gap:5px;flex-wrap:wrap}footer code{width:86px}
button{width:24px;height:24px;border:1px solid #0002;border-radius:50%;cursor:pointer}button:focus{outline:2px solid #444;outline-offset:1px}
</style>
<h1>媒體品牌色表</h1>
<p>左為淺色背景，右為深色背景。數字是線條和背景的對比值。下方圓點是 Color Thief 取出的候選色，按一下可查看色碼。</p>
<p>色碼用於新文易數的趨勢圖，僅供辨識媒體。各標誌權利歸原權利人。</p>
<nav><input type="search" aria-label="搜尋媒體" placeholder="搜尋媒體名稱或代碼">
<select aria-label="取色方式"><option value="">所有方式</option><option>人工校色</option><option>自動取色</option><option>中性備援</option></select>
<output>${rows.length} 家</output></nav>
<main>${rows.join('\n')}</main>
<script>
const input = document.querySelector('input'), select = document.querySelector('select');
function filter() {
  const query = input.value.trim().toLowerCase();
  let count = 0;
  for (const row of document.querySelectorAll('article')) {
    row.hidden = (select.value && row.dataset.kind !== select.value) || !row.querySelector('header').textContent.toLowerCase().includes(query);
    if (!row.hidden) count++;
  }
  document.querySelector('output').textContent = count + ' 家';
}
input.oninput = select.onchange = filter;
document.addEventListener('click', ({target}) => {
  if (target.matches('footer button')) target.parentElement.querySelector('code').textContent = target.title;
});
</script></html>`,
);
