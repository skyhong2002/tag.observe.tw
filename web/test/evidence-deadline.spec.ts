import { afterEach, expect, it, vi } from 'vitest';
import { GET } from '../src/app/event-evidence/[id]/route';
import { fetchThreadPart } from '../src/lib/event-thread-api';
import { sharedFetch } from '../src/lib/shared-fetch.mts';

afterEach(() => {
  sharedFetch.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it.each([true, false])('times out only the supplementary view, even when SSR starts first (%s)', async (ssrFirst) => {
  vi.useFakeTimers();
  const { promise, resolve } = Promise.withResolvers<Response>();
  const fetch = vi.fn<typeof globalThis.fetch>().mockReturnValue(promise);
  vi.stubGlobal('fetch', fetch);
  const id = ssrFirst ? '221' : '222';
  const page = () => fetchThreadPart(id, '/coverage');
  const supplement = () => GET(new Request('https://tag.observe.tw/'), { params: Promise.resolve({ id }) });
  let ssr = ssrFirst ? page() : undefined;
  const response = supplement();
  await vi.advanceTimersByTimeAsync(10);
  ssr ??= page();
  await vi.advanceTimersByTimeAsync(5000);
  expect((await response).status).toBe(503);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][1]?.signal).toBeUndefined();
  resolve(Response.json({ byOutlet: [] }));
  expect(await ssr).toEqual({ byOutlet: [] });
});

it('distinguishes a missing event from temporary errors while preserving optional page behavior', async () => {
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(new Response(null, { status: 503 }));
  vi.stubGlobal('fetch', fetch);
  const read = (id: string) => GET(new Request('https://tag.observe.tw/'), { params: Promise.resolve({ id }) });
  expect((await read('223')).status).toBe(404);
  expect((await read('224')).status).toBe(503);
  expect(await fetchThreadPart('224', '/coverage')).toBeNull();
});
