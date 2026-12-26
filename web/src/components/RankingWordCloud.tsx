import WordCloud, { type CloudCanvas } from '@/components/WordCloud';
import { count } from '@/lib/numbers';

// The ranking's keywords, sized by the selected score or growth measure.
// Rising keywords (爆發力 above 分數) take the site's accent like in the table;
// hovering or focusing a word opens a card with its numbers, and clicking goes
// to the tag page.

export interface RankingCloudTerm {
  tag: string;
  score: number;
  burst: number | null;
  growth?: number | null;
  count: number;
  media: number;
  isNew: boolean;
  /** Overrides the size measure; with `quiet`, a filler term drawn in grey between the coloured ones. */
  weight?: number;
  quiet?: boolean;
  /** Draw the tag as a picture instead of text: a person's sketch (docs/tag-avatars.md) or another tag's picture (docs/tag-visuals.md). */
  avatar?: string;
  /** …or as an emoji that is exactly the thing. */
  emoji?: string;
  /** The picture's width ÷ height when it is not square (a wordmark logo). */
  aspect?: number;
}

const rising = (t: RankingCloudTerm) => t.burst !== null && t.burst > t.score;

export default function RankingWordCloud({
  terms,
  mode = 'score',
  column = false,
  canvases,
}: {
  terms: RankingCloudTerm[];
  mode?: 'score' | 'growth';
  /** Lay out for the home page's ~760px column rather than the full page width. */
  column?: boolean;
  /** Explicit layouts, each shown by its own className, instead of the phone and wide canvases below. */
  canvases?: Array<CloudCanvas & { className: string }>;
}) {
  if (!terms.length) return null;
  // Smaller candidate sets need less canvas and a gentler size curve. The
  // dense 500-term profile stays the same in both modes.
  const fill = Math.min(1, terms.length / 250);
  // On a phone every cloud is at most square so the content below stays near the top.
  const compact = {
    width: 340,
    height: Math.round(Math.min(340, 240 + 100 * fill)),
    sizes: { min: 12, max: 26 + 8 * fill, floor: 12, budget: 1, curve: 0.9 + 0.7 * fill, words: 500 },
  };
  const wide = column
    ? {
        width: 760,
        height: Math.round(220 + 200 * fill),
        sizes: { min: 12, max: 40 + 10 * fill, floor: 12, budget: 0.8, curve: 0.8 + 0.7 * fill, words: 500 },
      }
    : {
        width: 1120,
        height: Math.round(155 + 85 * fill),
        sizes: { min: 12, max: 40 + 16 * fill, floor: 12, budget: 0.7, curve: 0.8 + 0.7 * fill, words: 500 },
      };
  // Bare on the page background, without a panel or caption.
  return (
    <WordCloud
      compact={compact}
      wide={wide}
      canvases={canvases}
      compactClassName="w-full"
      label="關鍵字文字雲"
      title="關鍵字文字雲"
      words={terms.map((t) => ({
        label: t.tag,
        count: t.weight ?? (mode === 'growth' ? (t.growth ?? 0) : t.score),
        href: `/tag/${encodeURIComponent(t.tag)}`,
        image: t.avatar,
        emoji: t.emoji,
        aspect: t.aspect,
        ariaLabel: `${t.tag}，${mode === 'growth' && !t.quiet ? `升溫量 ${t.growth?.toFixed(1) ?? '—'}` : `分數 ${t.score.toFixed(1)}`}，${count(t.count)} 篇`,
        tone: t.quiet ? 'stone' : rising(t) ? 'brand' : 'strong',
        card: {
          badge: t.isNew ? { text: '新上榜', tone: 'soft' } : undefined,
          rows: [
            ...(mode === 'growth' && !t.quiet ? [['升溫量', `+${t.growth?.toFixed(1) ?? '—'}`] as [string, string]] : []),
            ['分數', t.score.toFixed(1)],
            ['爆發力', t.burst?.toFixed(1) ?? '—'],
            ['篇數', `${count(t.count)} 篇 · ${t.media} 家媒體`],
          ],
        },
      }))}
    />
  );
}
