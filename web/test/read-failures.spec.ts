import { afterEach, describe, expect, it, vi } from 'vitest';

const respond = (answer: () => Response | Promise<Response>) => {
  const fetch = vi.fn(answer);
  vi.stubGlobal('fetch', fetch);
  return fetch;
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetModules();
});

describe('"no such thing" and "could not be read" are different answers', () => {
  it('for one outlet of topics and one topic', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'info').mockImplementation(() => {});
    const { fetchTopicMedia, fetchTopicStories } = await import('../src/lib/pages.ts');
    for (const status of [404, 400]) {
      respond(() => new Response(null, { status }));
      expect(await fetchTopicMedia('nope')).toBeNull();
      expect(await fetchTopicStories(`none-${status}`)).toBeNull();
    }
    for (const status of [500, 502, 429]) {
      respond(() => new Response(null, { status }));
      await expect(fetchTopicMedia('cna')).rejects.toThrow('could not be read');
      await expect(fetchTopicStories(`x-${status}`)).rejects.toThrow('could not be read');
    }
    respond(() => Promise.reject(new TypeError('refused')));
    await expect(fetchTopicMedia('cna')).rejects.toThrow('could not be read');
    // Neither outcome is remembered: the next reader gets the topic once it is there.
    respond(() => Response.json({ id: 'x-500', stories: [] }));
    expect(await fetchTopicStories('x-500')).toMatchObject({ id: 'x-500' });
    respond(() => Response.json({ id: 'none-404', stories: [] }));
    expect(await fetchTopicStories('none-404')).toMatchObject({ id: 'none-404' });
  });

  it('for an hour of the event table', async () => {
    const { fetchEventSnapshot, readEventSnapshot } = await import('../src/lib/event-snapshot.ts');
    const missing = respond(() => new Response(null, { status: 404 }));
    expect(await readEventSnapshot(30, '2020-01-01T00:00:00Z')).toBe('missing');
    expect(missing).toHaveBeenCalledTimes(1);
    expect(await fetchEventSnapshot(30, '2020-01-01T00:00:00Z')).toBeNull();
    respond(() => new Response(null, { status: 503 }));
    expect(await readEventSnapshot(30, '2026-12-01T00:00:00Z')).toBeNull();
    // Without an hour a 404 is a fault, not a missing archive.
    respond(() => new Response(null, { status: 404 }));
    expect(await readEventSnapshot(30)).toBeNull();
  });

  it('for an article query the API refused', async () => {
    const { queryArticles, searchArticles } = await import('../src/lib/article-search.ts');
    respond(() => new Response(null, { status: 400 }));
    expect(await queryArticles({ source: '?' })).toBe('invalid');
    expect(await searchArticles({ source: '?' })).toBeNull();
    respond(() => new Response(null, { status: 500 }));
    expect(await queryArticles({ source: 'cna' })).toBeNull();
  });
});

describe('the home page when event reads fail', () => {
  const event = { rank: 1, score: 1, major: ['a'], tags: [], news: [], relatedEventPk: '1' };
  const home = async (day: Response, hour: Response) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        const path = new URL(String(input)).pathname;
        if (path.endsWith('/events/threads')) return day.clone();
        if (path.endsWith('/events')) return hour.clone();
        return new Response(null, { status: 503 });
      }),
    );
    const { loadDemo } = await import('../src/lib/demo.ts');
    return loadDemo();
  };
  const failed = () => new Response(null, { status: 503 });

  it('says nothing about camp gaps it could not look for', async () => {
    const none = await home(failed(), failed());
    expect(none.gaps).toBeNull();
    expect(none.eventsUnread).toBe(true);
    const hourOnly = await home(failed(), Response.json({ events: [event] }));
    expect(hourOnly.gaps).not.toBeNull();
    expect(hourOnly.gapsDaily).toBe(false);
    const quiet = await home(Response.json({ threads: [] }), Response.json({ events: [] }));
    expect(quiet.gapsDaily).toBe(true);
    expect(quiet.eventsUnread).toBe(false);
  });

  it('recovers through the public API, once for both panels', async () => {
    const { fetchHomeEvents } = await import('../src/lib/home-events.mts');
    const fetcher = vi.fn(async () => Response.json({ events: [event] }));
    const [a, b] = await Promise.all([fetchHomeEvents(fetcher as typeof fetch), fetchHomeEvents(fetcher as typeof fetch)]);
    expect(a).toEqual([event]);
    expect(b).toBe(a);
    expect(fetcher).toHaveBeenCalledTimes(1);
    await expect(fetchHomeEvents((async () => failed()) as typeof fetch)).rejects.toThrow();
    await expect(fetchHomeEvents((async () => Response.json({ error: 'x' })) as typeof fetch)).rejects.toThrow('Invalid events');
  });
});

describe('type-ahead requests', () => {
  it('stop asking for as long as the API says, and say so', async () => {
    const { suggestJson } = await import('../src/lib/suggest-request.ts');
    const fetch = respond(() => new Response(null, { status: 429, headers: { 'retry-after': '20' } }));
    await expect(suggestJson('/api/v1/tags/suggest?q=a')).rejects.toMatchObject({ status: 429, message: expect.stringContaining('20 秒') });
    await expect(suggestJson('/api/v1/tags/suggest?q=ab')).rejects.toMatchObject({ status: 429 });
    expect(fetch).toHaveBeenCalledTimes(1);
    const later = respond(() => Response.json({ tags: [] }));
    expect(await suggestJson('/api/v1/tags/suggest?q=ab', Date.now() + 21_000)).toEqual({ tags: [] });
    // Kept for the page: deleting back to it asks nothing.
    await suggestJson('/api/v1/tags/suggest?q=ab');
    expect(later).toHaveBeenCalledTimes(1);
  });
});
