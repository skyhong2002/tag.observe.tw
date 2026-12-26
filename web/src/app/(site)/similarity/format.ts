import type { SimilarityData } from '@/lib/similarity';
import { taipeiTime } from '@/lib/taipei-time';

export const number = (value: number) => value.toLocaleString('zh-TW');
export const taipei = (iso: string) => taipeiTime(iso, true);
export const hoursLabel = (hours: number) => (hours === 168 ? '7 天' : `${hours} 小時`);
export function periodLabel(data: SimilarityData) {
  if (!data.days) return `最近 ${hoursLabel(data.hours ?? 48)}`;
  const { from, to } = data.days;
  return from === to ? from.replaceAll('-', '/') : `${from.replaceAll('-', '/')}–${to.replaceAll('-', '/')}`;
}
