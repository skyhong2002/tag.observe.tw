import { RequestError, requestError } from './request';

// Type-ahead calls to the public API, which allows 60 requests a minute per
// address (docs/api.md) for everything the browser asks. The header search and
// the box on /my/following/ share that budget, so they share this: answers are
// kept for the page's life, and once the API says "too many", nothing is asked
// until it said to come back.

/** Pause after the last keystroke before asking. */
export const SUGGEST_DELAY_MS = 300;

const answers = new Map<string, Promise<unknown>>();
let pausedUntil = 0;

const limited = (seconds: number) => new RequestError(`查得太快了，建議清單暫停 ${seconds} 秒。`, 429);

export function suggestJson<T>(path: string, now = Date.now()): Promise<T> {
  const kept = answers.get(path) as Promise<T> | undefined;
  if (kept) return kept;
  if (now < pausedUntil) return Promise.reject(limited(Math.ceil((pausedUntil - now) / 1000)));
  const answer = (async () => {
    let response: Response;
    try {
      response = await fetch(path);
    } catch {
      throw requestError(null);
    }
    if (response.status === 429) {
      const seconds = Math.min(60, Math.max(5, Number(response.headers.get('retry-after')) || 60));
      pausedUntil = Date.now() + seconds * 1000;
      throw limited(seconds);
    }
    if (!response.ok) throw new RequestError('建議清單暫時沒有回應。', response.status);
    return (await response.json()) as T;
  })();
  if (answers.size > 300) answers.delete(answers.keys().next().value as string);
  answers.set(path, answer);
  // Not aborted when the reader types on: the answer is still good for this text.
  answer.catch(() => answers.delete(path));
  return answer;
}

/** Resolves after the typing pause, or rejects when the reader typed on. */
export const typingPause = (signal: AbortSignal, ms = SUGGEST_DELAY_MS) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(signal.reason);
    });
  });
