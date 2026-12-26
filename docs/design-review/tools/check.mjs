// Run only against a private fixture instance, before the capture begins.
import assert from 'node:assert/strict';
import { illustration } from './images.mjs';
import { STATES } from './states.mjs';

const origin = 'http://127.0.0.1:' + (process.env.API_PORT ?? 18560);
const read = async (path, status = 200, method = 'GET', body) => {
  const res = await fetch(origin + path, { method, body: JSON.stringify(body), redirect: 'error' });
  assert.equal(res.status, status, method + ' ' + path);
  return res.json();
};
const control = (session = 'out', data = 'normal', writes = 'ok') =>
  read('/__fixture?' + new URLSearchParams({ session, data, writes, scenario: '', history: 'on' }));
assert.equal(new Set(STATES.map((s) => s.id)).size, STATES.length);
for (const s of STATES) assert.ok(s.path.startsWith('/') && !s.path.includes('<'), s.id);
assert.equal(illustration('https://example.com/img'), illustration('https://example.com/img'));
try {
  await control();
  await read('/__fixture/reset');
  assert.equal((await read('/auth/me')).user, null);
  await read('/auth/me/feed', 401);
  await control('expired');
  assert.equal((await read('/auth/me')).user.role, 'reader');
  await read('/auth/me/feed', 401);
  await control('reader');
  await read('/auth/users', 403);
  const follow = { kind: 'tag', target: '範例', follow: true };
  await read('/auth/me/follows', 200, 'PUT', follow);
  assert.ok((await read('/auth/me/follows')).follows.some((f) => f.target === follow.target));
  await read('/auth/me/api-keys', 200, 'POST', { label: '測試' });
  await read('/auth/me/api-keys/1', 200, 'DELETE');
  assert.equal((await read('/auth/me/api-keys')).keys.length, 1);
  await control('reader', 'normal', 'fail');
  await read('/auth/me/follows', 500, 'PUT', follow);
  assert.ok(!(await read('/auth/me/follows')).follows.some((f) => f.target === follow.target));
  await control('admin');
  assert.equal((await read('/auth/me')).user.role, 'admin');
  assert.ok((await read('/auth/users')).users.every((u) => u.email.endsWith('@example.com')));
  await read('/auth/admin/reports/1', 200, 'PATCH', { status: 'accepted' });
  for (const mode of ['404', '429', '500']) {
    await control('out', mode);
    await read('/api/v1/events?limit=30', Number(mode));
  }
  await control('out', 'empty');
  assert.deepEqual((await read('/api/v1/events?limit=30')).events, []);
  await control();
  const graph = await read('/api/v1/similarity?hours=48&threshold=0.65');
  const refs = await read('/api/v1/similarity/evidence?hours=48&node=udn&direction=incoming&mode=citation');
  assert.equal(refs.total, graph.nodes.find((n) => n.id === 'udn').incoming);
  const news = await read('/api/v1/keywords/new?days=7&min=3&media=1');
  for (const row of news.keywords) {
    assert.equal(
      row.articleCount,
      Object.values(row.media).reduce((a, b) => a + b, 0),
    );
    assert.ok(row.peakCount <= row.articleCount && row.firstAt <= row.lastAt);
  }
  const writing = await read('/api/v1/writing?days=30');
  for (const key of ['articles', 'social']) {
    for (const rows of [writing.daily, writing.media])
      assert.equal(
        writing.totals[key],
        rows.reduce((n, r) => n + r[key], 0),
      );
  }
  const obs = await read('/api/v1/site-observation?days=28');
  assert.equal(obs.traffic.daily.length, 28);
  assert.equal(
    obs.traffic.views,
    obs.traffic.daily.reduce((n, r) => n + r.views, 0),
  );
  assert.deepEqual(await read('/__fixture/misses'), []);
  console.log('Inventory, sessions, edits, errors and aggregate counts checked');
} finally {
  await control();
  await read('/__fixture/reset');
}
