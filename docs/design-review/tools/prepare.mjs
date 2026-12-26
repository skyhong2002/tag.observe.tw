// Offline only. Never copy the source manifest, misses or surplus bodies to the review set.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { registerApiMeta } from '../../../app/src/v1/openapi.ts';

const root = process.env.TAG_HC_ROOT ?? join(homedir(), '.cache/tag-hc3');
const raw = join(root, 'snapshot-raw');
const clean = join(root, 'snapshot');
const read = (file) => JSON.parse(readFileSync(join(raw, file)));
const write = (file, obj) => {
  const target = join(clean, file),
    temp = target + '.' + process.pid;
  writeFileSync(temp, Buffer.isBuffer(obj) ? obj : JSON.stringify(obj));
  renameSync(temp, target);
};
const file = (key) => 'bodies/' + createHash('sha256').update(key).digest('hex').slice(0, 24);
// Names of private people found in one recording never go in the repository:
// `incidents` (a regex), `foreign` (given names, a|b) and `contextual` (bylines
// that are also ordinary words) live next to the recording.
const rules = JSON.parse(readFileSync(join(root, 'private/scrub-rules.json')));
const index = read('index.json');
const docs = new Map();
for (const [key, meta] of Object.entries(index)) if (meta.type.includes('json')) docs.set(key, read(file(key)));
const reader = read('reader.json');
const person = reader.follows.follows.find((f) => f.kind === 'journalist').target;
// Use the actual public schema and examples, without starting Fastify or connecting to its services.
registerApiMeta({
  route() {},
  get(path, handler) {
    if (!['/api/v1', '/api/v1/openapi.json'].includes(path)) return;
    docs.set(path, handler);
    index[path] = { type: 'application/json', status: 200 };
  },
});
for (const [key, fn] of docs)
  if (typeof fn === 'function') {
    const reply = { header: () => reply, type: () => reply };
    const result = await fn({}, reply);
    docs.set(key, typeof result === 'string' ? JSON.parse(result) : result);
  }
const names = new Set([person]);
const credits = new Set();
const outlets = new Set(Object.values(docs.get('/api/v1/media').media ?? docs.get('/api/v1/media')).map((m) => m.title));
const prose = [];
function collect(obj, field) {
  if (Array.isArray(obj)) {
    for (const item of obj) collect(item, field);
    return;
  }
  if (typeof obj === 'string') {
    if (['authors', 'byline', 'coauthors', 'sharedAuthors'].includes(field)) credits.add(obj);
    if (['title', 'body', 'description', 'summary', 'hunks', 'evidence'].includes(field)) prose.push(obj);
  } else if (obj && typeof obj === 'object') {
    if (field === 'journalists' && obj.name) names.add(obj.name);
    for (const [k, v] of Object.entries(obj)) collect(v, k);
  }
}
for (const doc of docs.values()) collect(doc);
const org =
  /新聞|編輯中心|編輯部|編輯室|報導|通訊社|政府|常春月刊|網$|頭條$|傳媒$|民生電子報|健康$|外交部|行政院|衛福部|媒體|電視公司|週刊|周刊王|CTWANT|品觀點|聯合數位文創|中央社|大成報|書店|報社|聯合報數位版|台灣醒報|台灣好報|勁報|軍聞社|民眾網|火報|今傳媒|網路溫度計|上報|花花日報|經濟日報|^CNN\.co\.jp$/;
for (const credit of credits) {
  if (outlets.has(credit)) continue;
  const parts = credit
    .replace(/^(?:聯合報|聯合新聞網)／\s*|本報記者|實習編輯 | 報導$|／惠州報導| 東京$|整理$|外電$|嘉義$/g, '')
    .split('、');
  for (const n of parts) if (n && !org.test(n)) names.add(n);
}
// Credits that were only embedded in copy, plus named private parties in this recording's incident reports.
const incidents = new Set();
for (const text of prose) {
  for (const m of text.matchAll(
    /(?:記者|編譯|編輯：|商傳媒｜|聯絡：|圖／|爆料網／)\s*([\p{Script=Han}]{2,3}(?:、[\p{Script=Han}]{3})*)(?=[／╱/∕）]|攝|報導|(?:台北|新北|臺北|嘉義縣?|台中|南投|外電|嘉縣|華盛頓)(?:報導|\d)| 學輔|$)/gu,
  ))
    for (const n of m[1].split('、')) if (!/爆料網|資料照|美聯社|達志|示意圖|報新聞|北榮|編輯部|翻攝|部記者/.test(n)) names.add(n);
  // The recording sometimes truncates a name to two characters plus an ellipsis.
  for (const m of text.matchAll(new RegExp(rules.incidents, 'gu')))
    incidents.add(m[1] ?? m[0]);
  for (const m of text.matchAll(
    new RegExp(
      String.raw`(?:連線記者|記者／?|文／|作者：|醫生、|攝／|作家|專欄作者)\s*([\p{Script=Han}]{2,4}(?:、[\p{Script=Han}]{3})*)(?=。|！|來告訴我們|深圳|也自稱|臺北市長|\s+\/| 台中報導|最近多項|提供）|醫生、| 化療|\(臺北市|博士 | 衛生福利| 　出版社|表示，蔣|（(?:${rules.foreign}))`,
      'gu',
    ),
  )) {
    for (const n of m[1].split('、')) if (!/報導|採訪|指出|表示|攝影|中心|工作者|提問|朋友|撰稿|整理|採寫/.test(n)) names.add(n);
  }
  for (const m of text.matchAll(new RegExp(String.raw`(?:記者|專欄作者)[\p{Script=Han}]{2,3}（((?:${rules.foreign}) [\w.]+)(?=）|\.\.\.|$)`, 'gu')))
    names.add(m[1]);
}
for (const n of incidents) names.add(n);
const contextual = new Set(rules.contextual);
const syllables =
  '星河霧風嶼松雲泉竹柳月海澄弦夏冬雨虹雪峰湖樹岩天光杉山川晨墨青禾潮舟沙霞林宇帆川碧虹嵐原露溪夢琴玉城蘭晨悠紋羽茗葵萍菱楓汐杏桐雅夜然冠里棋辰航紫柔';
const chars = [...new Set(syllables)];
const mapping = new Map();
const listed = [...names].sort();
for (const text of prose)
  for (const match of text.matchAll(/攝／([\p{Script=Han}]{3}) 記者／/gu)) {
    if (!names.has(match[1])) listed.push(match[1]);
    names.add(match[1]);
  }
// Supplementary credits found in the recorded headlines. Append them so
// discovering another name does not renumber the whole directory.
for (const text of prose)
  for (const match of text.matchAll(/攝影([\p{Script=Han}]{3})給滿分|客座編輯([A-Z][a-z]+ [A-Z][a-z]+)專訪/gu)) {
    const name = match[1] ?? match[2];
    if (!names.has(name)) listed.push(name);
    names.add(name);
  }
let serial = 0;
for (const [i, n] of listed.entries()) {
  let alias;
  do {
    const j = serial++;
    alias =
      n === person
        ? '虛星舟'
        : /^[a-z]/i.test(n)
          ? 'Fable ' + String(i + 1).padStart(4, '0')
          : '幻' + chars[Math.floor(j / chars.length)] + chars[j % chars.length];
  } while ([...names].some((original) => alias.includes(original)));
  mapping.set(n, alias);
}
const escapePattern = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const pattern = new RegExp(
  [...names]
    .filter((n) => !contextual.has(n))
    .sort((a, b) => b.length - a.length)
    .map((n) =>
      n === 'Claire'
        ? '(?<!Marie )(?<![a-zA-Z])Claire(?![a-zA-Z])'
        : /^[a-z]+$/i.test(n)
          ? '(?<![a-zA-Z])' + escapePattern(n) + '(?![a-zA-Z])'
          : escapePattern(n),
    )
    .join('|'),
  'gu',
);
const count = new Map();
let emails = 0,
  phones = 0;
function sub(n) {
  count.set(n, 1 + (count.get(n) ?? 0));
  return mapping.get(n);
}
function redact(s) {
  if (mapping.has(s) && !contextual.has(s)) return sub(s);
  return s
    .replace(pattern, sub)
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, () => {
      emails++;
      return 'contact@example.com';
    })
    .replace(/(?<![\w=.-])(?:\+886[- ]?|0)(?:9\d{2}[- ]?\d{3}[- ]?\d{3}|[2-8]\d?[- ]\d{3,4}[- ]?\d{4})(?![\w-])/g, () => {
      phones++;
      return '02-0000-0000';
    });
}
function cleanString(s) {
  const normalized = redact(s);
  return normalized.replace(/(?:%[\da-f]{2})+/gi, (part) => {
    try {
      const value = decodeURIComponent(part);
      const replacement = redact(value);
      return value === replacement ? part : encodeURIComponent(replacement);
    } catch {
      return part;
    }
  });
}
function transform(v, field = '') {
  if (typeof v === 'string') {
    if (contextual.has(v) && mapping.has(v) && ['authors', 'byline', 'coauthors', 'sharedAuthors', 'name', 'target'].includes(field))
      return sub(v);
    return cleanString(v);
  }
  if (Array.isArray(v)) return v.map((item) => transform(item, field));
  if (!v || typeof v !== 'object') return v;
  return Object.fromEntries(Object.entries(v).map(([key, item]) => [cleanString(key), transform(item, key)]));
}
mkdirSync(join(clean, 'bodies'), { recursive: true });
const manifest = {};
const checked = [];
for (const [key, meta] of Object.entries(index)) {
  const id = cleanString(key);
  manifest[id] = meta;
  const doc = docs.has(key) ? transform(docs.get(key)) : readFileSync(join(raw, file(key)));
  write(file(id), doc);
  if (!Buffer.isBuffer(doc)) checked.push(JSON.stringify(doc));
}
const account = transform(reader);
write('reader.json', account);
write('index.json', manifest);
write('meta.json', read('meta.json'));
checked.push(JSON.stringify(manifest), JSON.stringify(account));
const remaining = new Set();
for (const s of checked) {
  for (const m of s
    .replace(/(?:%[\da-f]{2})+/gi, (p) => {
      try {
        return decodeURIComponent(p);
      } catch {
        return p;
      }
    })
    .matchAll(pattern))
    remaining.add(m[0]);
}
// Also check bare credits separately, including ambiguous words preserved in running text.
const originals = new Set([...names]);
credits.clear();
names.clear();
for (const text of checked) collect(JSON.parse(text));
const residualCredits = [
  ...names,
  ...credits,
  ...account.follows.follows.filter((f) => f.kind === 'journalist').map((f) => f.target),
].filter((n) => originals.has(n));
for (const credit of residualCredits) remaining.add(credit);
const cleanMedia = JSON.parse(readFileSync(join(clean, file('/api/v1/media'))));
for (const [key, m] of Object.entries(docs.get('/api/v1/media')))
  if (cleanMedia[key].title !== m.title) throw Error('Outlet label changed: ' + key);
const report = {
  directoryChecked: docs.get('/api/v1/journalists?hours=48&limit=3000&threshold=0.65').journalists.length,
  residualCredits: residualCredits.length,
  recorded: Object.keys(index).length - 2,
  personalNames: count.size,
  privateParties: incidents.size,
  replacements: [...count.values()].reduce((a, b) => a + b, 0),
  emails,
  phones,
  remaining: remaining.size,
};
write('report.json', report);
console.log(report);
if (remaining.size) throw Error('Residual names detected. Review the snapshot before capture.');
