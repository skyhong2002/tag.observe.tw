// What a failed call to the gateway means, in words a reader can act on. The
// API answers in English for programs (docs/api.md, app/src/reader/validate.ts)
// and that contract stays; only the pages translate it.

/** A failed call. `message` is ready to print; `status` is null when no answer came back. */
export class RequestError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
  ) {
    super(message);
    this.name = 'RequestError';
  }
}

const KNOWN: Array<[RegExp, string]> = [
  [/^sign in first/, '登入已過期，請重新登入。'],
  [/^admins only/, '這個動作只開放給管理員。'],
  [/^same-origin requests only/, '瀏覽器沒有說明這次動作來自本站，所以沒有執行。請重新整理頁面後再試。'],
  [/^no such article/, '這篇文章已不在本站。'],
  [/^no such event/, '這個事件已不在本站。'],
  [/^no such key/, '這把金鑰已經撤銷。'],
  [/^no such report/, '這則回報已經不存在。'],
  [/^no such user/, '這個帳號已經不存在。'],
  [/^no such group/, '這個群組已經不存在，請重新載入清單。'],
  [/^no such (candidate|picture|image)|^no picture/, '這張圖已經被撤下，請重新載入。'],
  [/^no such submission/, '這筆投稿已經不存在。'],
  [/^no active generated rules/, '目前沒有使用中的 AI 規則。'],
  [/^unknown media/, '本站沒有收錄這家媒體。'],
  [/^(a tag is|tag must be) 1–(\d+)/, '標籤要有 1 到 $2 個字，不能含控制字元。'],
  [/^tag too long/, '標籤太長了，最多 60 字。'],
  [/^name must be 2–40/, '名字要有 2 到 40 個字。'],
  [/^(note|message) must be at most (\d+)/, '文字太長了，最多 $2 字。'],
  [/^message: say what is wrong/, '請寫下哪裡不對。'],
  [/^tags: list/, '請至少填一個標籤。'],
  [/^tags must be at most (\d+)/, '標籤太多了，最多 $1 個。'],
  [/^each tag is at most (\d+)/, '有標籤太長了，每個最多 $1 字。'],
  [/^label: name the key \(at most (\d+)/, '請填寫金鑰用途，最多 $1 字。'],
  [/^label must be 1–(\d+)/, '名稱要有 1 到 $1 個字。'],
  [/^(group exists|another group has this name)/, '已經有同名的群組。'],
  [/^hiddenMedia must list at most (\d+)/, '最多隱藏 $1 家媒體。'],
  [/^cannot change your own role/, '不能更改自己的權限。'],
  [/^listed in TAG_ADMIN_EMAILS/, '這位管理員寫在伺服器設定裡，不能在這裡更改。'],
];

function byStatus(status: number | null): string {
  if (status === null) return '連不上伺服器，請確認網路連線後再試。';
  if (status === 401) return '登入已過期，請重新登入。';
  if (status === 403) return '這個帳號沒有權限做這個動作。';
  if (status === 404) return '找不到這筆資料，可能已經被移除。';
  if (status === 409) return '資料剛被更新過，請重新載入後再試。';
  if (status === 413) return '內容太大，請縮小後再試。';
  if (status === 429) return '請求太頻繁，請等一分鐘再試。';
  if (status < 500) return '伺服器沒有接受這次的內容，請檢查後再試。';
  return '伺服器暫時沒有回應，請稍後再試。';
}

/** Chinese server messages pass through (they are written for readers); known English ones are translated. */
export function requestError(status: number | null, serverMessage?: unknown): RequestError {
  const text = typeof serverMessage === 'string' ? serverMessage.trim() : '';
  if (/\p{Script=Han}/u.test(text)) return new RequestError(text, status);
  for (const [pattern, message] of KNOWN) {
    const match = pattern.exec(text);
    if (match)
      return new RequestError(
        message.replace(/\$(\d)/g, (_, n) => match[Number(n)] ?? ''),
        status,
      );
  }
  return new RequestError(byStatus(status), status);
}

/** Whatever was thrown, as something to print. */
export const asRequestError = (error: unknown) => (error instanceof RequestError ? error : requestError(null));

/** Reads give up after this long instead of saying 載入中 for ever; writes are never cut short. */
const READ_TIMEOUT_MS = 30_000;

/** A JSON call from the browser to this site; throws RequestError. */
export async function requestJson<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let response: Response;
  const read = (init.method ?? 'GET') === 'GET';
  try {
    response = await fetch(path, {
      method: init.method ?? 'GET',
      cache: 'no-store',
      credentials: 'same-origin',
      ...(read ? { signal: AbortSignal.timeout(READ_TIMEOUT_MS) } : {}),
      ...(init.body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(init.body) }),
    });
  } catch (error) {
    if ((error as Error)?.name === 'TimeoutError') throw new RequestError('伺服器太久沒有回應，請再試一次。', null);
    throw requestError(null);
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) throw requestError(response.status, (body as { error?: unknown } | null)?.error);
  // A 200 whose body was cut off is a failure too, not an empty answer.
  if (body === null) throw requestError(502);
  return body as T;
}
