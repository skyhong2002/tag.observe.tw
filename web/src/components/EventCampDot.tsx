import { CAMP_FILL, CAMP_LABEL } from '@/components/CampBar';
import type { Camp } from '@/lib/event-thread.mts';

export const CAMP_TEXT: Record<Camp, string> = {
  blue: 'text-blue-700 dark:text-blue-300',
  green: 'text-emerald-700 dark:text-emerald-300',
  other: 'text-zinc-600 dark:text-zinc-400',
};
export const CAMP_LONG: Record<Camp, string> = { blue: '偏藍媒體', green: '偏綠媒體', other: '其他媒體' };
export function CampDot({ camp, labelled = true, size = 'h-2 w-2' }: { camp: Camp; labelled?: boolean; size?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-medium ${CAMP_TEXT[camp]}`}>
      <span className={`inline-block shrink-0 rounded-full ${size} ${CAMP_FILL[camp]}`} title={CAMP_LONG[camp]} aria-hidden />
      {labelled && CAMP_LABEL[camp]}
    </span>
  );
}
