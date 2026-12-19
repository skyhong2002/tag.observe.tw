import { afterEach, expect, it, vi } from 'vitest';
import { GET } from '../src/app/event-evidence/[id]/route';
import { fetchThreadPart } from '../src/lib/event-thread-api';
import { loadTopics } from '../src/lib/evidence-source.mts';

vi.mock('../src/lib/event-thread-api', () => ({ fetchThreadPart: vi.fn() }));
vi.mock('../src/lib/evidence-source.mts', () => ({ loadTopics: vi.fn() }));
const get = (id: string) => GET(new Request('https://tag.observe.tw/event-evidence/' + id + '/'), { params: Promise.resolve({ id }) });
const article = { id: 1, title: '凱旋號軍艦起火', url: 'https://example.org/a', publishedAt: '2026-12-12T04:00:00Z', hits: 1 };
const news = { byOutlet: [{ title: '報紙', articles: [article, { ...article, id: 2, title: '凱旋號軍艦火警' }] }] };

afterEach(() => vi.resetAllMocks());

it('rejects malformed thread ids without making requests', async () => {
  for (const value of ['0', '-1', '12/coverage', '1e9', '0001', '12345678901']) expect((await get(value)).status).toBe(400);
  expect(fetchThreadPart).not.toHaveBeenCalled();
});
it('coalesces reads, retaining news even without 有影', async () => {
  vi.mocked(fetchThreadPart).mockResolvedValue(news);
  vi.mocked(loadTopics).mockResolvedValue({ status: 'unavailable', topics: [], stale: false });
  const responses = await Promise.all([get('13'), get('13')]);
  expect(fetchThreadPart).toHaveBeenCalledExactlyOnceWith('13', '/coverage', 'required');
  expect(loadTopics).toHaveBeenCalledExactlyOnceWith(['2026-12-12']);
  for (const response of responses) {
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toMatchObject({ status: 'unavailable', groups: [{ articles: [{ id: 1 }, { id: 2 }], matches: [] }] });
  }
  vi.mocked(loadTopics).mockResolvedValue({ status: 'empty', topics: [], stale: false });
  expect(await (await get('13')).json()).toMatchObject({ status: 'empty' });
  expect(loadTopics).toHaveBeenCalledTimes(2);
});
it('allows an immediate retry after a temporary coverage failure', async () => {
  vi.mocked(fetchThreadPart).mockRejectedValueOnce(new Error('temporary')).mockResolvedValueOnce({ byOutlet: [] });
  vi.mocked(loadTopics).mockResolvedValue({ status: 'empty', topics: [], stale: false });
  expect((await get('14')).status).toBe(503);
  expect(await (await get('14')).json()).toMatchObject({ groups: [], unmatched: [], status: 'empty', dates: [] });
});
it('bounds parallel work on unrelated cold threads and releases slots on rejection', async () => {
  const { promise, reject } = Promise.withResolvers<never>();
  vi.mocked(fetchThreadPart).mockReturnValue(promise);
  const pending = [get('15'), get('16'), get('17')];
  expect((await get('18')).status).toBe(503);
  expect(fetchThreadPart).toHaveBeenCalledTimes(3);
  reject(new Error('offline'));
  await Promise.all(pending);
  vi.mocked(fetchThreadPart).mockResolvedValueOnce({ byOutlet: [] });
  vi.mocked(loadTopics).mockResolvedValue({ status: 'empty', topics: [], stale: false });
  expect((await get('18')).status).toBe(200);
});

it('caches missing threads and gives another visitor capacity after a burst', async () => {
  vi.mocked(fetchThreadPart).mockResolvedValue(null);
  const from = (client: string, id: string) =>
    GET(
      new Request('https://tag.observe.tw/', {
        headers: { 'cf-connecting-ip': client },
      }),
      { params: Promise.resolve({ id }) },
    );
  for (let i = 100; i < 112; i++) expect((await from('192.0.2.1', String(i))).status).toBe(404);
  expect((await from('192.0.2.1', '111')).status).toBe(404);
  expect((await from('192.0.2.1', '112')).status).toBe(429);
  expect((await from('192.0.2.2', '112')).status).toBe(404);
  expect(fetchThreadPart).toHaveBeenCalledTimes(13);
});
