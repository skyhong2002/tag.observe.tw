import Link from 'next/link';
import { CAMP_LABEL } from '@/components/CampBar';
import MediaHoverLink from '@/components/MediaHoverLink';
import Phrases from '@/components/Phrases';
import SourceLink from '@/components/SourceLink';
import { distinctivePairParts } from '@/lib/headline-emphasis.mts';
import { partRanges } from '@/lib/phrases.mts';
import { articleHref } from '@/lib/reading.mts';

// One story, one headline from a green-leaning and one from a blue-leaning
// outlet, always in that order, the one or two phrases only it uses underlined.
// The home page, the event table and the event page all show it this way.

export interface PairSide {
  id?: number | null;
  media: string;
  /** The outlet's name as readers know it. */
  name: string;
  title: string;
  url: string;
  /** Printed after the outlet, already formatted. */
  time?: string;
}

const EDGE: Record<'green' | 'blue', string> = {
  green: 'border-emerald-600 dark:border-emerald-500',
  blue: 'border-blue-600 dark:border-blue-500',
};
const TEXT: Record<'green' | 'blue', string> = {
  green: 'text-emerald-700 dark:text-emerald-300',
  blue: 'text-blue-700 dark:text-blue-300',
};

function Side({
  camp,
  side,
  parts,
  words,
}: {
  camp: 'green' | 'blue';
  side: PairSide | null;
  parts?: { text: string; different: boolean }[];
  words?: readonly string[];
}) {
  if (!side)
    return (
      <div className={`min-w-0 border-l-[3px] pl-3 text-sm text-zinc-600 dark:text-zinc-400 ${EDGE[camp]}`}>
        <span className={`font-medium ${TEXT[camp]}`}>{CAMP_LABEL[camp]}</span>　目前沒有可對照的標題
      </div>
    );
  return (
    <div className={`news-row border-l-[3px] pl-3 ${EDGE[camp]}`} data-camp-side={camp}>
      {/* Camp, outlet and time share one line; the 44 px tap area overlaps the blank around it. */}
      <p className="flex min-h-6 flex-wrap items-center gap-x-1.5 text-[13px] leading-6 text-zinc-600 dark:text-zinc-400">
        <span className={`font-semibold ${TEXT[camp]}`}>{CAMP_LABEL[camp]}</span>
        <MediaHoverLink media={side.media} title={side.name} icon={14} className="max-lg:-my-2.5 pointer-coarse:-my-2.5 hover:underline">
          {side.name}
        </MediaHoverLink>
        {side.time && <span className="tabular-nums">{side.time}</span>}
      </p>
      <p className="mt-0.5 text-base font-medium leading-6">
        <Link prefetch={false} href={articleHref(side)} className="hover:text-brand-700 dark:hover:text-brand-400">
          <Phrases
            text={side.title}
            words={words}
            marks={parts && partRanges(parts)}
            markClass="underline decoration-zinc-500 decoration-2 underline-offset-4 dark:decoration-zinc-400"
          />
        </Link>
      </p>
      <SourceLink url={side.url} showUrl />
    </div>
  );
}

export default function CampPair({
  green,
  blue,
  stacked = false,
  words,
}: {
  green: PairSide | null;
  blue: PairSide | null;
  /** One above the other at every width, for narrow columns. */
  stacked?: boolean;
  /** The event's keywords, kept whole when a headline wraps. */
  words?: readonly string[];
}) {
  if (!green && !blue) return null;
  const diff = green && blue ? distinctivePairParts(green.title, blue.title, words) : null;
  return (
    <div className={`grid grid-cols-1 gap-x-5 gap-y-4 ${stacked ? '' : 'sm:grid-cols-2'}`}>
      <Side camp="green" side={green} parts={diff?.[0]} words={words} />
      <Side camp="blue" side={blue} parts={diff?.[1]} words={words} />
    </div>
  );
}
