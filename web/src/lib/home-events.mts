import type { EventItem } from './event-types.mts';

// What the home page draws from the event table, for its server render and for
// the panels that recover in the browser when that render could not read it.

/** The events one camp is barely on, or pushing far harder than usual:
 *  today's event archive's 藍綠溫差 boiled down to a few lines per side. */
export interface CampGap {
  camp: 'blue' | 'green';
  title: string;
  items: EventItem[];
}
export function campGaps(events: EventItem[], perSide = 3): CampGap[] {
  const pick = (camp: 'blue' | 'green') =>
    events
      .filter((e) => e.coverage && (e.coverage.blindspot.includes(camp === 'blue' ? 'green' : 'blue') || e.coverage.tilt === camp))
      .sort((a, b) => {
        const spot = (e: EventItem) => (e.coverage?.blindspot.length ? 1 : 0);
        return spot(b) - spot(a) || Math.abs(b.coverage?.lean ?? 0) - Math.abs(a.coverage?.lean ?? 0);
      })
      .slice(0, perSide);
  return [
    { camp: 'green', title: '偏綠媒體多報、偏藍媒體少報', items: pick('green') },
    { camp: 'blue', title: '偏藍媒體多報、偏綠媒體少報', items: pick('blue') },
  ];
}

/** Both event panels of the home page miss the same read, so they wait for the same request. */
let inFlight: Promise<EventItem[]> | null = null;

/** This hour's events through the public API; an empty list is an answer, anything unreadable throws. */
export function fetchHomeEvents(fetcher: typeof fetch = fetch): Promise<EventItem[]> {
  inFlight ??= (async () => {
    const response = await fetcher('/api/v1/events?limit=24', {
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
      headers: { accept: 'application/json' },
    });
    if (!response.ok) throw new Error(`Home events: ${response.status}`);
    const data = (await response.json()) as { events?: EventItem[] };
    if (!Array.isArray(data.events)) throw new Error('Invalid events response');
    return data.events;
  })().finally(() => {
    inFlight = null;
  });
  return inFlight;
}
