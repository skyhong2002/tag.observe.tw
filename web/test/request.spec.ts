import { afterEach, describe, expect, it, vi } from 'vitest';
import { RequestError, requestError, requestJson } from '../src/lib/request.ts';

afterEach(() => vi.unstubAllGlobals());

describe('what a failed call says', () => {
  it('translates the messages readers can meet and passes Chinese ones through', () => {
    const cases: Array<[number, string | undefined, string]> = [
      [401, 'sign in first', '登入已過期，請重新登入。'],
      [404, 'no such article', '這篇文章已不在本站。'],
      [404, 'no such event', '這個事件已不在本站。'],
      [400, 'label: name the key (at most 64 characters)', '請填寫金鑰用途，最多 64 字。'],
      [400, 'message: say what is wrong', '請寫下哪裡不對。'],
      [400, 'note must be at most 500 characters', '文字太長了，最多 500 字。'],
      [409, '最多追蹤 200 項', '最多追蹤 200 項'],
      [500, 'Internal Server Error', '伺服器暫時沒有回應，請稍後再試。'],
      [429, 'Too Many Requests', '請求太頻繁，請等一分鐘再試。'],
      [404, undefined, '找不到這筆資料，可能已經被移除。'],
    ];
    for (const [status, message, said] of cases) expect(requestError(status, message).message).toBe(said);
    // Anything unknown still ends up in Chinese.
    for (const status of [400, 403, 409, 413, 418, 500, 502, 503, null])
      expect(requestError(status, 'Something new in English').message).toMatch(/^[^A-Za-z]+$/);
  });

  it('tells no answer, a bad answer and a cut-off answer apart from data', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    fetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(requestJson('/auth/me/saves')).rejects.toMatchObject({
      status: null,
      message: '連不上伺服器，請確認網路連線後再試。',
    });
    fetch.mockRejectedValueOnce(new DOMException('timed out', 'TimeoutError'));
    await expect(requestJson('/auth/me/saves')).rejects.toMatchObject({ message: '伺服器太久沒有回應，請再試一次。' });
    fetch.mockResolvedValueOnce(new Response('<html>502</html>', { status: 502 }));
    await expect(requestJson('/auth/me/saves')).rejects.toMatchObject({ status: 502 });
    fetch.mockResolvedValueOnce(new Response('{"saves":[', { status: 200 }));
    await expect(requestJson('/auth/me/saves')).rejects.toBeInstanceOf(RequestError);
    fetch.mockResolvedValueOnce(Response.json({ saves: [] }));
    expect(await requestJson('/auth/me/saves')).toEqual({ saves: [] });
  });

  it('gives reads a time limit and never cuts a write short', async () => {
    const fetch = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({}));
    vi.stubGlobal('fetch', fetch);
    await requestJson('/auth/me/feed');
    await requestJson('/auth/me/saves', { method: 'PUT', body: {} });
    expect(fetch.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
    expect(fetch.mock.calls[1][1]?.signal).toBeUndefined();
  });
});
