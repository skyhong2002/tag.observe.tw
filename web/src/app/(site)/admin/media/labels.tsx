import { externalTag } from '@/components/MediaTagChips';
export const categoryName = (key: string, label: string) => (key === 'blue' ? '偏藍' : key === 'green' ? '偏綠' : externalTag(label));
export type Definition = { key: string; label: string; sort: number };
export type Outlet = {
  media: string;
  title: string;
  icon: string | null;
  /** Camp keys (blue/green), the only labels edited in tag. */
  categories: string[];
  /** Tags from site.observe.tw, read-only here (GET /auth/admin/media*). */
  tags?: string[];
  /** Domains those tags come from. */
  tagDomains?: string[];
  /** Label edits (GET /auth/admin/media only). */
  edits?: { count: number; lastAt: string; lastBy: string } | null;
  /** The main host's robots.txt as last read (GET /auth/admin/media only). */
  robots?: { host: string; status: RobotsStatus; googleOnly: boolean; checkedAt: string } | null;
  /** Live generated crawl rules (GET /auth/admin/media only). */
  generatedRules?: { revision: number; trigger: RuleTrigger } | null;
};
export type RobotsStatus = 'allowed' | 'missing' | 'partial' | 'disallowed' | 'unreachable';
export type RuleTrigger = 'listing' | 'body' | 'tags' | 'new-source';

// robots.txt is recorded and shown, not obeyed (jobs/robots-job.ts).
export const ROBOTS: Record<RobotsStatus, { label: string; className: string; sort: number }> = {
  allowed: { label: '允許', className: '', sort: 0 },
  missing: { label: '無檔案（視為允許）', className: '', sort: 1 },
  partial: { label: '部分路徑限制', className: '', sort: 2 },
  unreachable: { label: '讀不到', className: 'text-amber-700 dark:text-amber-400', sort: 3 },
  disallowed: { label: '禁止', className: 'text-red-700 dark:text-red-400', sort: 4 },
};
export const robotsLabel = (r: { status: RobotsStatus; googleOnly: boolean }) =>
  r.status === 'disallowed' && r.googleOnly ? '只允許 Google' : ROBOTS[r.status].label;
export const TRIGGERS: Record<RuleTrigger, string> = {
  listing: '列表失效',
  body: '內文抽不到',
  tags: '缺標籤',
  'new-source': '新來源',
};

// Camp labels keep the site's blue/green; every other label is neutral.
const tone: Record<string, string> = {
  blue: 'border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-200',
  green: 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
};
const neutral = 'border-zinc-300 bg-zinc-50 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200';

export function LabelChip({ keyName, label }: { keyName: string; label: string }) {
  return <span className={`rounded-full border px-2 py-0.5 text-xs ${tone[keyName] ?? neutral}`}>{categoryName(keyName, label)}</span>;
}

/** Toggle chip: filled while selected. */
export function LabelToggle({ def, on, onToggle }: { def: Pick<Definition, 'key' | 'label'>; on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onToggle}
      className={`min-h-9 rounded-full border px-3 text-sm transition-colors ${
        on
          ? `${tone[def.key] ?? 'border-brand-700 bg-brand-700 text-white'} font-medium`
          : 'border-dashed border-zinc-300 text-zinc-600 hover:border-zinc-500 dark:border-zinc-700 dark:text-zinc-400'
      }`}
    >
      {on ? '✓ ' : '+ '}
      {categoryName(def.key, def.label)}
    </button>
  );
}

export function OutletIcon({ outlet, size = 20 }: { outlet: Pick<Outlet, 'icon'>; size?: number }) {
  return outlet.icon ? (
    <img src={outlet.icon} alt="" width={size} height={size} className="shrink-0 rounded-sm" />
  ) : (
    <span className="inline-block shrink-0 rounded-sm bg-zinc-200 dark:bg-zinc-700" style={{ width: size, height: size }} />
  );
}
