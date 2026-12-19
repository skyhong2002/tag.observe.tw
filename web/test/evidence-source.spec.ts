import { afterEach, expect, it, vi } from 'vitest';
import { createTopicSource } from '../src/lib/evidence-source.mts';

const date = '2026-12-19';
const row = { sourceId: 22, topicIndex: 0, event: '合成測試', time: '2026-12-18T16:00:00.000Z', videos: 0 };
const reference = {
  sourceId: 22,
  topicIndex: 0,
  video: { value: 'FixtureAa01', href: 'https://example.invalid' },
  channel: { value: '甲台' },
};
const report = (rows: unknown[] = [], refs: unknown[] = [], extra = {}) =>
  Response.json({ data: { offset: 0, total: rows.length, rows, sections: [{ rows: refs }], ...extra } });

function setup() {
  const fetch = vi.fn<typeof globalThis.fetch>();
  vi.stubGlobal('fetch', fetch);
  return { fetch, load: createTopicSource() };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it('joins by source and index, selects the first valid video, and never assigns report time to the video', async () => {
  const { fetch, load } = setup();
  fetch.mockResolvedValueOnce(
    report(
      [
        { ...row, videos: 3 },
        { ...row, topicIndex: 1 },
      ],
      [
        { ...reference, sourceId: 44 },
        { ...reference, video: { value: '../malicious' } },
        reference,
        { ...reference, video: { value: 'FixtureBb02' } },
      ],
    ),
  );
  const [one, two] = await Promise.all([load([date, date]), load([date])]);
  expect(one.status).toBe('ok');
  expect(one.topics[0]).toEqual({
    id: '22:0',
    title: row.event,
    hourAt: row.time,
    source: 'https://youtube.observe.tw/ai/hours?date=2026-12-19#hour-00',
    videos: [{ url: 'https://www.youtube.com/watch?v=FixtureAa01', channel: '甲台' }],
  });
  expect(one.topics[1].videos).toEqual([]);
  expect(two).toEqual(one);
  expect(await load([date])).toEqual(one);
  expect(fetch).toHaveBeenCalledExactlyOnceWith(
    'https://youtube.observe.tw/api/v1/ai/hours?date=2026-12-19&limit=200&offset=0',
    expect.objectContaining({ credentials: 'omit', redirect: 'error', cache: 'no-store' }),
  );
});

it('rejects out-of-day, malformed and duplicate rows and never forwards a supplied link', async () => {
  const { fetch, load } = setup();
  fetch.mockResolvedValueOnce(
    report(
      [
        row,
        row,
        { ...row, time: '2026-12-19T16:00:00.000Z', topicIndex: 1 },
        { ...row, time: '2026-12-19T02:00:00', topicIndex: 2 },
        { ...row, time: '2026-12-19Z', topicIndex: 3 },
        null,
      ],
      [{ ...reference, video: { value: 'not a video', href: 'javascript:alert(1)' } }],
    ),
  );
  const { topics, status } = await load([date]);
  expect(status).toBe('partial');
  expect(topics).toHaveLength(1);
  expect(topics[0].videos).toEqual([]);
});

it('reports a valid empty response separately from missing data, withheld sources and invalid envelopes', async () => {
  const { fetch, load } = setup();
  fetch
    .mockResolvedValueOnce(report())
    .mockResolvedValueOnce(report([], [], { evidenceCoverage: { withheldSources: 2 } }))
    .mockResolvedValueOnce(Response.json({ data: {} }))
    .mockResolvedValueOnce(new Response('<html>error</html>'));
  expect((await load([date])).status).toBe('empty');
  expect((await load(['2026-12-18'])).status).toBe('partial');
  expect((await load(['2026-12-17'])).status).toBe('unavailable');
  expect((await load([date, '2026-12-16'])).status).toBe('partial');
});

it('keeps the successful prefix when a later page fails and never downloads more than 500 topics per day', async () => {
  const { fetch, load } = setup();
  const rows = (offset: number, count: number) => Array.from({ length: count }, (_, i) => ({ ...row, sourceId: offset + i + 1 }));
  fetch.mockResolvedValueOnce(report(rows(0, 200), [], { total: 251 })).mockRejectedValueOnce(new Error('offline'));
  const prefix = await load([date]);
  expect(prefix.status).toBe('partial');
  expect(prefix.topics).toHaveLength(200);
  const other = createTopicSource();
  for (const [offset, count] of [
    [0, 200],
    [200, 200],
    [400, 100],
  ]) {
    fetch.mockResolvedValueOnce(report(rows(offset, count), [], { offset, total: 600 }));
  }
  const capped = await other([date]);
  expect(capped.status).toBe('partial');
  expect(capped.topics).toHaveLength(500);
  expect(fetch).toHaveBeenCalledTimes(5);
  expect(fetch.mock.calls[4][0]).toMatch(/limit=100&offset=400$/);
});

it('expires stale fallback from the last successful read and backs off after failures', async () => {
  vi.useFakeTimers({ now: Date.parse(row.time) });
  const { fetch, load } = setup();
  fetch.mockResolvedValueOnce(report([row])).mockRejectedValue(new Error('offline'));
  expect((await load([date])).status).toBe('ok');
  vi.advanceTimersByTime(600_001);
  const cached = await load([date]);
  expect(cached).toMatchObject({ status: 'partial', stale: true });
  expect(cached.topics).toHaveLength(1);
  expect(await load([date])).toEqual(cached);
  expect(fetch).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(86_400_000);
  expect(await load([date])).toEqual({ status: 'unavailable', stale: false, topics: [] });
});

it('honors Retry-After across dates and refuses invalid dates and unbounded windows before fetch', async () => {
  vi.useFakeTimers();
  const { fetch, load } = setup();
  fetch.mockResolvedValueOnce(new Response(null, { status: 429, headers: { 'retry-after': '120' } })).mockResolvedValueOnce(report());
  for (const dates of [['2026-02-30'], [date + '&url=file:'], [date, '2026-12-18', '2026-12-17', '2026-12-16']]) {
    expect((await load(dates)).status).toBe('unavailable');
  }
  expect(fetch).not.toHaveBeenCalled();
  expect((await load([date])).status).toBe('unavailable');
  vi.advanceTimersByTime(61000);
  expect((await load(['2026-12-18'])).status).toBe('unavailable');
  expect(fetch).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(60000);
  expect((await load([date])).status).toBe('empty');
});

it('bounds the rolling anonymous request budget regardless of cache evictions', async () => {
  const { fetch, load } = setup();
  fetch.mockImplementation(async () => report());
  for (let i = 1; i <= 20; i++) await load(['2026-12-' + String(i).padStart(2, '0')]);
  expect(fetch).toHaveBeenCalledTimes(18);
});

it('limits concurrent cold days, aborts a hung source and rejects oversized decompressed payloads', async () => {
  const { fetch, load } = setup();
  const abort = new AbortController();
  const timer = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(abort.signal);
  fetch.mockImplementation(
    async (_url, init) =>
      new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('deadline')));
      }),
  );
  const pending = load([date, '2026-12-18', '2026-12-17']);
  expect((await load(['2026-12-16'])).status).toBe('unavailable');
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(timer).toHaveBeenCalledWith(3500);
  abort.abort();
  expect((await pending).status).toBe('unavailable');
  timer.mockRestore();
  fetch.mockResolvedValueOnce(report([row], [], { padded: 'x'.repeat(2 * 1024 * 1024) }));
  expect((await load(['2026-12-15'])).status).toBe('unavailable');
});

it('bounds anomalously large Retry-After values to an hour', async () => {
  vi.useFakeTimers();
  const { fetch, load } = setup();
  fetch.mockResolvedValueOnce(new Response(null, { status: 429, headers: { 'retry-after': '99999999' } })).mockResolvedValueOnce(report());
  expect((await load([date])).status).toBe('unavailable');
  vi.advanceTimersByTime(3_600_001);
  expect((await load([date])).status).toBe('empty');
  expect(fetch).toHaveBeenCalledTimes(2);
});
