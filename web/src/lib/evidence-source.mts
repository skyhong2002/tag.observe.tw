import type { Topic, TopicResult, Video } from './evidence-types.mts';

const ORIGIN = 'https://youtube.observe.tw';
const DAY_LIMIT = 500;
const MINUTE = 60_000;
const TAIPEI = 8 * 60 * MINUTE;
const MAX_BYTES = 2 * 1024 * 1024;

// The public v1 report guarantees the envelope. Validate its nested table
// independently; an upstream format change must not look like an empty day.
type Row = Record<string, unknown>;
function object(value: unknown): Row {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Row) : {};
}

function text(value: unknown, limit: number) {
  return typeof value === 'string' && value.length <= limit ? value.trim() : '';
}

function topicKey({ sourceId, topicIndex }: Row) {
  return typeof sourceId === 'number' &&
    Number.isSafeInteger(sourceId) &&
    sourceId > 0 &&
    typeof topicIndex === 'number' &&
    Number.isSafeInteger(topicIndex) &&
    topicIndex >= 0
    ? `${sourceId}:${topicIndex}`
    : '';
}

function parsePage(payload: unknown, date: string, offset: number, limit: number) {
  const data = object(object(payload).data);
  const { rows, total, sections } = data;
  if (
    !Array.isArray(rows) ||
    typeof total !== 'number' ||
    !Number.isSafeInteger(total) ||
    total < offset ||
    data.offset !== offset ||
    rows.length !== Math.min(limit, total - offset)
  ) {
    throw new Error('Invalid hourly report');
  }
  const coverage = object(data.evidenceCoverage);
  const decoding = object(coverage.decoding);
  let partial =
    total > DAY_LIMIT ||
    Number(coverage.withheldSources) > 0 ||
    ['malformedSources', 'oversizedSources', 'boundedSources', 'unsupportedSources', 'invalidItems'].some((k) => Number(decoding[k]) > 0);

  // Same representative as 有影 /ai/hours. Never join on title or hour.
  // Only take public IDs and display names. The report has no video publish time.
  const first = new Map<string, Video>();
  const refs = Array.isArray(sections) && object(sections[0]).rows;
  for (const raw of Array.isArray(refs) ? refs : []) {
    const ref = object(raw);
    const id = topicKey(ref);
    const videoId = text(object(ref.video).value, 11);
    if (!id || first.has(id) || !/^[\w-]{11}$/.test(videoId)) continue;
    const channel = text(object(ref.channel).value, 160);
    first.set(id, { url: `https://www.youtube.com/watch?v=${videoId}`, ...(channel && { channel }) });
  }
  const topics: Topic[] = [];
  for (const raw of rows) {
    const row = object(raw);
    const id = topicKey(row);
    const title = text(row.event, 300);
    const hourAt = text(row.time, 24);
    const at = Date.parse(hourAt);
    const canonical = hourAt.length === 20 ? hourAt.replace(/Z$/, '.000Z') : hourAt;
    if (!id || !title || !Number.isFinite(at) || new Date(at).toISOString() !== canonical) {
      partial = true;
      continue;
    }
    const local = new Date(at + TAIPEI).toISOString();
    if (local.slice(0, 10) !== date) {
      partial = true;
      continue;
    }
    const video = first.get(id);
    if (!video && row.videos !== 0) partial = true;
    const source = `${ORIGIN}/ai/hours?date=${date}#hour-${local.slice(11, 13)}`;
    topics.push({ id, title, hourAt, source, videos: video ? [video] : [] });
  }
  return { topics, total, partial };
}

async function readJson(response: Response) {
  if (!response.ok || !response.body || !response.headers.get('content-type')?.startsWith('application/json')) {
    await response.body?.cancel();
    throw new Error('Hourly report unavailable');
  }
  // Limit the decompressed body, including chunked responses.
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let json = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(json + decoder.decode()) as unknown;
      bytes += value.byteLength;
      if (bytes > MAX_BYTES) throw new Error('Hourly report too large');
      json += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel();
  }
}

type Day = { result: TopicResult; retryAt: number; discardAt: number };
const unavailable: TopicResult = { topics: [], status: 'unavailable', stale: false };

// Server process only. A cold date costs 1–3 anonymous requests, never one
// request per article, topic or video. No workers, credentials or model calls.
export function createTopicSource() {
  const cache = new Map<string, Day>();
  const pending = new Map<string, Promise<TopicResult>>();
  const requests: number[] = [];
  let pausedUntil = 0;

  async function page(date: string, offset: number, signal: AbortSignal) {
    const now = Date.now();
    while (requests.length && requests[0] <= now - MINUTE) requests.shift();
    // Leave capacity for other users behind the same IP (public quota 60/min).
    if (now < pausedUntil || requests.length >= 18) throw new Error('Hourly report throttled');
    requests.push(now);
    const limit = Math.min(200, DAY_LIMIT - offset);
    const response = await fetch(`${ORIGIN}/api/v1/ai/hours?date=${date}&limit=${limit}&offset=${offset}`, {
      cache: 'no-store',
      redirect: 'error',
      credentials: 'omit',
      signal,
    });
    if (response.status === 429) {
      const retry = response.headers.get('retry-after') ?? '';
      const until = /^\d+$/.test(retry) ? Date.now() + Number(retry) * 1000 : Date.parse(retry);
      pausedUntil = Math.max(pausedUntil, Date.now() + MINUTE, Number.isFinite(until) ? Math.min(until, Date.now() + 60 * MINUTE) : 0);
    }
    return parsePage(await readJson(response), date, offset, limit);
  }

  async function refresh(date: string, old?: Day): Promise<TopicResult> {
    const signal = AbortSignal.timeout(3500);
    const topics = new Map<string, Topic>();
    let partial = false;
    let failed = false;
    try {
      let total = 0;
      for (let offset = 0; offset === 0 || offset < Math.min(total, DAY_LIMIT); offset += 200) {
        const result = await page(date, offset, signal);
        partial ||= result.partial || (offset > 0 && total !== result.total);
        total = result.total;
        for (const topic of result.topics) topics.set(topic.id, topic);
      }
      partial ||= topics.size < total;
    } catch {
      failed = true;
    }
    const now = Date.now();
    const stale = failed && !topics.size && old && old.discardAt > now && old.result.topics.length > 0;
    const result: TopicResult = stale
      ? { ...old.result, stale: true, status: 'partial' }
      : {
          topics: [...topics.values()],
          stale: false,
          status: failed && !topics.size ? 'unavailable' : failed || partial ? 'partial' : topics.size ? 'ok' : 'empty',
        };
    const recent = now - Date.parse(date + 'T00:00:00+08:00') < 48 * 60 * MINUTE;
    const ttl = failed || partial ? MINUTE : (recent ? 10 : 360) * MINUTE;
    cache.delete(date);
    cache.set(date, { result, retryAt: now + ttl, discardAt: stale ? old.discardAt : now + 24 * 60 * MINUTE });
    if (cache.size > 16) cache.delete(cache.keys().next().value!);
    return result;
  }

  function day(date: string) {
    const old = cache.get(date);
    if (old && old.retryAt > Date.now() && old.discardAt > Date.now()) return old.result;
    const active = pending.get(date);
    if (active) return active;
    if (pending.size >= 3) return unavailable;
    const work = refresh(date, old).finally(() => pending.delete(date));
    pending.set(date, work);
    return work;
  }

  return async function loadTopics(dates: string[]): Promise<TopicResult> {
    const unique = [...new Set(dates)];
    if (!unique.length) return { topics: [], status: 'empty', stale: false };
    if (
      unique.length > 3 ||
      unique.some(
        (date) =>
          !/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date,
      )
    )
      return unavailable;
    const days = await Promise.all(unique.map(day));
    if (days.every((d) => d.status === 'unavailable')) return unavailable;
    const topics = days.flatMap((d) => d.topics);
    const partial = days.some((d) => d.status === 'partial' || d.status === 'unavailable');
    return { topics, status: partial ? 'partial' : topics.length ? 'ok' : 'empty', stale: days.some((d) => d.stale) };
  };
}

export const loadTopics = createTopicSource();
