/** Consistent on the server and in browsers with different ICU versions. */
const local = (date: Date) => new Date(date.getTime() + 8 * 3600e3).toISOString();

export function taipeiTime(iso: string, full = false) {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return '—';
  const stamp = local(date);
  // An earlier year's news needs the year even in compact listings.
  const first = full || stamp.slice(0, 4) !== local(new Date()).slice(0, 4) ? 0 : 5;
  return stamp.slice(first, 16).replace('T', ' ').replaceAll('-', '/');
}
export const taipeiDayLabel = (iso: string) => taipeiTime(iso, true).slice(0, 10);

/** 2026-11-13, a calendar day the API sends, as 2026/11/13. */
export const dayText = (day: string) => day.slice(0, 10).replaceAll('-', '/');
/** The same without the year, for days next to each other: 11/13. */
export const shortDay = (day: string) => dayText(day).slice(5);
export const weekdayOf = (day: string) => '日一二三四五六'[new Date(`${day.slice(0, 10)}T00:00:00Z`).getUTCDay()];
/** An instant's Taipei calendar day as the API writes days: 2026-11-13. */
export const taipeiDayKey = (iso: string) => local(new Date(iso)).slice(0, 10);
/** 11/06（五） */
export const dayWithWeekday = (day: string) => `${shortDay(day)}（${weekdayOf(day)}）`;
