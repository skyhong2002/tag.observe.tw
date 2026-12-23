import { once } from 'node:events';
import { createServer } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { legacyRoute } from '../src/legacy-redirects.js';
import { edgeCacheControl, uiTarget } from '../src/ui-proxy.js';

describe('edgeCacheControl', () => {
  it('caps ISR pages for shared caches and leaves everything else alone', () => {
    const edge = 'public, max-age=0, s-maxage=60, stale-while-revalidate=300';
    expect(edgeCacheControl(200, 's-maxage=120, stale-while-revalidate=31535880')).toBe(edge);
    expect(edgeCacheControl(404, 's-maxage=120, stale-while-revalidate=31535880')).toBe('s-maxage=120, stale-while-revalidate=31535880');
    const dynamic = 'private, no-cache, no-store, max-age=0, must-revalidate';
    expect(edgeCacheControl(200, dynamic)).toBe(dynamic);
    expect(edgeCacheControl(200, 'public, max-age=31536000, immutable')).toBe('public, max-age=31536000, immutable');
    expect(edgeCacheControl(200, undefined)).toBeUndefined();
  });
});

describe('legacyRoute', () => {
  it('maps old tag.analysis.tw URL shapes onto new pages', () => {
    const cases: Array<[string, string]> = [
      ['/index.php', '/'],
      ['/index.php?type=3c', '/ranking/?category=3c'],
      ['/tag.php?tag=%E5%B7%9D%E6%99%AE', '/tag/%E5%B7%9D%E6%99%AE/'],
      ['/tag/%E5%B7%9D%E6%99%AE/news/', '/tag/%E5%B7%9D%E6%99%AE/'],
      ['/tag/%E5%B7%9D%E6%99%AE/add/2026-01-01/', '/tag/%E5%B7%9D%E6%99%AE/'],
      ['/cat/news/tag/abc/series/', '/tag/abc/'],
      ['/cat/news/event/2026-01-01/08/', '/event/?at=2026-01-01T00%3A00%3A00.000Z'],
      ['/event/2026-09-28/', '/event/archive/?day=2026-09-28'],
      ['/cat/3c/chart/', '/ranking/?category=3c'],
      ['/event.php?limit=10', '/event/'],
      ['/event/2026-09-28/08/', '/event/?at=2026-09-28T00%3A00%3A00.000Z'],
      ['/event/whatever/', '/event/'],
      ['/eve.php?eve=3', '/event/'],
      ['/events/x', '/event/'],
      ['/topic/media.php?media=cna', '/topic/cna/'],
      ['/topic/media.php?media=%3Cx%3E', '/topic/'],
      ['/topic/index.php', '/topic/'],
      ['/news/setn/123/', '/media/setn/'],
      ['/media/setn/news/', '/media/setn/'],
    ];
    for (const [from, to] of cases) expect(legacyRoute(from), from).toEqual({ status: 301, location: to });
  });
  it('returns 410 with a replacement for the legacy PHP API', () => {
    const r = legacyRoute('/api/tag.php?limit=3');
    expect(r).toMatchObject({ status: 410, body: { error: 'gone', replacement: '/api/v1/ranking' } });
    expect(legacyRoute('/api/unknown.php')).toMatchObject({ status: 410, body: { replacement: null } });
  });
  it('answers the home page query strings the page itself no longer reads', () => {
    expect(legacyRoute('/?category=3c&sort=tag&dir=asc&extra=1')).toEqual({
      status: 308,
      location: '/ranking/?category=3c&sort=tag&dir=asc',
    });
    expect(legacyRoute('/?limit=')).toEqual({ status: 308, location: '/ranking/?limit=' });
    expect(legacyRoute('/?q=%20%E9%A2%B1%E9%A2%A8%20&category=3c')).toEqual({ status: 307, location: '/search/?q=%E9%A2%B1%E9%A2%A8' });
    expect(legacyRoute('/?q=&order=burst')).toEqual({ status: 308, location: '/ranking/?order=burst' });
    expect(legacyRoute(`/?q=${'x'.repeat(80)}`)).toEqual({ status: 307, location: `/search/?q=${'x'.repeat(60)}` });
    for (const url of ['/', '/?q=', '/?q=%20', '/?utm_source=x', '/?fbclid=1']) expect(legacyRoute(url), url).toBeNull();
  });
  it('leaves new-site paths alone', () => {
    for (const p of [
      '/',
      '/ranking/?category=news',
      '/tag/x/',
      '/event/',
      '/event/archive/',
      '/eve/12/',
      '/topic/',
      '/topic/cna/',
      '/media/setn/',
      '/media/rti/articles',
      '/media/rti/articles/',
      '/media/rti/articles/?cursor=123',
      '/media/setn/articles/?cursor=456',
      '/media/cna/references',
      '/media/cna/references/',
      '/media/cna/references/?hours=48&direction=incoming&page=2',
      '/media/reuters/references/?hours=168',
      '/article/123/',
      '/_next/static/a.js',
      '/api/v1/ranking',
    ])
      expect(legacyRoute(p), p).toBeNull();
  });
});

describe('gateway', () => {
  let hits: string[] = [];
  let seenHeaders: Record<string, unknown> = {};
  const ui = createServer((req, res) => {
    hits.push(`${req.method} ${req.url}`);
    seenHeaders = req.headers;
    res.setHeader('content-type', 'text/html');
    res.end(`<h1>next:${req.url}</h1>`);
  });
  let app: Awaited<ReturnType<typeof buildApp>>;
  const external = (ip = '203.0.113.7') => ({ 'cf-connecting-ip': ip });
  beforeAll(async () => {
    ui.listen(0, '127.0.0.1');
    await once(ui, 'listening');
    app = await buildApp({ uiOrigin: `http://127.0.0.1:${(ui.address() as { port: number }).port}` });
  });
  afterAll(async () => {
    await app.close();
    ui.close();
  });

  it('renders every non-API page through the UI, including unknown paths (Next 404s them)', async () => {
    hits = [];
    for (const p of ['/', '/tag/x/', '/eve/1/', '/does-not-exist', '/app/src/server.js'])
      expect((await app.inject(p)).body).toBe(`<h1>next:${p}</h1>`);
    expect(hits).toHaveLength(5);
    // Share images, including /api/'s and ones under legacy redirect patterns.
    for (const p of ['/api/opengraph-image-5jkhib', '/event/opengraph-image-1yg7ay', '/media/crawlers/opengraph-image-1pmn3r'])
      expect((await app.inject(p)).body).toBe(`<h1>next:${p}</h1>`);
    const head = await app.inject({ method: 'HEAD', url: '/' });
    expect(head.statusCode).toBe(200);
    expect(head.body).toBe('');
  });
  it('builds UI URLs from the origin and the path only', () => {
    const base = new URL('http://127.0.0.1:18132');
    // light-my-request rewrites backslashes, so these are checked here; real sockets were checked by hand.
    for (const raw of ['/\\evil.example/x', '/\\\\evil.example/x', '/a\\b', '//evil.example', 'http://evil/x', '/%E0%A4%A'])
      expect(uiTarget(raw, base), raw).toBeNull();
    expect(uiTarget('/tag/%E5%8F%B0/?q=//x', base)?.href).toBe('http://127.0.0.1:18132/tag/%E5%8F%B0/?q=//x');
  });
  it('never lets a request path pick another host, and keeps credentials from the UI', async () => {
    // A second loopback service the proxy must never reach (the SSRF the review found).
    let reached = 0;
    const other = createServer((_req, res) => {
      reached++;
      res.end('{"ok":true}');
    });
    other.listen(0, '127.0.0.1');
    await once(other, 'listening');
    const port = (other.address() as { port: number }).port;
    try {
      hits = [];
      for (const url of [
        `//127.0.0.1:${port}/healthz`,
        '//evil.example/x',
        `/%2F%2F127.0.0.1:${port}/healthz`,
        '/%2f/evil.example',
        '/%5Cevil.example',
        '/%5C%5Cevil.example',
        '/%252F%252Fevil.example',
      ]) {
        const r = await app.inject({ method: 'GET', url, headers: { cookie: 'tag_session=secret' } });
        expect(r.statusCode, url).toBe(400);
      }
      expect(reached).toBe(0);
      expect(hits).toEqual([]);
      // A normal page still goes through, without the session cookie or authorization.
      const ok = await app.inject({ url: '/tag/x/?q=//evil', headers: { cookie: 'tag_session=secret', authorization: 'Bearer x' } });
      expect(ok.body).toBe('<h1>next:/tag/x/?q=//evil</h1>');
      expect(seenHeaders.cookie).toBeUndefined();
      expect(seenHeaders.authorization).toBeUndefined();
    } finally {
      other.close();
    }
  });
  it('redirects legacy URLs and never contacts the old site', async () => {
    hits = [];
    const r = await app.inject('/tag/abc/news/');
    expect(r.statusCode).toBe(301);
    expect(r.headers.location).toBe('/tag/abc/');
    const g = await app.inject('/api/news.php?hours=1');
    expect(g.statusCode).toBe(410);
    expect(g.json().error).toBe('gone');
    expect(hits).toHaveLength(0);
  });
  it('moves old board URLs directly to the independent board without calling Next', async () => {
    hits = [];
    for (const method of ['GET', 'HEAD'] as const) {
      for (const path of ['/liveboard', '/liveboard/', '/liveboard/advanced', '/liveboard/advanced/', '/liveboard/opengraph-image-abc']) {
        const response = await app.inject({ method, url: `${path}?mode=full&query=%E5%8F%B0%E7%81%A3` });
        expect(response.statusCode).toBe(301);
        expect(response.headers.location).toBe('https://live.observe.tw/?mode=full&query=%E5%8F%B0%E7%81%A3');
        expect(response.body).toBe('');
      }
    }
    for (const path of ['/liveboard/manifest.webmanifest', '/liveboard/manifest.webmanifest/']) {
      expect((await app.inject(path)).headers.location).toBe('https://live.observe.tw/manifest.webmanifest');
    }
    for (const path of ['/liveboard/setting', '/liveboard/setting/', '/liveboard/settings/']) {
      expect((await app.inject(path + '?mode=full')).headers.location).toBe('https://live.observe.tw/liveboard/setting/?mode=full');
    }
    expect(hits).toEqual([]);
    for (const path of ['/liveboards/', '/liveboard-other/', '/api/v1/liveboard', '/api/v1/events']) {
      expect(legacyRoute(path)).toBeNull();
    }
  });
  it('proxies article archive pages and pagination to the UI without legacy redirects', async () => {
    hits = [];
    const paths = ['/media/rti/', '/media/rti/articles', '/media/rti/articles/', '/media/rti/articles/?cursor=123', '/article/123/'];
    for (const path of paths) {
      const response = await app.inject(path);
      expect(response.statusCode, path).toBe(200);
      expect(response.headers.location, path).toBeUndefined();
      expect(response.body, path).toBe(`<h1>next:${path}</h1>`);
    }
    expect(hits).toEqual(paths.map((path) => `GET ${path}`));
    const head = await app.inject({ method: 'HEAD', url: '/media/rti/articles/' });
    expect(head.statusCode).toBe(200);
    expect(head.headers.location).toBeUndefined();
    expect(head.body).toBe('');
  });
  it('proxies source evidence pages with their period, direction and pagination intact', async () => {
    hits = [];
    const paths = [
      '/media/cna/references',
      '/media/cna/references/',
      '/media/cna/references/?hours=48&direction=outgoing&page=2',
      '/media/reuters/references/?hours=168',
    ];
    for (const path of paths) {
      const response = await app.inject({ url: path, headers: external() });
      expect(response.statusCode, path).toBe(200);
      expect(response.headers.location, path).toBeUndefined();
      expect(response.body, path).toBe(`<h1>next:${path}</h1>`);
    }
    expect(hits).toEqual(paths.map((path) => `GET ${path}`));
  });
  it('redirects home page queries before Next, with the right status and caching', async () => {
    hits = [];
    const ranking = await app.inject('/?category=news&sort=tag');
    expect(ranking.statusCode).toBe(308);
    expect(ranking.headers.location).toBe('/ranking/?category=news&sort=tag');
    expect(ranking.headers['cache-control']).toBe('public, max-age=86400');
    const search = await app.inject('/?q=%E9%A2%B1%E9%A2%A8');
    expect(search.statusCode).toBe(307);
    expect(search.headers.location).toBe('/search/?q=%E9%A2%B1%E9%A2%A8');
    expect(search.headers['cache-control']).toBeUndefined();
    expect(hits).toHaveLength(0);
    expect((await app.inject('/?utm_source=x')).body).toBe('<h1>next:/?utm_source=x</h1>');
  });
  it('rejects non-GET methods on pages', async () => {
    expect((await app.inject({ method: 'POST', url: '/' })).statusCode).toBe(405);
  });
  it('hides /metrics and trims health for external callers', async () => {
    expect((await app.inject('/metrics')).statusCode).toBe(200);
    expect((await app.inject({ url: '/metrics', headers: external() })).statusCode).toBe(404);
    expect((await app.inject({ url: '/_migration/health', headers: external() })).json()).toEqual({ status: 'ok' });
    expect((await app.inject('/_migration/health')).json()).toHaveProperty('uptimeSeconds');
  });
  it('rate-limits external callers per client IP, never local callers', async () => {
    for (let i = 0; i < 60; i++) expect((await app.inject({ url: '/api/x.php', headers: external('198.51.100.9') })).statusCode).toBe(410);
    expect((await app.inject({ url: '/api/x.php', headers: external('198.51.100.9') })).statusCode).toBe(429);
    expect((await app.inject({ url: '/api/x.php', headers: external('198.51.100.10') })).statusCode).toBe(410);
    for (let i = 0; i < 300; i++) expect((await app.inject('/api/x.php')).statusCode).toBe(410);
  });
  it('blocks non-allowlisted image URLs before they reach the UI', async () => {
    hits = [];
    expect((await app.inject('/_next/image?url=https%3A%2F%2Fwww.google.com%2Ffavicon.ico&w=64&q=75')).statusCode).toBe(400);
    expect(hits).toHaveLength(0);
    expect((await app.inject('/_next/image?url=https%3A%2F%2Fattach.setn.com%2Fa.jpg&w=64&q=75')).statusCode).toBe(200);
    expect(hits).toHaveLength(1);
  });
  it('returns 503 when the UI is down: a Chinese page for people, the plain line for everything else', async () => {
    const down = await buildApp({ uiOrigin: 'http://127.0.0.1:9' });
    const html = 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8';
    try {
      for (const headers of [{ accept: html, 'sec-fetch-mode': 'navigate' }, { accept: html }]) {
        const page = await down.inject({ url: '/event/?day=2026-12-01', headers });
        expect(page.statusCode).toBe(503);
        expect(page.headers['content-type']).toBe('text/html; charset=utf-8');
        expect(page.headers['retry-after']).toBe('5');
        expect(page.headers['cache-control']).toBe('no-store');
        expect(page.headers['x-tag-outcome']).toBe('ui-down');
        expect(page.body).toContain('網站暫時無法開啟');
        // It must not need anything from the server that is down, nor echo the address.
        expect(page.body).not.toMatch(/<script|<link|<img|2026-12-01/);
      }
      // curl, the site's own fetches and prefetches, and an image request.
      for (const headers of [
        {},
        { accept: '*/*' },
        { accept: html, 'sec-fetch-mode': 'cors' },
        { accept: 'image/webp,*/*', 'sec-fetch-mode': 'no-cors' },
      ]) {
        const plain = await down.inject({ url: '/', headers });
        expect(plain.statusCode).toBe(503);
        expect(plain.headers['content-type']).toBe('text/plain; charset=utf-8');
        expect(plain.headers['retry-after']).toBe('5');
        expect(plain.body).toBe('UI temporarily unavailable\n');
      }
      // API answers do not come from the UI and stay JSON.
      expect((await down.inject({ url: '/api/nope', headers: { accept: html } })).statusCode).toBe(404);
    } finally {
      await down.close();
    }
  });
});
