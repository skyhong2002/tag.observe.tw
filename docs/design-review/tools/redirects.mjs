// Next can send a status and Location or a streamed HTML redirect.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const front = 'http://127.0.0.1:' + (process.env.FRONT_PORT ?? 18561);
const cases = [
  ['/demo/?q=demo&ignore=1', '/?q=demo'],
  ['/demo/compare/?event=4128', '/eve/4128/'],
  ['/readers/?ignore=1', '/observe/#readers'],
  ['/event/archive/?day=2026-11-12&ignore=1', '/event/?day=2026-11-12'],
  ['/cat/blue/?ignore=1', '/ranking/?category=blue'],
  ['/media/crawlers/?q=demo', '/crawlers/?q=demo'],
  ['/media/sources/?q=demo', '/media/traffic/?q=demo'],
  ['/media/udn/articles/?hours=48&q=demo&ignore=1', '/media/udn/?hours=48&q=demo'],
  ['/similarity/daily/?hours=48', '/similarity/reposts/?hours=48'],
  ...['avatars', 'tag-visuals', 'tag-groups', 'writing'].map((path, i) => [
    '/admin/' + path + '/?tag=sample&view=demo',
    '/admin/tags/?view=' + ['pictures', 'pictures', 'groups', 'relations'][i] + '&tag=sample',
  ]),
];
const results = [];
for (const [path, expected] of cases) {
  const res = await fetch(front + path, { redirect: 'manual', signal: AbortSignal.timeout(10000) });
  const html = await res.text();
  const target = res.headers.get('location') ?? html.match(/NEXT_REDIRECT;replace;([^;]+);/)?.[1] ?? null;
  results.push({ path, status: res.status, expected, target, ok: target === expected });
}
writeFileSync(join(process.argv[2], 'redirects.json'), JSON.stringify(results, null, 2));
console.log(results.filter((r) => r.ok).length, 'of', cases.length, 'redirects matched');
