import Link from 'next/link';

// One outlet's tags as chips: the camp (kept in tag) first, then the tags from
// site.observe.tw, each linking to that filter on /media/, then a link to
// edit them on site.observe.tw (the domains are in its tooltip). The same
// chip styles are used in the /media/ table.

const chip = 'shrink-0 whitespace-nowrap rounded px-1.5 py-px text-xs font-medium ring-1 ring-inset';
export const tagChip = `${chip} bg-zinc-100 text-zinc-700 ring-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:ring-zinc-700`;
export const campChip = {
  blue: `${chip} bg-blue-50 text-blue-800 ring-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:ring-blue-800`,
  green: `${chip} bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-800`,
};
/** Tags from site.observe.tw; its 泛藍／泛綠 is not this site's 偏藍／偏綠. */
export const isLeaningTag = (label: string) => /^泛[藍綠]$/.test(label);
export const externalTag = (label: string) => (isLeaningTag(label) ? `${label}（網站雷達）` : label);
const CAMP_LABELS = { blue: '偏藍', green: '偏綠' };
const linkHover = 'hover:ring-zinc-400 dark:hover:ring-zinc-500';

export default function MediaTagChips({
  camp,
  labels,
  domains = [],
}: {
  camp: 'blue' | 'green' | 'other';
  labels: Array<{ key: string; label: string }>;
  /** Domains the tags come from, the main one first. */
  domains?: string[];
}) {
  const main = domains[0];
  const from = `標籤來自網站雷達，可到該網域的頁面投票修改：${domains.join('、')}`;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1.5">
      {camp !== 'other' && (
        <>
          <span className="text-xs text-zinc-600 dark:text-zinc-400">本站判定的傾向</span>
          <Link
            href={`/media/?camp=${camp}`}
            title="首頁、事件頁的藍綠對照用的固定名單，由本站維護；依據見本頁的資料來源與計算方式"
            className={`mr-2 inline-flex items-center ${campChip[camp]} ${linkHover}`}
          >
            {CAMP_LABELS[camp]}
          </Link>
        </>
      )}
      {labels.length > 0 && <span className="text-xs text-zinc-600 dark:text-zinc-400">其他標籤</span>}
      {labels.map((l) => (
        <Link key={l.key} href={`/media/?tag=${encodeURIComponent(l.key)}`} className={`inline-flex items-center ${tagChip} ${linkHover}`}>
          {externalTag(l.label)}
        </Link>
      ))}
      {camp === 'other' && !labels.length && <span className="text-xs text-zinc-600 dark:text-zinc-400">尚無標籤</span>}
      {main && (
        <a
          href={`https://site.observe.tw/site/${encodeURIComponent(main)}/#tags`}
          title={from}
          className="ml-1 whitespace-nowrap text-xs text-brand-700 underline decoration-brand-300 underline-offset-2 hover:text-brand-800 dark:text-brand-400 dark:decoration-brand-700"
        >
          編輯標籤
        </a>
      )}
    </div>
  );
}
