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
