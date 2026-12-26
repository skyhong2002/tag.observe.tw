import { afterEach, expect, it, vi } from 'vitest';
import { loadDemo, loadHomeGraph, loadHomeJournalists, loadHomeTopics, mediaStats } from '../src/lib/demo.ts';

afterEach(() => vi.unstubAllGlobals());

it('serves the lead data while optional home panel requests are still pending', async () => {
  let releasing = false;
  const pending: Array<(response: Response) => void> = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((input: string) => {
      const url = String(input);
      if (!releasing && /\/api\/v1\/(similarity|journalists|topics|media-stats)(\?|\/|$)/.test(url)) {
        return new Promise<Response>((resolve) => pending.push(resolve));
      }
      if (url.includes('/events/threads')) return Promise.resolve(Response.json({ threads: [] }));
      if (url.includes('/events')) return Promise.resolve(Response.json({ events: [], builtAt: '2026-10-07T00:00:00Z' }));
      if (url.includes('/media-stats')) return Promise.resolve(Response.json({ media: [] }));
      return Promise.resolve(new Response(null, { status: 503 }));
    }),
  );
  const panels = Promise.all([loadHomeGraph(), loadHomeJournalists(), loadHomeTopics(), mediaStats()]);
  let panelsDone = false;
  void panels.then(() => {
    panelsDone = true;
  });
  try {
    const lead = await loadDemo();
    expect(lead.events?.builtAt).toBe('2026-10-07T00:00:00Z');
    expect(pending).toHaveLength(4);
    expect(panelsDone).toBe(false);
  } finally {
    releasing = true;
    pending.forEach((resolve) => {
      resolve(new Response(null, { status: 503 }));
    });
    await panels;
  }
});

it('streams lead data before below-fold camp rankings, sharing the news request', async () => {
  const pending: Array<(response: Response) => void> = [];
  const fetcher = vi.fn((input: string) => {
    const url = new URL(String(input));
    const category = url.searchParams.get('category');
    if (category === 'blue' || category === 'green') return new Promise<Response>((resolve) => pending.push(resolve));
    if (url.pathname.endsWith('/events/threads')) return Promise.resolve(Response.json({ threads: [] }));
    if (url.pathname.endsWith('/events')) return Promise.resolve(Response.json({ events: [], builtAt: '2026-10-13T00:00:00Z' }));
    if (category === 'news')
      return Promise.resolve(Response.json({ snapshot: { hourStart: '2026-10-13T00:00:00Z', articleCount: 100 }, entries: [] }));
    return Promise.resolve(new Response(null, { status: 503 }));
  });
  vi.stubGlobal('fetch', fetcher);
  let leadDone = false;
  const work = loadDemo().then((data) => {
    leadDone = true;
    return data;
  });
  try {
    // Do not await work without a bound: the old implementation would deadlock
    // this test because the camp requests are deliberately still unresolved.
    await vi.waitFor(() => expect(leadDone).toBe(true), { timeout: 1000, interval: 10 });
    const data = await work;
    expect(data.events?.builtAt).toBe('2026-10-13T00:00:00Z');
    expect(pending).toHaveLength(2);
    expect(fetcher.mock.calls.filter(([url]) => new URL(url).searchParams.get('category') === 'news')).toHaveLength(1);
    let shareDone = false;
    void data.campShare.then(() => {
      shareDone = true;
    });
    await Promise.resolve();
    expect(shareDone).toBe(false);
    for (const resolve of pending)
      resolve(Response.json({ snapshot: { hourStart: '2026-10-13T00:00:00Z', articleCount: 20 }, entries: [] }));
    expect(await data.campShare).toMatchObject({ articles: 100, camps: [{ articles: 20 }, { articles: 60 }, { articles: 20 }] });
  } finally {
    for (const resolve of pending) resolve(new Response(null, { status: 503 }));
    await work;
  }
});

it.each(['network', 'malformed'])('keeps optional camp %s failures recoverable without failing the lead', async (failure) => {
  vi.stubGlobal(
    'fetch',
    vi.fn((input: string) => {
      const url = new URL(String(input));
      if (url.searchParams.get('category') === 'blue')
        return failure === 'network' ? Promise.reject(Error('optional unavailable')) : Promise.resolve(Response.json({ snapshot: null }));
      if (url.searchParams.get('category'))
        return Promise.resolve(Response.json({ snapshot: { hourStart: '2026-10-13T00:00:00Z', articleCount: 100 }, entries: [] }));
      if (url.pathname.endsWith('/events/threads')) return Promise.resolve(Response.json({ threads: [] }));
      if (url.pathname.endsWith('/events')) return Promise.resolve(Response.json({ events: [], builtAt: '2026-10-13T00:00:00Z' }));
      return Promise.resolve(new Response(null, { status: 503 }));
    }),
  );
  const data = await loadDemo();
  expect(data.events?.builtAt).toBe('2026-10-13T00:00:00Z');
  expect(await data.campShare).toBeNull();
});

it('shows chart times and related publications across the threads of a daily story', async () => {
  const first = '2026-11-01T00:00:00Z';
  const last = '2026-11-09T06:00:00Z';
  const latest = '2026-11-09T05:30:00Z';
  const thread = {
    dayRank: 1,
    majorTags: ['交通'],
    firstTime: '2026-11-08T00:00:00Z',
    lastTime: last,
    news: [{ title: '交通措施公布', media: 'cna', image: null }],
    coverage: { blindspot: [], latestPublishedAt: '2026-11-08T12:00:00Z' },
  };
  const threads = [
    { ...thread, id: 1, folded: [2] },
    {
      ...thread,
      id: 2,
      foldedInto: 1,
      firstTime: first,
      lastTime: '2026-11-09T05:00:00Z',
      coverage: { blindspot: [], latestPublishedAt: latest },
    },
  ];
  vi.stubGlobal('fetch', async (url: string) => {
    const path = new URL(url).pathname;
    if (path.endsWith('/events/threads')) return Response.json({ threads });
    if (path.endsWith('/events')) return Response.json({ events: [{ rank: 1 }] });
    if (path.endsWith('/media')) return Response.json({ media: {} });
    return Response.json({ snapshot: { hourStart: last, articleCount: 100 }, entries: [] });
  });
  const data = await loadDemo();
  expect(data.stories).toMatchObject([{ href: '/eve/1/', times: { first, last, latest } }]);
});
