import type { JournalistIndex, JournalistSummary } from './journalists';

const TOP = 6;
export interface JournalistBrief {
  hours: number;
  totals: { journalists: number; articles: number; credited: number };
  top: JournalistSummary[];
}

export const journalistBrief = (data: Pick<JournalistIndex, 'hours' | 'totals' | 'journalists'>): JournalistBrief => ({
  hours: data.hours,
  totals: data.totals,
  top: data.journalists.slice(0, TOP),
});

/** The panel's own read through the public API, when the server render could not make it. */
export async function fetchHomeJournalists(signal: AbortSignal, fetcher: typeof fetch = fetch): Promise<JournalistBrief> {
  const response = await fetcher(`/api/v1/journalists?hours=48&threshold=0.65&limit=${TOP}`, {
    cache: 'no-store',
    signal,
    headers: { accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`Home journalists: ${response.status}`);
  const data = (await response.json()) as JournalistIndex;
  if (!Array.isArray(data.journalists)) throw new Error('Invalid journalists response');
  return journalistBrief(data);
}
