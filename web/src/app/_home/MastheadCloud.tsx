import Link from 'next/link';
import { Suspense } from 'react';
import Logo from '@/components/Logo';
import RankingWordCloud from '@/components/RankingWordCloud';
import { fetchRanking, fetchTagAvatars, fetchTagVisuals } from '@/lib/api';
import { LOGO_MASK } from '@/lib/logo-mask.mts';
import styles from './home.module.css';
import SectionHead from './SectionHead';

// The ranking page's 正在發酵 cloud for all outlets without a media gate.
const HOME_CLOUD_HREF = '/ranking/?category=all&order=growth&gate=all';

// The masthead (the mark and the link to the ranking) sits
// in the middle of one of three canvases, picked by viewport width in
// home.module.css. The cloud's SVG scales with the frame, and so does the
// masthead: its sizes are canvas units times --u (frame width ÷ canvas width),
// so the two never drift apart. Each frame's max-width keeps the scale near 1,
// so a canvas is never blown up past ~1.2× on a wider screen.
interface Canvas {
  key: 'compact' | 'medium' | 'wide';
  width: number;
  height: number;
  /** Widest the frame may grow, in CSS px. */
  max: number;
  /** Mark size, the tagline's and the small lines' font sizes, in canvas units. */
  logo: number;
  tagline: number;
  small: number;
  sizes: { min: number; max: number; floor: number; budget: number; gap: number; markGap: number; scatter: number };
}
const CANVASES: Canvas[] = [
  {
    key: 'compact',
    width: 340,
    height: 300,
    max: 420,
    logo: 100,
    tagline: 0,
    small: 12,
    sizes: { min: 12, max: 27, floor: 12, budget: 0.9, gap: 7, markGap: 12, scatter: 900 },
  },
  {
    key: 'medium',
    width: 680,
    height: 280,
    max: 780,
    logo: 120,
    tagline: 14,
    small: 12,
    sizes: { min: 14, max: 36, floor: 14, budget: 0.85, gap: 10, markGap: 18, scatter: 1400 },
  },
  {
    key: 'wide',
    width: 1120,
    // Shorter than the medium canvas: on a desktop the day's events should start inside the first screen.
    height: 240,
    max: 1120,
    logo: 128,
    tagline: 14,
    small: 12,
    sizes: { min: 14, max: 44, floor: 14, budget: 0.8, gap: 14, markGap: 26, scatter: 2000 },
  },
];

/** The boxes the cloud keeps clear, matching the masthead's CSS: the mark (by its glyphs), a 3% gap, the
 *  tagline (line-height 1.6), 2 units, then the edition line and the link (line-height 1.7 each), with a
 *  little slack. The phone's cloud stands below the news and has the link only: its lines open the page. */
function stack({ logo, tagline: t, small: e }: Canvas) {
  const gap = logo * 0.03;
  const lines = t ? 1.6 * t + 2 + 1.7 * e : 0;
  const top = -(logo + gap + lines + 1.7 * e) / 2;
  const y1 = top + logo + gap;
  const y3 = y1 + lines;
  return {
    hole: { width: logo, height: logo, mask: LOGO_MASK, dy: top + logo / 2 },
    clear: [
      ...(t
        ? [
            { x: -5.2 * t, y: y1 - 1, width: 10.4 * t, height: 1.6 * t + 2 },
            { x: -5.6 * e, y: y1 + 1.6 * t + 1, width: 11.2 * e, height: 1.7 * e + 2 },
          ]
        : []),
      { x: -3.3 * e, y: y3 - 1, width: 6.6 * e, height: 1.7 * e + 2 },
    ],
  };
}

const canvasClass = { compact: styles.mastheadCloudCompact, medium: styles.mastheadCloudMedium, wide: styles.mastheadCloudWide };
const layouts = CANVASES.map((c) => ({
  width: c.width,
  height: c.height,
  className: canvasClass[c.key],
  sizes: { ...c.sizes, curve: 0.85, words: 30, irregular: 0.2, ...stack(c) },
}));
// Per-canvas numbers for the CSS, which picks one set per breakpoint.
const frameVars = Object.fromEntries(
  CANVASES.flatMap((c) => [
    [`--${c.key}-w`, c.width],
    [`--${c.key}-h`, c.height],
    [`--${c.key}-max`, `${c.max}px`],
    [`--${c.key}-logo`, c.logo],
    [`--${c.key}-t`, c.tagline],
    [`--${c.key}-e`, c.small],
  ]),
) as React.CSSProperties;

// At most 30 terms, the top rising ones; on a quiet day the day's top keywords
// by score make up the count in grey, sized below every rising term.
const WORDS = 30;
// Every word with a picture is drawn as it, its name in small type under it:
// people as their sketches (docs/tag-avatars.md), other tags as their place,
// logo or emoji (docs/tag-visuals.md). The rest stay words.

async function Cloud() {
  const [growth, score, avatars, visuals] = await Promise.all([
    fetchRanking('all', 'growth', 500, false, false, { gate: 'all' }).catch(() => null),
    fetchRanking('all', 'score', 500, false, false, { gate: 'all' }).catch(() => null),
    fetchTagAvatars().catch((): Record<string, string> => ({})),
    // Older gateways lack the route: words only.
    fetchTagVisuals().catch((): Awaited<ReturnType<typeof fetchTagVisuals>> => ({})),
  ]);
  if (!growth?.entries.length) return <span hidden className={styles.cloudUnavailable} />;
  const term = (e: (typeof growth.entries)[number]) => ({
    tag: e.tag,
    score: e.normalized,
    burst: e.burst,
    growth: e.signals?.growth ?? null,
    count: e.count,
    media: Object.keys(e.media).length,
    isNew: e.new,
  });
  const rising = growth.entries.map(term);
  const seen = new Set(rising.map((t) => t.tag));
  const top = rising.reduce((n, t) => Math.max(n, t.growth ?? 0), 0);
  const picture = (tag: string) => {
    const v = visuals[tag];
    if (avatars[tag]) return { avatar: avatars[tag] };
    if (v?.image) return { avatar: v.image, ...(v.aspect && v.aspect !== 1 ? { aspect: v.aspect } : {}) };
    return v?.emoji ? { emoji: v.emoji } : {};
  };
  const shown = rising.slice(0, WORDS).map((t) => ({ ...t, ...picture(t.tag) }));
  const floor = shown.reduce((n, t) => Math.min(n, t.growth ?? n), top);
  const others = (score?.entries ?? []).filter((e) => !seen.has(e.tag)).slice(0, WORDS - shown.length);
  const best = others[0]?.normalized || 1;
  const fillers = others.map((e) => ({ ...term(e), growth: null, quiet: true, weight: floor * (0.3 + 0.6 * (e.normalized / best)) }));
  return <RankingWordCloud mode="growth" canvases={layouts} terms={[...shown, ...fillers]} />;
}

/** What the site does and when it was put together, centred under its mark. */
export function MastheadLines({ edition }: { edition: string }) {
  return (
    <>
      <p className={styles.mastheadTagline}>同一件事，各家怎麼說</p>
      <p className={styles.edition}>{edition}</p>
    </>
  );
}

/** The site mark in the middle of the 正在發酵 cloud, the day's rising keywords
 *  packed around it: on top of the news on wide screens, below it on phones.
 *  SiteHeader hides its own wordmark on wide screens while #masthead is in view. */
export default function MastheadCloud({ edition }: { edition: string }) {
  return (
    <section className={styles.mastheadCloud} aria-label="正在升溫的關鍵字">
      <div className={styles.cloudHead}>
        <SectionHead title="正在升溫的關鍵字" />
      </div>
      <div className={styles.mastheadCloudFrame} style={frameVars} data-vital-region="home-growth-cloud">
        <Suspense fallback={null}>
          <Cloud />
        </Suspense>
        <div className={styles.mastheadCloudCentre}>
          <span id="masthead" className={styles.mastheadCloudLogo}>
            <Logo className={styles.mastheadCloudMark} />
          </span>
          <MastheadLines edition={edition} />
          <Link prefetch={false} href={HOME_CLOUD_HREF} className={styles.mastheadCloudLink}>
            升溫排行 →
          </Link>
        </div>
      </div>
    </section>
  );
}
