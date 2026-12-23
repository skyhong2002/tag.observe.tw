import type { CampOutlet, DemoCamp } from './camp-share.mts';

// The home page's camp list and the outlets behind each segment; used by the
// server render and by the panel that recovers in the browser.

export const DEMO_CAMPS: Array<{ key: DemoCamp; label: string; short: string }> = [
  { key: 'green', label: '綠營傾向', short: '綠' },
  { key: 'other', label: '其他', short: '其他' },
  { key: 'blue', label: '藍營傾向', short: '藍' },
];

/** The rows of /api/v1/media-stats this needs. */
export interface MediaStatRow {
  media: string;
  title: string;
  icon: string | null;
  category: string | null;
  camp?: DemoCamp;
  last24h: number;
  status: string;
}
/**
 * Outlets behind each segment: every blue/green outlet (inactive ones too, so
 * the lists are complete), and for 未列藍綠 the other news outlets that are
 * crawled, matching the news ranking the counts come from.
 */
export function campOutlets(rows: MediaStatRow[]): Record<DemoCamp, CampOutlet[]> {
  const out: Record<DemoCamp, CampOutlet[]> = { green: [], other: [], blue: [] };
  for (const r of rows) {
    const camp = r.camp ?? 'other';
    if (camp === 'other' && (r.category !== 'news' || r.status === 'disabled')) continue;
    out[camp].push({ media: r.media, title: r.title, icon: r.icon, last24h: r.last24h, active: r.last24h > 0 });
  }
  for (const list of Object.values(out)) list.sort((a, b) => b.last24h - a.last24h || a.media.localeCompare(b.media));
  return out;
}
