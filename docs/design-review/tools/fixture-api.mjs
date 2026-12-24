// Offline gateway, bound only to loopback. See README.md for scenario controls.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createServer, request as httpRequest } from 'node:http';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { accountData } from './accounts.mjs';
import { illustration, placeholder } from './images.mjs';
import { publicData } from './public.mjs';
import { eventEvidence, failure, variant } from './scenarios.mjs';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((pairs, arg, i, all) => {
    if (arg.startsWith('--')) pairs.push([arg.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true]);
    return pairs;
  }, []),
);
const SNAPSHOT = args.snapshot ?? join(process.env.TAG_HC_ROOT ?? join(homedir(), '.cache/tag-hc3'), 'snapshot');
const NEXT = new URL(args.next ?? 'http://127.0.0.1:' + (process.env.NEXT_PORT ?? 18562));
if (NEXT.hostname !== '127.0.0.1' || args.record) throw Error('Only local replay is supported');
const apiPort = Number(args['api-port'] ?? process.env.API_PORT ?? 18560);
const frontPort = Number(args['front-port'] ?? process.env.FRONT_PORT ?? 18561);
const indexFile = join(SNAPSHOT, 'index.json');
const index = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile, 'utf8')) : {};
const reader = existsSync(join(SNAPSHOT, 'reader.json')) ? JSON.parse(readFileSync(join(SNAPSHOT, 'reader.json'), 'utf8')) : {};
const state = { data: 'normal', session: 'out', writes: 'ok', history: 'on', scenario: '' };
const errors = [];
// snapshot-aliases.json: keys missing from the recording, answered from other recorded bodies (see its _note).
const aliasFile = new URL('./snapshot-aliases.json', import.meta.url);
let aliasMap;
const aliases = () =>
  (aliasMap ??= new Map(
    Object.entries(existsSync(aliasFile) ? JSON.parse(readFileSync(aliasFile, 'utf8')) : {})
      .filter(([key]) => key.startsWith('/'))
      .map(([key, rule]) => [keyOf(key), { ...rule, from: keyOf(rule.from), facetsFrom: rule.facetsFrom && keyOf(rule.facetsFrom) }]),
  ));
function fromAlias(key) {
  const rule = aliases().get(key);
  if (!rule || !index[rule.from]) return null;
  let body = JSON.parse(readFileSync(fileOf(rule.from), 'utf8'));
  if (rule.facetsFrom && index[rule.facetsFrom]) body.facets = JSON.parse(readFileSync(fileOf(rule.facetsFrom), 'utf8')).facets;
  // The recording covers 72 hours. A month must not report the same totals, so
  // these made-up totals grow with the window while the camp shares stay.
  if (rule.scale) {
    const up = (n) => Math.round(n * rule.scale);
    const { camps, media } = body.facets;
    for (const camp of Object.keys(camps)) camps[camp] = up(camps[camp]);
    body.facets.total = Object.values(camps).reduce((a, b) => a + b, 0);
    for (const m of media) m.count = up(m.count);
  }
  // An article search with no match: no rows, no cursor, every facet zero.
  if (rule.empty)
    body = { ...body, count: 0, articles: [], nextCursor: null, facets: { total: 0, camps: { blue: 0, green: 0, other: 0 }, media: [] } };
  return { status: 200, type: 'application/json', body: Buffer.from(JSON.stringify(body)) };
}
const counts = new Map();
const misses = new Set();
const KEEP_IN_EMPTY = /^\/api\/v1\/(media|categories|tag-avatars|tag-visuals|tags\/[^/]+\/(visual|avatar|person))$/;

const keyOf = (url) => {
  const u = new URL(url, 'http://x');
  const params = [...u.searchParams].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  // Next's own cache-busting and the capture's tracking params never reach the API key.
  const q = new URLSearchParams(params.filter(([k]) => k !== '_rsc')).toString();
  return u.pathname.replace(/\/$/, '') + (q ? `?${q}` : '');
};
const fileOf = (key) => join(SNAPSHOT, 'bodies', createHash('sha256').update(key).digest('hex').slice(0, 24));

const data = new Map(
  Object.entries(index)
    .filter(([, meta]) => meta.type.includes('json'))
    .map(([key]) => [decodeURIComponent(key), JSON.parse(readFileSync(fileOf(key)))]),
);
for (const [key, meta] of Object.entries(index)) if (!meta.type.includes('json')) data.set(decodeURIComponent(key), null);
// Recorded before the API named events by their thread: the same threads were recorded with their keywords elsewhere.
const threadTags = new Map([...data.values()].flatMap((d) => d?.threads ?? []).map((t) => [String(t.id), t.majorTags]));
for (const [key, body] of data)
  if (key.startsWith('/api/v1/events?')) for (const e of body?.events ?? []) e.threadTags = threadTags.get(e.relatedEventPk) ?? null;
  else if (key.endsWith('/related')) for (const e of body?.events ?? []) e.majorTags ??= threadTags.get(String(e.id)) ?? e.sharedTags;
const catalog = publicData(data);
let accounts = accountData(data, reader, catalog, state);
function emptied(value, key) {
  if (Array.isArray(value)) return [];
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (typeof v === 'number' && /count|total|articles|media$|matched/i.test(k)) out[k] = 0;
      else if (v && typeof v === 'object' && !Array.isArray(v) && /^(media|byMedia|counts|outlets|series)$/.test(k)) out[k] = {};
      else out[k] = emptied(v, key);
    }
    return out;
  }
  return value;
}

const send = (res, status, body, type = 'application/json') => {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

async function apiRoute(req, res) {
  const key = keyOf(req.url);
  counts.set(key, (counts.get(key) ?? 0) + 1);
  const url = new URL(key, 'http://x');
  const path = decodeURIComponent(url.pathname),
    p = Object.fromEntries(url.searchParams);
  const auth = path.startsWith('/auth/'),
    write = req.method !== 'GET';
  const log = errors;
  res.on('finish', () => {
    if (res.statusCode >= 400) log.push({ key, status: res.statusCode, method: req.method });
  });
  const scenario = state.scenario;
  if (path === '/auth/google' || path === '/auth/google/callback') {
    res.writeHead(303, { location: '/login/?error=cancelled' });
    return res.end();
  }
  if (path === '/auth/logout' && write && state.writes !== 'fail') {
    state.session = 'out';
    accounts = accountData(data, reader, catalog, state);
    res.writeHead(303, { location: '/' });
    return res.end();
  }
  const code = failure(scenario, path, req.socket.localPort === frontPort, p);
  if (code) return send(res, code, { error: 'HTTP ' + code });
  if (path.startsWith('/event-evidence/')) return send(res, 200, eventEvidence(catalog, scenario));
  if (scenario === 'article-report-error' && write && path.endsWith('/reports')) return send(res, 409, { error: '每天最多回報 10 次' });
  // The editor reads the lookup result once, when the details arrive.
  if (['admin-media-editor', 'admin-media-refetch'].includes(scenario) && path === '/auth/admin/media/udn')
    await new Promise((resolve) => setTimeout(resolve, 160));
  if (scenario === 'admin-media-refetch' && path.endsWith('/refetch')) await new Promise((resolve) => setTimeout(resolve, 1500));
  if (auth && path !== '/auth/me') {
    if (state.session === 'expired' || (state.session === 'out' && !path.endsWith('/relations/candidates')))
      return send(res, 401, { error: 'sign in first' });
    if (/^\/auth\/(admin|users)/.test(path) && state.session !== 'admin') return send(res, 403, { error: '只開放給管理員' });
  }
  if (/^\/auth\/pictures\/[^/]+\/candidates\/\d+$/.test(path)) return send(res, 200, illustration(path) ?? placeholder, 'image/svg+xml');
  if (write && state.writes === 'fail') return send(res, 500, { error: '暫時無法儲存，請稍後再試。' });
  if (path !== '/auth/me' && !/\/(avatar|visual-image)$/.test(path)) {
    const status = { error: 500, 500: 500, 404: 404, 429: 429 }[state.data];
    if (status)
      return send(res, status, {
        error: status === 429 ? '請求過於頻繁，請稍後再試。' : status === 404 ? '找不到資料' : 'Internal Server Error',
      });
    // Let the parallel ranking notes finish. Delaying them too makes the
    // first HTML arrive only after the page's own six-second timeout.
    if (state.data === 'slow' || (state.data === 'loading' && (scenario !== 'ranking-loading' || path === '/api/v1/categories')))
      await new Promise((resolve) => setTimeout(resolve, 25000));
  }
  if (write && !auth && path !== '/api/v1/reader-presence') return send(res, 405, { error: 'unsupported method' });
  let json;
  if (auth) {
    let text = '';
    for await (const chunk of req) text += chunk;
    json = accounts(path, p, req.method, text ? JSON.parse(text) : {});
  } else {
    const entry = index[key];
    if (entry && !entry.type.includes('json')) return send(res, entry.status, readFileSync(fileOf(key)), entry.type);
    if (/\/(avatar|visual-image)$/.test(path)) {
      const alternate = Object.keys(index).find((k) => decodeURIComponent(k.split('?')[0]) === path && k.includes('layer=color'));
      if (alternate) return send(res, 200, readFileSync(fileOf(alternate)), index[alternate].type);
      return send(res, 200, placeholder, 'image/svg+xml');
    }
    if (path === '/api/v1/reader-presence') json = { windowSeconds: 90, activeReaders: 4 };
    else json = data.get(decodeURIComponent(key));
    // Two windows of a tag's hourly history were recorded. The older one is where this history
    // starts: say so, as the server does, instead of answering further requests with another window.
    if (json && /\/tags\/[^/]+\/series$/.test(path) && p.until) json = { ...json, hasMore: false };
    if (json === undefined) {
      const alias = fromAlias(key);
      json = alias ? JSON.parse(alias.body) : catalog.projection(path, p);
    }
  }
  if (json === undefined) {
    misses.add(key);
    return send(res, 404, { error: 'missing fixture', key });
  }
  if (state.data === 'empty' && !KEEP_IN_EMPTY.test(path) && !['/auth/me', '/auth/me/prefs'].includes(path)) json = emptied(json);
  return send(res, index[key]?.status ?? 200, variant(scenario, path, asServed(path, json)));
}
// Two answers differ between the checkouts under review. Page titles come from
// that checkout's own code; an extra `url` is ignored by pages that do not know it.
const { fallbackTitle } = process.env.UI_PROXY
  ? await import(new URL('./v1/site-observation.ts', pathToFileURL(process.env.UI_PROXY)).href)
  : {};
const { personGroups, SEED_GROUPS } = process.env.UI_PROXY
  ? await import(new URL('./tag-groups/rules.ts', pathToFileURL(process.env.UI_PROXY)).href)
  : {};
const links = new Map(catalog.all.map((a) => [a.id, a.url]));
function asServed(path, json) {
  if (path === '/api/v1/site-observation' && fallbackTitle) {
    const headline = (id) => {
      const found = data.get(`/api/v1/events/threads/${id}`);
      return found?.hours?.flatMap((h) => h.news ?? []).find((n) => n.title)?.title ?? found?.thread.majorTags.slice(0, 3).join('、');
    };
    const name = (row) => {
      const id = Number(/^\/eve\/(\d+)\/$/.exec(row.path)?.[1]);
      if (!id || !/^事件 #/.test(row.title)) return row;
      return { ...row, title: fallbackTitle(row.path, new Map(), new Map([[id, headline(id)]])) };
    };
    return { ...json, content: json.content?.map(name), pages: json.pages?.map(name) };
  }
  // The daily job files people by these rules and drops what no longer applies.
  const facts = /^\/api\/v1\/tags\/[^/]+\/(groups|relations)$/.test(path) && data.get(path.replace(/[^/]+$/, 'person'))?.person?.facts;
  if (facts && personGroups) {
    const filed = personGroups(facts).map((pick) => SEED_GROUPS.find((g) => g.id === pick.groupId));
    if (json.groups?.some((g) => g.source === 'person'))
      return {
        ...json,
        groups: [
          ...filed.map(({ id, label, kind }) => ({ id, label, kind, parentId: null, source: 'person' })),
          ...json.groups.filter((g) => g.source !== 'person'),
        ],
      };
    const rule = json.relations?.find((r) => r.source === 'rule' && r.sourceDetail === 'person');
    if (rule)
      return {
        ...json,
        relations: [
          ...filed.map(({ id, label }) => ({
            ...rule,
            id: rule.id.replace(/\d+$/, id),
            target: { id: `group:${id}`, label, href: `/group/${id}/` },
          })),
          ...json.relations.filter((r) => r.sourceDetail !== 'person'),
        ],
      };
  }
  if (/\/articles\/\d+\/related$/.test(path)) {
    const link = (a) => ({ url: links.get(a.id) ?? `https://example.com/news/${a.id}`, ...a });
    return { ...json, sameMedia: json.sameMedia?.map(link), otherMedia: json.otherMedia?.map(link) };
  }
  return json;
}
function control(req, res) {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/__fixture') {
    for (const k of Object.keys(state)) if (u.searchParams.has(k)) state[k] = u.searchParams.get(k);
    accounts = accountData(data, reader, catalog, state);
    return send(res, 200, state);
  }
  if (u.pathname === '/__fixture/stats') return send(res, 200, { state, errors, counts: Object.fromEntries(counts) });
  if (u.pathname === '/__fixture/misses') return send(res, 200, [...misses]);
  if (u.pathname === '/__fixture/reset') {
    errors.length = 0;
    counts.clear();
    misses.clear();
    return send(res, 200, { ok: true });
  }
  return false;
}

createServer((req, res) => {
  if (req.url.startsWith('/__fixture')) return control(req, res);
  apiRoute(req, res).catch((e) => send(res, 500, { error: String(e) }));
}).listen(apiPort, '127.0.0.1');

// What the checkout under review answers when its page server is gone: its own
// gateway code (UI_PROXY, set by run.sh), with an upstream that always fails.
async function gatewayDown(req, res) {
  const { createUiProxy } = await import(pathToFileURL(process.env.UI_PROXY).href);
  const reply = {
    status: 200,
    headers: {},
    code(status) {
      this.status = status;
      return this;
    },
    header(name, value) {
      this.headers[name] = value;
      return this;
    },
    type(value) {
      return this.header('content-type', value);
    },
    send(body) {
      res.writeHead(this.status, this.headers).end(body);
      return this;
    },
  };
  const down = () => Promise.reject(Error('page server down'));
  await createUiProxy('http://127.0.0.1:9', { request: down })({ raw: req, method: req.method, headers: req.headers, log: { warn() {} } }, reply);
}

createServer((req, res) => {
  const path = req.url.split('?')[0];
  if (path.startsWith('/__fixture')) return control(req, res);
  if (/^\/_next\/image\/?$/.test(path)) {
    const src = new URL(req.url, 'http://x').searchParams.get('url');
    if (src && !/^\/[^/]/.test(src)) {
      const body = illustration(src);
      return send(res, body ? 200 : 404, body ?? '', 'image/svg+xml');
    }
  }
  if (path === '/' && state.scenario === 'gateway-down')
    return gatewayDown(req, res).catch((e) => send(res, 500, { error: String(e) }));
  if (path === '/' && state.scenario === 'gateway-limited')
    return send(res, 429, { statusCode: 429, error: 'Too Many Requests', message: 'Rate limit exceeded, retry in 1 minute' });
  // /api/v1/... and /auth/... as the gateway routes them; Next's own pages
  // under /api/ (/api/ and /api/status/, with the trailing slash) stay with Next.
  if (
    path.startsWith('/event-evidence/') ||
    path === '/api/v1' ||
    path.startsWith('/auth/') ||
    /^\/api\/v1\/./.test(path) ||
    path === '/api/status'
  ) {
    return apiRoute(req, res).catch((e) => send(res, 500, { error: String(e) }));
  }
  const upstream = httpRequest(
    {
      host: NEXT.hostname,
      port: NEXT.port,
      method: req.method,
      path: req.url,
      headers: { ...req.headers, host: `${NEXT.hostname}:${NEXT.port}` },
    },
    (answer) => {
      res.writeHead(answer.statusCode ?? 502, answer.headers);
      answer.pipe(res);
    },
  );
  upstream.on('error', (e) => send(res, 502, { error: String(e) }));
  req.pipe(upstream);
}).listen(frontPort, '127.0.0.1');

console.log('Local fixture ports', apiPort, frontPort, 'keys', Object.keys(index).length);
