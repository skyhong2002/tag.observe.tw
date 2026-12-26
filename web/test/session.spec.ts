import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const user = { id: 701, email: 'reader@example.test', name: null, picture: null, role: 'reader' };

describe('session and the stores that depend on it', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
  const load = async () => ({
    session: await import('../src/lib/session.ts'),
    reader: await import('../src/lib/reader.ts'),
    notice: await import('../src/lib/notice.ts'),
  });

  it('survives a hiccup, and calls a lasting failure unknown rather than "sign-in is off"', async () => {
    const fetch = vi.fn<(url: string) => Promise<Response>>();
    vi.stubGlobal('fetch', fetch);
    const { session } = await load();
    fetch.mockResolvedValueOnce(new Response(null, { status: 502 })).mockResolvedValueOnce(Response.json({ enabled: true, user }));
    const first = session.loadSession();
    await vi.runAllTimersAsync();
    expect(await first).toEqual({ enabled: true, user });

    vi.resetModules();
    const again = (await load()).session;
    fetch.mockReset().mockRejectedValue(new TypeError('offline'));
    const lost = again.loadSession();
    await vi.runAllTimersAsync();
    expect(await lost).toEqual({ enabled: false, user: null, unknown: true });
    expect(fetch).toHaveBeenCalledTimes(3);
    // Not stuck for the life of the page: the next ask can settle it.
    fetch.mockReset().mockResolvedValue(Response.json({ enabled: true, user }));
    expect(await again.reloadSession()).toEqual({ enabled: true, user });
  });

  it('does not press a rate limit, and still knows when sign-in is really off', async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 429 }));
    vi.stubGlobal('fetch', fetch);
    expect((await (await load()).session.loadSession()).unknown).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
    vi.resetModules();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ enabled: false, user: null })),
    );
    expect(await (await load()).session.loadSession()).toEqual({ enabled: false, user: null });
  });

  it('turns a 401 into an expired session, and re-reads the lists after signing in again', async () => {
    let signedIn = true;
    let saves = [{ kind: 'article', id: 9, note: '舊註記', savedAt: '2026-12-01T00:00:00Z' }];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/auth/me') return Response.json({ enabled: true, user });
        return signedIn ? Response.json({ saves }) : Response.json({ error: 'sign in first' }, { status: 401 });
      }),
    );
    const { session, reader } = await load();
    expect(await reader.saves.get()).toHaveLength(1);
    signedIn = false;
    await expect(reader.setSave('article', 9, true, '新註記')).rejects.toMatchObject({ status: 401 });
    expect(await session.loadSession()).toEqual({ enabled: true, user: null, expired: true, previousUserId: user.id });
    // What was read stays; nothing pretends the reader has no saves.
    expect(await reader.saves.get()).toHaveLength(1);
    signedIn = true;
    saves = [];
    await session.reloadSession();
    expect(await reader.saves.get()).toEqual([]);
  });

  it('conceals a signed-in page until the latest tab return verifies the account, even without a 401', async () => {
    const tab = Object.assign(new EventTarget(), { visibilityState: 'visible' });
    vi.stubGlobal('document', tab);
    vi.stubGlobal('window', new EventTarget());
    const fetch = vi.fn<() => Promise<Response>>();
    vi.stubGlobal('fetch', fetch);
    const { session } = await load();
    fetch.mockResolvedValueOnce(Response.json({ enabled: true, user }));
    await session.loadSession();
    const old401 = session.onUnauthorized();
    let finish!: (result: Response) => void;
    fetch.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    tab.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('focus'));
    old401();
    expect(fetch).toHaveBeenCalledTimes(2);
    const first = session.reloadSession();
    expect((await session.loadSession()).checking).toBe(true);
    const other = { ...user, id: 702 };
    fetch.mockResolvedValueOnce(Response.json({ enabled: true, user: other }));
    window.dispatchEvent(new Event('blur'));
    window.dispatchEvent(new Event('focus'));
    expect(await session.reloadSession()).toEqual({ enabled: true, user: other });
    finish(Response.json({ enabled: true, user }));
    await first;
    expect(await session.loadSession()).toEqual({ enabled: true, user: other });
    fetch.mockResolvedValueOnce(new Response(null, { status: 429 }));
    tab.dispatchEvent(new Event('visibilitychange'));
    expect(await session.reloadSession()).toEqual({ enabled: false, user: null, unknown: true, previousUserId: other.id });
    fetch.mockResolvedValueOnce(Response.json({ enabled: true, user: other }));
    expect(await session.reloadSession()).toEqual({ enabled: true, user: other });
  });

  it('keeps settings unmounted after expiry until a foreground check verifies a reader', async () => {
    vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }));
    vi.stubGlobal('window', new EventTarget());
    const fetch = vi.fn<() => Promise<Response>>();
    vi.stubGlobal('fetch', fetch);
    const { session } = await load();
    fetch.mockResolvedValueOnce(Response.json({ enabled: true, user }));
    await session.loadSession();
    session.onUnauthorized()();
    fetch.mockResolvedValueOnce(new Response(null, { status: 429 }));
    window.dispatchEvent(new Event('focus'));
    expect(await session.reloadSession()).toEqual({ enabled: true, user: null, expired: true, previousUserId: user.id });
    fetch.mockResolvedValueOnce(Response.json({ enabled: true, user }));
    window.dispatchEvent(new Event('focus'));
    expect(await session.reloadSession()).toEqual({ enabled: true, user });
  });

  it('fails a read it could not make instead of answering "nothing saved"', async () => {
    let broken = true;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/auth/me') return Response.json({ enabled: true, user });
        return broken ? new Response(null, { status: 500 }) : Response.json({ saves: [] });
      }),
    );
    const { reader } = await load();
    await expect(reader.saves.get()).rejects.toMatchObject({ status: 500 });
    broken = false;
    expect(await reader.saves.get()).toEqual([]);
  });

  it('offers a removed save back with its note', async () => {
    const calls: unknown[] = [];
    let saves = [{ kind: 'event', id: 4128, note: '等後續', savedAt: '2026-12-01T00:00:00Z' }];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === '/auth/me') return Response.json({ enabled: true, user });
        if (init?.method === 'PUT') {
          const body = JSON.parse(String(init.body));
          calls.push(body);
          saves = body.saved ? [{ ...saves[0], ...body, savedAt: '2026-12-23T00:00:00Z' }] : [];
        }
        return Response.json({ saves });
      }),
    );
    const { reader, notice } = await load();
    await reader.saves.get();
    await reader.removeSave({ kind: 'event', id: 4128 });
    expect(await reader.saves.get()).toEqual([]);
    const offered = notice.currentNotices().at(-1);
    expect(offered?.action?.label).toBe('復原');
    await offered?.action?.run();
    expect(calls.at(-1)).toEqual({ kind: 'event', id: 4128, saved: true, note: '等後續' });
    expect((await reader.saves.get())?.[0].note).toBe('等後續');
  });

  it('hides one more outlet without dropping the ones already hidden', async () => {
    const put = vi.fn();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === '/auth/me') return Response.json({ enabled: true, user });
        if (init?.method === 'PUT') {
          const body = JSON.parse(String(init.body));
          put(body);
          return Response.json({ prefs: body });
        }
        return Response.json({ prefs: { hiddenMedia: ['cna'] } });
      }),
    );
    const { reader } = await load();
    // The list had not been read yet when the button was pressed.
    await reader.setHiddenMedia('udn', true);
    expect(put).toHaveBeenLastCalledWith({ hiddenMedia: ['cna', 'udn'] });
    await reader.setHiddenMedia('udn', false);
    expect(put).toHaveBeenLastCalledWith({ hiddenMedia: ['cna'] });
  });

  it('keeps return addresses on this site and within the length the gateway accepts', async () => {
    const { session } = await load();
    for (const bad of [
      'https://evil.example/',
      '//evil.example',
      '/\\evil.example',
      '/auth/logout',
      'tag',
      undefined,
      `/${'x'.repeat(600)}`,
    ])
      expect(session.localPath(bad)).toBeNull();
    expect(session.localPath('/tag/a/?camp=blue')).toBe('/tag/a/?camp=blue');
    const long = `/search/?q=${'x'.repeat(600)}`;
    expect(session.loginHref(long)).toBe(`/auth/google?next=${encodeURIComponent('/search/')}`);
    expect(session.loginHref('/tag/a/?camp=blue')).toBe(`/auth/google?next=${encodeURIComponent('/tag/a/?camp=blue')}`);
  });
});
