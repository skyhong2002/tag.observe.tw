import { wholePercentages } from '@/lib/camp-share.mts';
import type { Camp, CampBaseline, EventCoverage } from '@/lib/pages';

// Ground.news-style camp presentation for one event: a single coverage line
// on cards ("偏藍 62% · 13 家"), a split bar, the window's baseline shown once
// above the table (BaselineBar), and the two badges a
// reader needs to know about: a tilt (one camp writing far more than usual)
// and a blind spot (one camp barely there at all).

export const CAMP_LABEL: Record<Camp, string> = { blue: '偏藍', green: '偏綠', other: '其他' };
export const CAMP_FILL: Record<Camp, string> = {
  blue: 'bg-blue-600 dark:bg-blue-500',
  green: 'bg-emerald-600 dark:bg-emerald-500',
  other: 'bg-zinc-600',
};
// The labelled bar needs at least 4.5:1 against its small white text in both themes.
const CAMP_LABEL_FILL: Record<Camp, string> = { blue: 'bg-blue-700', green: 'bg-emerald-700', other: 'bg-zinc-600' };
const CAMP_TEXT: Record<Camp, string> = {
  blue: 'text-blue-700 dark:text-blue-300',
  green: 'text-emerald-700 dark:text-emerald-300',
  other: 'text-zinc-600 dark:text-zinc-400',
};

/** The camps' outlet counts, as a badge's hover text; the rules are in the footer notes. */
const campCounts = (c: EventCoverage) => (['green', 'other', 'blue'] as const).map((k) => `${CAMP_LABEL[k]} ${c.camps[k]} 家`).join('、');

/** The one badge worth showing, blind spot first since it is the stronger claim. */
export function CampBadge({ c, className = '' }: { c: EventCoverage; className?: string }) {
  const spot = c.blindspot[0];
  if (spot) {
    const n = c.camps[spot];
    return (
      <span
        className={`inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-px text-xs font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-200 ${className}`}
        title={campCounts(c)}
      >
        盲點：{CAMP_LABEL[spot]}
        {n === 0 ? '沒有報導' : `只有 ${n} 家`}
      </span>
    );
  }
  if (c.tilt) {
    return (
      <span
        className={`inline-flex rounded px-1.5 py-px text-xs font-medium ${
          c.tilt === 'blue'
            ? 'bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-200'
            : 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200'
        } ${className}`}
        title={campCounts(c)}
      >
        {CAMP_LABEL[c.tilt]}重點
      </span>
    );
  }
  return null;
}

/** Mini three-segment bar (綠、其他、藍) by outlet count, same order as FullBar,
 *  followed by the two camps' shares in words so the split never rests on colour alone. */
export function SplitBar({ c, width = 'w-20', labelled = true }: { c: EventCoverage; width?: string; labelled?: boolean }) {
  const order: Camp[] = ['green', 'other', 'blue'];
  const total = order.reduce((n, k) => n + c.camps[k], 0);
  if (!total) return null;
  const text = order.map((k) => `${CAMP_LABEL[k]} ${c.camps[k]} 家`).join('、');
  const pct = (k: Camp) => Math.round((c.camps[k] / total) * 100);
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5" title={text}>
      {labelled && <span className="text-xs text-zinc-600 dark:text-zinc-400">媒體家數占比</span>}
      <span className="sr-only">{text}</span>
      <span className={`inline-flex h-2 ${width} shrink-0 overflow-hidden rounded-full`} aria-hidden>
        {order
          .filter((k) => c.camps[k] > 0)
          .map((k) => (
            <span key={k} className={CAMP_FILL[k]} style={{ flexGrow: c.camps[k] }} />
          ))}
      </span>
      {labelled && (
        <span className="whitespace-nowrap text-xs tabular-nums leading-none" aria-hidden>
          <span className={CAMP_TEXT.green}>偏綠 {pct('green')}%</span>
          <span className="text-zinc-600 dark:text-zinc-400">・</span>
          <span className={CAMP_TEXT.blue}>偏藍 {pct('blue')}%</span>
        </span>
      )}
    </span>
  );
}

/** The card line: the bar, plus a badge only when the gap is large. */
export function CampLine({ c, compact = false }: { c: EventCoverage; compact?: boolean }) {
  const order: Camp[] = ['green', 'other', 'blue'];
  if (!order.some((k) => c.camps[k] > 0)) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
      <SplitBar c={c} width={compact ? 'w-14' : 'w-20'} />
      <CampBadge c={c} />
    </span>
  );
}

/** Three segments with labels, as on the home page, for the lead tier. */
export function FullBar({ c, unit = '家' }: { c: EventCoverage; unit?: '家' | '篇' }) {
  const order: Camp[] = ['green', 'other', 'blue'];
  const total = order.reduce((n, k) => n + c.camps[k], 0);
  if (!total) return null;
  const text = order.map((k) => `${CAMP_LABEL[k]} ${c.camps[k]} ${unit}`).join('、');
  const pct = (k: Camp) => Math.round((c.camps[k] / total) * 100);
  // A segment too narrow for its label still gets its share in words, below the bar.
  const unlabelled = order.some((k) => c.camps[k] > 0 && c.camps[k] / total < 0.18);
  const bar = (
    <div className="flex h-5 w-full overflow-hidden rounded text-xs font-medium text-white" title={text}>
      <span className="sr-only">{text}</span>
      {order
        .filter((k) => c.camps[k] > 0)
        .map((k) => (
          <span
            key={k}
            className={`flex items-center justify-center overflow-hidden whitespace-nowrap ${CAMP_LABEL_FILL[k]}`}
            style={{ flexGrow: c.camps[k] }}
            aria-hidden
          >
            {c.camps[k] / total >= 0.18 && `${CAMP_LABEL[k]} ${pct(k)}%`}
          </span>
        ))}
    </div>
  );

  return (
    <div className="space-y-1">
      <p className="text-xs text-zinc-600 dark:text-zinc-400">{unit === '篇' ? '報導這件事的篇數占比' : '報導這件事的媒體家數占比'}</p>
      {bar}
      {unlabelled && (
        <p className="flex flex-wrap gap-x-3 text-xs tabular-nums" aria-hidden>
          {order.map((k) => (
            <span key={k} className={CAMP_TEXT[k]}>
              {CAMP_LABEL[k]} {pct(k)}%
            </span>
          ))}
        </p>
      )}
    </div>
  );
}

/** The period's reference split, shown once above the table: what share of all
 *  reports each camp files, and how many outlets each has, so a card's split can be judged. */
export function BaselineBar({ b, label = '過去 24 小時' }: { b: CampBaseline; label?: string }) {
  const order: Camp[] = ['green', 'other', 'blue'];
  const total = order.reduce((n, k) => n + b.articles[k], 0);
  if (!total) return null;
  const shares = wholePercentages(order.map((k) => b.articles[k]));
  const text = order.map((k, i) => `${CAMP_LABEL[k]} ${shares[i]}%（${b.outlets[k]} 家、${b.articles[k].toLocaleString()} 篇）`).join('、');
  const outlets = order.reduce((n, k) => n + b.outlets[k], 0);
  return (
    <div className="space-y-1">
      <dl className="grid gap-x-6 gap-y-1 text-xs leading-5 text-zinc-600 sm:grid-cols-[auto_auto] sm:justify-start dark:text-zinc-400">
        <div className="flex flex-wrap items-center gap-x-2">
          <dt>
            {label}全部收錄媒體 {outlets} 家的篇數占比
          </dt>
          <dd className="flex flex-wrap items-center gap-x-2">
            <span className="flex h-2.5 w-28 overflow-hidden rounded-full" title={text} aria-hidden>
              {order.map((k) => (
                <span key={k} className={CAMP_FILL[k]} style={{ flexGrow: b.articles[k] }} />
              ))}
            </span>
            <span className="tabular-nums">
              {order.map((k, i) => (
                <span key={k} className={`${CAMP_TEXT[k]} mr-2 whitespace-nowrap`}>
                  {CAMP_LABEL[k]} {shares[i]}%
                </span>
              ))}
            </span>
          </dd>
        </div>
        <div className="flex flex-wrap items-center gap-x-2">
          <dt>有發稿的媒體家數</dt>
          <dd className="tabular-nums">
            {order.map((k) => (
              <span key={k} className={`${CAMP_TEXT[k]} mr-2 whitespace-nowrap`}>
                {CAMP_LABEL[k]} {b.outlets[k]} 家
              </span>
            ))}
          </dd>
        </div>
      </dl>
      <p className="text-xs leading-5 text-zinc-600 dark:text-zinc-400">
        首頁的占比只算固定名單裡的「新聞媒體」，家數較少，所以和這裡不同。
      </p>
    </div>
  );
}
