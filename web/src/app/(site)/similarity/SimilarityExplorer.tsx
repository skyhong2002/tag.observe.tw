'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { type FormEvent, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AuthorCredits from '@/components/AuthorCredits';
import ErrorState from '@/components/ErrorState';
import FilterSuggestInput from '@/components/FilterSuggestInput';
import MediaGraphLoading from '@/components/MediaGraphLoading';
import MediaHoverLink from '@/components/MediaHoverLink';
import MethodLink from '@/components/MethodLink';
import OutletPicker from '@/components/OutletPicker';
import PhoneDisclosure from '@/components/PhoneDisclosure';
import SectionTabs from '@/components/SectionTabs';
import SourceLink from '@/components/SourceLink';
import TabButtons from '@/components/TabButtons';
import { VersionCompare } from '@/components/VersionDiff';
import { primaryAction, quietAction, secondaryAction } from '@/lib/action-styles';
import { ATTRIBUTION_RELATION_LABEL, attributionRole } from '@/lib/author-display.mts';
import { edgeCategory, edgeHasArrow } from '@/lib/graph-edge-style.mts';
import { type CitationDirection, type GraphSelection, highlightedRelationship } from '@/lib/graph-evidence.mts';
import { availableGraphTags, filterGraphMedia, type GraphFilters, graphEvidenceScope, type MediaTag } from '@/lib/graph-filters.mts';
import { type MediaCamps, nodeArticleCounts } from '@/lib/media-graph.mts';
import { delayLabel, originSummary } from '@/lib/relation-label.mts';
import { readGraphState, relationshipQuery } from '@/lib/relationship-query.mts';
import {
  type EvidenceQuery,
  fetchEvidence,
  MAX_RANGE_DAYS,
  PERIOD_HOURS,
  periodQuery,
  type SimilarityArticle,
  type SimilarityData,
  type SimilarityEdge,
  type SimilarityEvidence,
  type SimilarityPeriod,
} from '@/lib/similarity';
import { evidenceItems, type StoryOrigin } from '@/lib/story-origins.mts';
import type { TaiwanReaders } from '@/lib/traffic-comparison.mts';
import EvidenceMoreFilters, { clearMoreFilters, moreFilterCount } from './EvidenceMoreFilters';
import { hoursLabel, number, periodLabel, taipei } from './format';
import MediaComparison from './MediaComparison';

const views = [
  ['media', '媒體總覽'],
  ['evidence', '新聞對照'],
] as const;
type View = (typeof views)[number][0];

const SimilarityGraph = dynamic(() => import('@/components/SimilarityGraph'), {
  ssr: false,
  loading: () => <MediaGraphLoading />,
});
const panel = 'rounded-xl border border-zinc-300 bg-white dark:border-zinc-800 dark:bg-zinc-900';
const control = 'mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950';
const inlineControl = 'rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-950';
const linkStyle = 'text-brand-700 hover:underline dark:text-brand-400';
const taipeiDay = (iso: string) => new Date(Date.parse(iso) + 8 * 3600_000).toISOString().slice(0, 10);
const campOptions = [
  ['all', '全部'],
  ['blue', '偏藍'],
  ['green', '偏綠'],
  ['other', '其他'],
] as const;
const rangeDays = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86400e3) + 1;

/** One article: outlet, time and byline together, then the headline and its address. */
function ArticleLine({ article, badge, dim = false }: { article: SimilarityArticle; badge?: string; dim?: boolean }) {
  const when = Number.isFinite(Date.parse(article.publishedAt)) ? taipei(article.publishedAt) : '刊登時間未取得';
  return (
    <div className={`flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 ${dim ? 'text-zinc-600 dark:text-zinc-400' : ''}`}>
      <span className="flex shrink-0 items-baseline gap-1.5 text-xs">
        {badge && <span className="rounded bg-zinc-200 px-1 py-px text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">{badge}</span>}
        <MediaHoverLink media={article.media} className={`${linkStyle} font-medium`}>
          {article.mediaTitle}
        </MediaHoverLink>
        {article.countryCode !== 'TW' && <span className="text-zinc-600 dark:text-zinc-400">{article.country}</span>}
      </span>
      <Link
        href={`/article/${article.id}/`}
        className="news-title order-1 w-full min-w-0 text-sm font-medium leading-6 hover:text-brand-700 dark:hover:text-brand-400"
      >
        {article.title}
      </Link>
      <span className="shrink-0 text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
        <time dateTime={article.publishedAt}>{when}</time>
        {article.authors.length > 0 && (
          <AuthorCredits credits={article.authors} media={article.media} attributions={article.attributions} />
        )}{' '}
      </span>
      <div className="order-1 w-full min-w-0">
        <SourceLink url={article.url} label={`${article.mediaTitle} 原文`} showUrl />
      </div>
    </div>
  );
}

/** A quoted passage clamped to two lines, with a toggle only when it actually overflows. */
function Passage({ lead, text }: { lead: ReactNode; text: string }) {
  const [full, setFull] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && !full) setOverflows(el.scrollHeight > el.clientHeight + 1);
  }, [full]);
  return (
    <div className="flex items-start gap-3 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
      <p ref={ref} className={`min-w-0 flex-1 break-words ${full ? '' : 'line-clamp-2'}`}>
        {lead} {text}
      </p>
      {(overflows || full) && (
        <button type="button" onClick={() => setFull((value) => !value)} aria-expanded={full} className={quietAction}>
          {full ? '收合' : '展開'}
        </button>
      )}
    </div>
  );
}

function CitationEvidence({ article, source }: { article: SimilarityArticle; source: SimilarityArticle['attributions'][number] }) {
  return (
    <article className="news-row min-w-0 space-y-1 py-3">
      <ArticleLine article={article} />
      <Passage
        lead={
          <span className="font-medium text-violet-700 dark:text-violet-400">
            {attributionRole(source)} {source.name}（{source.country}）
          </span>
        }
        text={source.evidence}
      />
    </article>
  );
}

/** One side's heading: role, outlet, time (with the delay on the later side) and byline. */
function VersionHead({ role, article, delay }: { role: string; article: SimilarityArticle; delay?: string }) {
  return (
    <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-zinc-600 dark:text-zinc-400">
      <span className="rounded bg-zinc-200 px-1.5 py-px text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">{role}</span>
      <MediaHoverLink media={article.media} className={`${linkStyle} font-medium`}>
        {article.mediaTitle}
      </MediaHoverLink>
      {article.countryCode !== 'TW' && <span>{article.country}</span>}
      <time dateTime={article.publishedAt} className="tabular-nums">
        {Number.isFinite(Date.parse(article.publishedAt)) ? taipei(article.publishedAt) : '刊登時間未取得'}
      </time>
      {delay && <span className="text-zinc-700 dark:text-zinc-300">{delay}</span>}
      {article.authors.length > 0 && <AuthorCredits credits={article.authors} media={article.media} attributions={article.attributions} />}
    </span>
  );
}

function OriginEvidence({ origin }: { origin: StoryOrigin }) {
  const { article, source, group, directPair, diff } = origin;
  const [showGroup, setShowGroup] = useState(false);
  const [showPairs, setShowPairs] = useState(false);
  const toggle = quietAction;
  const { sentence, roles } = originSummary(directPair?.relation, directPair, article, source);
  return (
    <article className="news-row min-w-0 space-y-2 py-4" data-testid="story-origin" data-source-id={source.id} data-article-id={article.id}>
      <p className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
        {sentence}
        {directPair && (
          <span className="font-normal text-zinc-600 dark:text-zinc-400"> · 相似度 {(directPair.score * 100).toFixed(1)}%</span>
        )}
      </p>
      <VersionCompare
        heads={[
          <VersionHead key="earlier" role={roles[0]} article={source} />,
          <VersionHead key="later" role={roles[1]} article={article} delay={delayLabel(source.publishedAt, article.publishedAt)} />,
        ]}
        originals={[source.url, article.url]}
        links={[
          { href: `/article/${source.id}/`, title: source.title },
          { href: `/article/${article.id}/`, title: article.title },
        ]}
        title={diff?.title}
        body={diff?.body}
      />
      {directPair ? (
        <blockquote className="border-l-2 border-brand-400 bg-zinc-50 px-3 py-2 text-sm leading-6 dark:bg-zinc-900">
          <p className="mb-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">
            {diff?.originalPassage
              ? `共同段落 · 保留${source.mediaTitle}的原文標點`
              : '共同段落 · 比對時已移除標點和空白，英文字母轉為小寫'}
          </p>
          {diff?.originalPassage ?? directPair.evidence}
        </blockquote>
      ) : (
        <p className="text-xs leading-5 text-zinc-600 dark:text-zinc-400">
          這兩篇沒有直接比對分數，不能推定彼此相似或稿源。
          <MethodLink />
        </p>
      )}
      <p className="flex flex-wrap gap-x-4 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
        <button type="button" onClick={() => setShowGroup((value) => !value)} aria-expanded={showGroup} className={toggle}>
          {showGroup ? '收合' : `同一則新聞共 ${number(group.articles.length)} 篇`}
          {!showGroup && group.tiedFirst > 1 && `（${group.tiedFirst} 篇同時最早）`}
        </button>
        {group.pairCount > 1 && (
          <button type="button" onClick={() => setShowPairs((value) => !value)} aria-expanded={showPairs} className={toggle}>
            {showPairs ? '收合配對' : `${number(group.pairCount)} 組相似配對`}
          </button>
        )}
      </p>
      {showGroup && (
        <div className="space-y-2 rounded-lg bg-zinc-50 p-3 text-xs dark:bg-zinc-950">
          <p className="text-zinc-600 dark:text-zinc-400">完整分組，包含未顯示在圖上的媒體。</p>
          <ol className="max-h-80 space-y-1 overflow-y-auto">
            {group.articles.map((member) => (
              <li key={member.id}>
                <ArticleLine article={member} badge={member.id === group.source?.id ? '展示代表' : undefined} />
              </li>
            ))}
          </ol>
        </div>
      )}
      {showPairs && (
        <div className="max-h-80 space-y-3 overflow-y-auto rounded-lg bg-zinc-50 p-3 text-xs dark:bg-zinc-950">
          {group.pairCount > group.pairs.length && (
            <p className="text-zinc-600 dark:text-zinc-400">
              共 {number(group.pairCount)} 組，顯示分數最高的 {number(group.pairs.length)} 組。
            </p>
          )}
          {group.pairs.map((pair) => (
            <div key={pair.id} className="space-y-0.5">
              <p>
                <Link href={`/article/${pair.a.id}/`} className={linkStyle}>
                  {pair.a.mediaTitle}
                </Link>{' '}
                ↔{' '}
                <Link href={`/article/${pair.b.id}/`} className={linkStyle}>
                  {pair.b.mediaTitle}
                </Link>{' '}
                · {(pair.score * 100).toFixed(1)}%
              </p>
              <p className="break-words leading-5 text-zinc-600 dark:text-zinc-400">{pair.evidence}</p>
            </div>
          ))}
        </div>
      )}
    </article>
  );
}

/** Period picker for the filter bar. */
function PeriodControls({ data }: { data: SimilarityData }) {
  const router = useRouter();
  const [period, setPeriod] = useState(data.days ? 'range' : String(data.hours ?? 48));
  const [from, setFrom] = useState(data.days?.from ?? taipeiDay(data.from));
  const [to, setTo] = useState(data.days?.to ?? taipeiDay(data.to));
  const range = period === 'range';
  const rangeError = !range
    ? ''
    : !from || !to
      ? '請選擇開始與結束日期。'
      : from > to
        ? '開始日期不能晚於結束日期。'
        : rangeDays(from, to) > MAX_RANGE_DAYS
          ? `日期範圍最多 ${MAX_RANGE_DAYS} 天。`
          : '';
  const go = (selected: SimilarityPeriod, value: number) => {
    const params = relationshipQuery(new URLSearchParams(window.location.search));
    for (const key of ['hours', 'from', 'to', 'page']) params.delete(key);
    for (const [key, item] of periodQuery(selected, value)) params.set(key, item);
    router.push(`/similarity/?${params}`);
  };
  const submitRange = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!rangeError) go({ from, to }, data.threshold);
  };
  return (
    <>
      <label className="flex items-center gap-2">
        <span className="shrink-0">期間</span>
        <select
          value={period}
          onChange={(event) => {
            setPeriod(event.target.value);
            if (event.target.value !== 'range') go({ hours: Number(event.target.value) }, data.threshold);
          }}
          className={`${inlineControl} w-40`}
        >
          {PERIOD_HOURS.map((hours) => (
            <option key={hours} value={hours}>
              最近 {hoursLabel(hours)}
            </option>
          ))}
          <option value="range">自訂日期範圍</option>
        </select>
      </label>
      {range && (
        <form onSubmit={submitRange} className="flex flex-wrap items-center gap-2" aria-label="自訂日期範圍（台北時間）">
          <input
            type="date"
            aria-label="開始日期"
            value={from}
            max={to || undefined}
            onChange={(event) => setFrom(event.target.value)}
            required
            className={inlineControl}
          />
          <span aria-hidden="true">–</span>
          <input
            type="date"
            aria-label="結束日期"
            value={to}
            min={from || undefined}
            onChange={(event) => setTo(event.target.value)}
            required
            className={inlineControl}
          />
          <button type="submit" disabled={!!rangeError} className={primaryAction}>
            套用
          </button>
          <span
            className={rangeError ? 'text-red-600 dark:text-red-400' : 'text-zinc-600 dark:text-zinc-400'}
            role={rangeError ? 'alert' : undefined}
          >
            {rangeError || `台北時間整日，共 ${rangeDays(from, to)} 天`}
          </span>
        </form>
      )}
    </>
  );
}

/** A small dropdown panel under a filter-bar button; closes on an outside click or Escape. */
function Popover({ label, active = false, children }: { label: string; active?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (event: Event) => {
      const details = ref.current;
      if (!details?.open) return;
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !details.contains(event.target as Node)) details.open = false;
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, []);
  return (
    <details ref={ref} className="sm:relative">
      <summary
        className={`${inlineControl} flex cursor-pointer list-none items-center gap-1 [&::-webkit-details-marker]:hidden ${active ? 'border-brand-600 text-brand-800 dark:border-brand-500 dark:text-brand-300' : ''}`}
      >
        {label} <span aria-hidden="true">▾</span>
      </summary>
      <div className="absolute left-0 max-sm:left-2 z-20 mt-1 w-72 space-y-3 rounded-lg border border-zinc-200 bg-white p-3 shadow-lg dark:border-zinc-700 dark:bg-zinc-900">
        {children}
      </div>
    </details>
  );
}

/** The similarity threshold, tucked under 進階. */
function ThresholdControl({ data }: { data: SimilarityData }) {
  const router = useRouter();
  const [threshold, setThreshold] = useState(String(data.threshold));
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const params = relationshipQuery(new URLSearchParams(window.location.search));
    params.set('threshold', threshold);
    params.delete('page');
    router.push(`/similarity/?${params}`);
  };
  return (
    <Popover label="進階" active={data.threshold !== 0.65}>
      <form onSubmit={submit} className="space-y-2">
        <label className="block">
          內文相似度門檻
          <input
            type="number"
            min="0.5"
            max="1"
            step="0.01"
            value={threshold}
            onChange={(event) => setThreshold(event.target.value)}
            required
            className={control}
          />
        </label>
        <p className="text-xs leading-5 text-zinc-600 dark:text-zinc-400">0.5–1，預設 0.65</p>
        <button type="submit" className={primaryAction}>
          套用
        </button>
      </form>
    </Popover>
  );
}

type EvidenceState = { key: string; data: SimilarityEvidence | null; error: boolean };
const emptyEvidence: SimilarityEvidence = { total: 0, page: 0, pageSize: 20, hiddenSources: 0, items: [], articles: {}, groups: {} };

type EdgeKey = { kind: string; source: string; target: string; relation?: string; directed?: boolean };
const sameEdge = (a: EdgeKey, b: EdgeKey) =>
  a.kind === b.kind && a.source === b.source && a.target === b.target && a.relation === b.relation && a.directed === b.directed;

/** What one line stands for, in words: the kinds of the legend, and for two outlets joined by several lines, which one this is. */
function tieText(edge: SimilarityEdge, name: (id: string) => string) {
  if (edge.kind === 'citation') return '寫明引用來源';
  const category = edgeCategory(edge);
  if (category === 'same-byline') return '不同媒體刊登同一署名';
  if (category === 'attributed') return edge.directed ? `內文相近，${name(edge.source)}有寫來源` : '內文相近，兩家都有寫來源';
  return edge.directed ? `內文相近，沒有寫來源，${name(edge.target)}先刊` : '內文相近，沒有寫來源，先後不明';
}

export default function SimilarityExplorer({
  data,
  camps,
  tags,
  readers,
}: {
  data: SimilarityData;
  camps: MediaCamps;
  tags: MediaTag[];
  /** Estimated Taiwan visits per media id (/media/traffic/'s 台灣月造訪 column). */
  readers: Record<string, TaiwanReaders>;
}) {
  // Keep the tab in the URL so the browser's back button steps between tabs.
  const searchParams = useSearchParams();
  // Media pages link here with `node` to open one outlet's relationships.
  const state = readGraphState(new URLSearchParams(searchParams.toString()));
  const updateUrl = useCallback((patch: Record<string, string | number | undefined>, replace = false) => {
    const params = relationshipQuery(new URLSearchParams(window.location.search));
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined || value === '') params.delete(key);
      else params.set(key, String(value));
    }
    const url = `${window.location.pathname}${params.size ? `?${params}` : ''}${window.location.hash}`;
    if (url !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
      if (replace) window.history.replaceState(null, '', url);
      else window.history.pushState(null, '', url);
    }
  }, []);
  const linkedNode = searchParams.get('node');
  const linkedEdge = data.edges.find(
    (edge) =>
      edge.kind === searchParams.get('edgeKind') &&
      edge.source === searchParams.get('source') &&
      edge.target === searchParams.get('target') &&
      (!searchParams.has('edgeRelation') || edge.relation === searchParams.get('edgeRelation')) &&
      (!searchParams.has('edgeDirected') || String(edge.directed) === searchParams.get('edgeDirected')),
  );
  const selection: GraphSelection = linkedEdge
    ? { edge: linkedEdge }
    : linkedNode && data.nodes.some((node) => node.id === linkedNode)
      ? { node: linkedNode }
      : null;
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const query = matchMedia('(width < 40rem)');
    const sync = () => setPhone(query.matches);
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);
  const initialFilters: GraphFilters = { limit: phone && !searchParams.has('limit') ? 10 : state.limit, camp: state.camp, tag: state.tag };
  const inScope = filterGraphMedia(data.nodes, data.edges, camps, tags, initialFilters).nodes;
  const linkedIds = linkedEdge ? [linkedEdge.source, linkedEdge.target] : linkedNode ? [linkedNode] : [];
  const { camp: campFilter, tag: tagFilter } = initialFilters;
  const limitFilter = linkedIds.some((id) => !inScope.some((node) => node.id === id)) ? 0 : initialFilters.limit;
  // The same object while nothing in it changes. The outlets on the graph follow from it, and the
  // graph rebuilds itself for new ones: a mere re-render (the line count under it changes on every
  // hover) must not tear it down under the pointer.
  const filters: GraphFilters = useMemo(
    () => ({ limit: limitFilter, camp: campFilter, tag: tagFilter }),
    [limitFilter, campFilter, tagFilter],
  );
  const mode = state.mode;
  const showAll = state.showAll;
  const dashboard = useRef<HTMLDivElement>(null);
  const fullscreenButton = useRef<HTMLElement | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    const changed = () => setFullscreen(document.fullscreenElement === dashboard.current);
    document.addEventListener('fullscreenchange', changed);
    return () => document.removeEventListener('fullscreenchange', changed);
  }, []);
  useEffect(() => {
    if (!fullscreen) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const closeFullscreen = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.fullscreenElement) {
        setFullscreen(false);
        fullscreenButton.current?.focus();
      }
    };
    document.addEventListener('keydown', closeFullscreen);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', closeFullscreen);
    };
  }, [fullscreen]);
  const toggleFullscreen = async () => {
    if (fullscreen) {
      if (document.fullscreenElement === dashboard.current) await document.exitFullscreen();
      else setFullscreen(false);
      fullscreenButton.current?.focus();
    } else {
      fullscreenButton.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      // iPhone and embedded browsers may not support native element fullscreen.
      try {
        await dashboard.current?.requestFullscreen();
      } catch {
        /* Use the full-window view below. */
      }
      setFullscreen(true);
    }
  };
  const view: View = views.find(([value]) => value === searchParams.get('view'))?.[0] ?? 'media';
  const setView = (next: View) => updateUrl({ view: next });
  const [query, setQuery] = useState(state.q);
  const searchText = state.q;
  const applied = useRef(state.q);
  useEffect(() => {
    setQuery(searchText);
    applied.current = searchText;
  }, [searchText]);
  // Search after typing pauses; the page resets together with the applied text.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (applied.current === query) return;
      applied.current = query;
      updateUrl({ q: query, page: undefined }, true);
    }, 300);
    return () => clearTimeout(timer);
  }, [query, updateUrl]);
  const direction = state.direction;
  const page = state.page;
  const setDirection = (next: CitationDirection) => updateUrl({ direction: next, page: undefined });
  const setPage = (next: number) => updateUrl({ page: next || undefined });
  const browser = useRef<HTMLElement>(null);
  const byId = useMemo(() => new Map(data.nodes.map((node) => [node.id, node])), [data.nodes]);
  const availableTags = useMemo(
    () => availableGraphTags(data.nodes, data.edges, camps, tags, filters, mode),
    [data.nodes, data.edges, camps, tags, filters, mode],
  );
  const graph = useMemo(
    () => filterGraphMedia(data.nodes, data.edges, camps, tags, filters),
    [data.nodes, data.edges, camps, tags, filters],
  );
  const scopedData = useMemo(() => graphEvidenceScope(data, graph.nodes, graph.focus), [data, graph.nodes, graph.focus]);
  const counts = useMemo(() => nodeArticleCounts(data.nodes), [data.nodes]);
  const updateFilters = (next: Partial<GraphFilters>, nextMode = mode) => {
    const updated = { ...filters, ...next };
    if (updated.tag && !availableGraphTags(data.nodes, data.edges, camps, tags, updated, nextMode).some((tag) => tag.id === updated.tag))
      updated.tag = '';
    updateUrl({
      ...updated,
      mode: nextMode,
      node: undefined,
      edgeKind: undefined,
      source: undefined,
      target: undefined,
      edgeRelation: undefined,
      edgeDirected: undefined,
      page: undefined,
    });
  };
  const updateMode = (next: typeof mode) => updateUrl({ mode: next, page: undefined });
  const nodes = graph.nodes;
  const filterLabel =
    [
      filters.camp !== 'all' ? campOptions.find(([value]) => value === filters.camp)?.[1] : '',
      availableTags.find((tag) => tag.id === filters.tag)?.label,
    ]
      .filter(Boolean)
      .join(' · ') || '篩選';
  const edges = useMemo(() => graph.edges.filter((e) => mode === 'all' || e.kind === mode), [graph.edges, mode]);
  const busiest = useMemo(() => [...edges].sort((x, y) => y.count - x.count).slice(0, 5), [edges]);
  const isBusiest = (edge: (typeof edges)[number]) => !!selection && 'edge' in selection && sameEdge(edge, selection.edge);
  const nodeName = (id: string) => data.nodes.find((node) => node.id === id)?.name ?? id;
  const [visibleCount, setVisibleCount] = useState(0);
  const selectionPatch = (value: GraphSelection) => ({
    node: value && 'node' in value ? value.node : undefined,
    edgeKind: value && 'edge' in value ? value.edge.kind : undefined,
    source: value && 'edge' in value ? value.edge.source : undefined,
    target: value && 'edge' in value ? value.edge.target : undefined,
    edgeRelation: value && 'edge' in value ? value.edge.relation : undefined,
    edgeDirected: value && 'edge' in value && value.edge.directed !== undefined ? String(value.edge.directed) : undefined,
    // A link to a small outlet shows every outlet so that it is there. Keep that when the selection
    // changes: dropping back to the first 30 would rebuild the graph and take most outlets away.
    ...(filters.limit !== initialFilters.limit && { limit: filters.limit }),
  });
  const select = (value: GraphSelection) =>
    updateUrl({
      ...selectionPatch(value),
      page: undefined,
      view: 'evidence',
    });
  // A new array makes a suggestion box search again and drop the row the keyboard is on.
  const suggested = useMemo(
    () => graph.nodes.map((node) => ({ value: node.name, media: node.external ? undefined : node.id, hint: '媒體' })),
    [graph.nodes],
  );
  // One page of evidence from the full index for the media on screen; refetched when any filter changes.
  const relationFilter = state.relation;
  const [retry, setRetry] = useState(0);
  const requestKey = JSON.stringify({
    period: periodQuery(data.days ? data.days : { hours: data.hours ?? 48 }, data.threshold).toString(),
    query: {
      mode,
      relation: mode !== 'citation' && relationFilter !== 'all' ? relationFilter : undefined,
      node: selection && 'node' in selection ? selection.node : undefined,
      edge:
        selection && 'edge' in selection
          ? {
              kind: selection.edge.kind,
              source: selection.edge.source,
              target: selection.edge.target,
              relation: selection.edge.relation,
              directed: selection.edge.directed,
            }
          : undefined,
      direction: selection && 'node' in selection ? direction : 'all',
      scope: graph.nodes.map((node) => node.id),
      focus: graph.focus ? [...graph.focus] : undefined,
      q: searchText.trim(),
      page,
      minScore: state.minScore ?? undefined,
      maxScore: state.maxScore ?? undefined,
      bylines: state.bylines === 'all' ? undefined : state.bylines,
      gap: state.gap === 'all' ? undefined : state.gap,
      minGroup: state.minGroup || undefined,
      sort: state.sort === 'score' ? 'score' : undefined,
    } satisfies EvidenceQuery,
    retry,
  });
  const [evidenceState, setEvidenceState] = useState<EvidenceState>({ key: '', data: null, error: false });
  useEffect(() => {
    if (view !== 'evidence') return;
    const { period, query } = JSON.parse(requestKey) as { period: string; query: EvidenceQuery };
    // An empty graph has nothing to compare; an empty scope would mean "no limit" to the API.
    if (!query.scope?.length) {
      setEvidenceState({ key: requestKey, data: { ...emptyEvidence }, error: false });
      return;
    }
    const params = new URLSearchParams(period);
    const evidencePeriod: SimilarityPeriod = params.has('hours')
      ? { hours: Number(params.get('hours')) }
      : { from: params.get('from') ?? '', to: params.get('to') ?? '' };
    const controller = new AbortController();
    fetchEvidence(evidencePeriod, Number(params.get('threshold')), query, controller.signal).then(
      (result) => setEvidenceState({ key: requestKey, data: result, error: false }),
      () => {
        if (!controller.signal.aborted) setEvidenceState((current) => ({ key: requestKey, data: current.data, error: true }));
      },
    );
    return () => controller.abort();
  }, [view, requestKey]);
  const evidence = evidenceState.data;
  const evidenceLoading = evidenceState.key !== requestKey;
  const evidenceError = !evidenceLoading && evidenceState.error;
  const evidenceList = useMemo(() => (evidence ? evidenceItems(evidence) : []), [evidence]);
  const total = evidence?.total ?? 0;
  const pageSize = evidence?.pageSize ?? 20;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = evidence?.page ?? 0;
  const hiddenSources = evidence?.hiddenSources ?? 0;
  const selectedTitle =
    selection && 'node' in selection
      ? byId.get(selection.node)?.name
      : selection && 'edge' in selection
        ? `${byId.get(selection.edge.target)?.name} ${edgeHasArrow(selection.edge) ? '→' : '↔'} ${byId.get(selection.edge.source)?.name}`
        : '圖上全部媒體';
  const pickedPair = linkedEdge ? selectedTitle : undefined;
  const pickable = useMemo(
    () => [
      // A pair picked on the graph stays listed so the box can show it.
      ...(pickedPair ? [{ media: '__edge__', name: pickedPair, noIcon: true }] : []),
      ...graph.nodes.map((node) => ({ media: node.id, name: node.name, count: node.articles, noIcon: node.external })),
    ],
    [graph.nodes, pickedPair],
  );
  const highlightedCount = selection ? edges.filter((edge) => highlightedRelationship(edge, selection)).length : 0;
  const openBrowser = () => browser.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
  const selectedNode = selection && 'node' in selection ? data.nodes.find((node) => node.id === selection.node) : null;
  const selectedCounts = selection && 'node' in selection ? counts.get(selection.node) : null;

  return (
    <div
      ref={dashboard}
      data-similarity-dashboard
      data-fullscreen={fullscreen}
      className={fullscreen ? 'fixed inset-0 z-50 h-dvh w-full overflow-hidden bg-white dark:bg-zinc-950' : 'space-y-6'}
    >
      <div className={`flex min-h-[420px] flex-col gap-3 ${fullscreen ? 'h-full' : 'sm:min-h-[54rem] sm:h-[calc(100svh-112px)]'}`}>
        {!fullscreen && (
          <header className="shrink-0 space-y-2">
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">媒體關係圖</h1>
            <SectionTabs
              here="/similarity/"
              query={relationshipQuery({
                ...Object.fromEntries(searchParams),
                ...Object.fromEntries(periodQuery(data.days ?? { hours: data.hours ?? 48 }, data.threshold)),
              }).toString()}
            />
            <div>
              <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                {periodLabel(data)} · 圖上 {nodes.length} 家／共 {graph.available} 家 · {number(data.index.analyzed)} 篇已比對
              </p>
            </div>
          </header>
        )}
        <section
          aria-label="媒體關係儀表板"
          className={`${fullscreen ? '' : panel} flex min-h-0 flex-1 flex-col overflow-hidden bg-gradient-to-b from-zinc-50/60 to-white dark:from-zinc-900 dark:to-zinc-950`}
        >
          {!fullscreen && (
            <fieldset
              aria-label="圖表篩選"
              className="relative flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-zinc-100 px-3 py-2 text-xs dark:border-zinc-800"
            >
              <PeriodControls data={data} />
              <label className="flex items-center gap-2">
                <span className="shrink-0 max-sm:sr-only">{filters.tag ? '分類媒體數' : '顯示媒體數'}</span>
                <select
                  value={filters.limit}
                  onChange={(event) => updateFilters({ limit: Number(event.target.value) })}
                  className={`${inlineControl} w-28 max-sm:w-32`}
                >
                  {[10, 20, 30, 50, 100, 0].map((limit) => (
                    <option key={limit} value={limit}>
                      {limit ? `前 ${limit} 家` : '全部媒體'}
                    </option>
                  ))}
                </select>
              </label>
              <Popover label={filterLabel} active={filters.camp !== 'all' || !!filters.tag}>
                <label className="block">
                  藍綠分類
                  <select
                    value={filters.camp}
                    onChange={(event) => updateFilters({ camp: event.target.value as GraphFilters['camp'] })}
                    className={control}
                  >
                    {campOptions.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  媒體標籤
                  <select value={filters.tag} onChange={(event) => updateFilters({ tag: event.target.value })} className={control}>
                    <option value="">全部標籤</option>
                    {availableTags.map((tag) => (
                      <option key={tag.id} value={tag.id}>
                        {tag.label}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="text-xs leading-5 text-zinc-600 dark:text-zinc-400">依本期納入分析篇數排序</p>
                {(filters.camp !== 'all' || filters.tag) && (
                  <button type="button" onClick={() => updateFilters({ camp: 'all', tag: '' })} className={quietAction}>
                    清除篩選
                  </button>
                )}
              </Popover>
              <ThresholdControl data={data} />
            </fieldset>
          )}
          {!fullscreen && (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-zinc-100 px-3 py-2 dark:border-zinc-800">
              <TabButtons
                label="關係顯示"
                options={[
                  ['all', '全部關係'],
                  ['similarity', '內文相似'],
                  ['citation', ATTRIBUTION_RELATION_LABEL],
                ]}
                value={mode}
                onChange={updateMode}
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  aria-pressed={showAll}
                  onClick={() => updateUrl({ showAll: showAll ? undefined : '1' })}
                  className={secondaryAction}
                >
                  {showAll ? '回到主要連線' : '顯示全部連線'}
                </button>
                <button type="button" onClick={openBrowser} className={quietAction}>
                  媒體比較 ↓
                </button>
              </div>
            </div>
          )}
          {/* On a phone the busiest pairs in words come before the drawing, where crossing lines hide who is linked to whom. */}
          {!fullscreen && phone && busiest.length > 0 && (
            <section aria-labelledby="busiest-pairs" className="border-b border-zinc-200 px-3 py-3 dark:border-zinc-800">
              <h2 id="busiest-pairs" className="text-sm font-semibold">
                最多的 {busiest.length} 組關係
              </h2>
              <ol className="mt-1 divide-y divide-zinc-200 dark:divide-zinc-800">
                {busiest.map((edge) => (
                  <li key={`${edge.kind}:${edge.relation}:${edge.directed}:${edge.source}:${edge.target}`}>
                    <button
                      type="button"
                      aria-pressed={isBusiest(edge)}
                      onClick={() => select({ edge })}
                      className="-mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm aria-pressed:bg-brand-50 aria-pressed:text-brand-800 dark:aria-pressed:bg-brand-950 dark:aria-pressed:text-brand-300"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="font-medium">
                          {nodeName(edge.source)} {edge.kind === 'citation' ? '引用' : '和'} {nodeName(edge.target)}
                        </span>
                        <span className="block text-xs text-zinc-600 dark:text-zinc-400">{tieText(edge, nodeName)}</span>
                      </span>
                      <span className="shrink-0 tabular-nums">
                        {edge.count.toLocaleString('zh-TW')} {edge.kind === 'citation' ? '篇' : '組'}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
              {busiest.some(isBusiest) && (
                <button type="button" onClick={openBrowser} className={`${quietAction} mt-1`}>
                  看選取這組的文章對照 ↓
                </button>
              )}
            </section>
          )}
          <div
            className={`relative min-h-0 flex-1 ${fullscreen ? '' : 'max-sm:h-[28rem] max-sm:flex-none sm:min-h-[26rem]'}`}
            data-testid="media-graph-frame"
          >
            <SimilarityGraph
              nodes={nodes}
              edges={edges}
              layoutEdges={graph.edges}
              camps={camps}
              data={data}
              showAll={showAll}
              onVisibleCount={setVisibleCount}
              onSelect={select}
              selection={selection}
              fullscreen={fullscreen}
              onToggleFullscreen={toggleFullscreen}
            />
          </div>
          {!fullscreen && (
            <div className="shrink-0 border-t border-zinc-200 px-4 py-2 text-sm text-zinc-700 dark:border-zinc-800 dark:text-zinc-300">
              {/* One height with or without a selection: the graph fills what is left above, and a taller
                  line would squeeze it, moving every outlet under the pointer that just picked one. */}
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 sm:h-11 sm:flex-nowrap">
                <strong className="shrink-0 tabular-nums">
                  顯示 {nodes.length ? visibleCount : 0}／{edges.length} 條連線
                </strong>
                {selection ? (
                  <>
                    <span className="min-w-0 sm:line-clamp-2 leading-5">
                      已選取 {selectedTitle} · 相關連線 {highlightedCount} 條
                    </span>
                    <button type="button" onClick={() => select(null)} className={`${quietAction} shrink-0`}>
                      清除選取
                    </button>
                  </>
                ) : (
                  <span className="min-w-0 sm:line-clamp-2 leading-5">
                    {!showAll && '先看篇數或配對數最多的 14 條。'}點媒體看其他連線與原文，放大可分開靠近的圖示。
                  </span>
                )}
              </div>
              <dl className="mt-2 grid gap-x-5 gap-y-2 text-xs leading-5 sm:grid-cols-3">
                <div>
                  <dt className="font-semibold text-orange-800 dark:text-orange-300">橘線 → 內容相近，未找到來源</dt>
                  <dd>「未辨識稿源」只看出刊登先後。甲 → 乙表示甲先刊，不能推定乙抄襲。</dd>
                </div>
                <div>
                  <dt className="font-semibold text-violet-800 dark:text-violet-300">紫線 → 有寫來源或引用別家</dt>
                  <dd>乙文寫「據甲報導」，箭頭就從甲指向乙。共同引用第三家時不畫箭頭。</dd>
                </div>
                <div>
                  <dt className="font-semibold text-rose-800 dark:text-rose-300">粉紅虛線 ┄ 不同媒體同署名</dt>
                  <dd>兩篇署名相同，不一定是同一人。這類連線和刊登先後不明的橘線都沒有箭頭。</dd>
                </div>
              </dl>
            </div>
          )}
        </section>
        {!fullscreen && (
          <p className="meta-dots shrink-0 text-xs text-zinc-600 dark:text-zinc-400">
            <span>
              本期 {number(data.index.pairs)} 組相似配對、{number(data.index.citations)} 則來源／引用
              {data.index.pending > 0 ? `（另有 ${number(data.index.pending)} 篇尚待比對）` : ''}
            </span>
            <span>
              <MethodLink />
            </span>
            <span>統計更新 {taipei(data.generatedAt)}</span>
          </p>
        )}
      </div>
      <section
        ref={browser}
        id="graph-browser"
        aria-labelledby="graph-browser-title"
        hidden={fullscreen}
        className={`${panel} scroll-mt-20`}
      >
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 p-4 dark:border-zinc-800">
          <div>
            <h2 id="graph-browser-title" className="text-lg font-semibold">
              媒體比較
            </h2>
          </div>
          <TabButtons label="瀏覽內容" options={views} value={view} onChange={setView} />
        </header>
        <div className="space-y-5 p-4 sm:p-6">
          {view === 'media' && (
            <MediaComparison
              data={scopedData}
              readers={readers}
              onSelect={(value, nextMode, nextDirection) => {
                updateUrl({
                  ...selectionPatch(value),
                  mode: nextMode,
                  direction: nextDirection,
                  q: undefined,
                  page: undefined,
                  view: 'evidence',
                });
              }}
            />
          )}
          {view === 'evidence' && (
            <>
              <PhoneDisclosure
                label={`篩選（${Number(!!selection) + Number(mode !== 'all') + Number(relationFilter !== 'all') + Number(!!query) + moreFilterCount(state)}）`}
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-end gap-3">
                    <label
                      htmlFor="similarity-media"
                      className="block min-w-36 flex-1 text-xs text-zinc-600 dark:text-zinc-400 sm:max-w-56"
                    >
                      媒體
                      <OutletPicker
                        id="similarity-media"
                        placeholder="圖上全部媒體"
                        unit="篇"
                        value={selection && 'node' in selection ? selection.node : selection ? '__edge__' : ''}
                        outlets={pickable}
                        onChange={(value) => {
                          if (value !== '__edge__') select(value ? { node: value } : null);
                        }}
                        className={`${control} text-zinc-900 dark:text-zinc-100`}
                      />
                    </label>
                    <label className="block min-w-36 flex-1 text-xs text-zinc-600 dark:text-zinc-400 sm:max-w-56">
                      關係
                      {/* One menu for the relation type and, for similar text, the source clue. */}
                      <select
                        value={mode === 'similarity' && relationFilter !== 'all' ? `similarity:${relationFilter}` : mode}
                        onChange={(event) => {
                          const [nextMode, nextRelation] = event.target.value.split(':');
                          updateUrl({ mode: nextMode, relation: nextRelation, page: undefined });
                        }}
                        className={`${control} text-zinc-900 dark:text-zinc-100`}
                      >
                        <option value="all">全部關係</option>
                        <option value="similarity">內文相似：全部</option>
                        <option value="similarity:same-byline">內文相似：不同媒體同署名</option>
                        <option value="similarity:attributed">內文相似：有寫來源</option>
                        <option value="similarity:unattributed">內文相似：未找到來源</option>
                        <option value="citation">{ATTRIBUTION_RELATION_LABEL}</option>
                      </select>
                    </label>
                    {mode !== 'similarity' && selection && 'node' in selection && (
                      <label className="block min-w-36 flex-1 text-xs text-zinc-600 dark:text-zinc-400 sm:max-w-56">
                        方向
                        <select
                          value={direction}
                          onChange={(event) => setDirection(event.target.value as CitationDirection)}
                          className={`${control} text-zinc-900 dark:text-zinc-100`}
                        >
                          <option value="all">雙向</option>
                          <option value="outgoing">{selectedTitle} 採用／引用誰</option>
                          <option value="incoming">誰採用／引用 {selectedTitle}</option>
                        </select>
                      </label>
                    )}
                    <label htmlFor="similarity-q" className="block min-w-48 flex-[2] text-xs text-zinc-600 dark:text-zinc-400">
                      搜尋
                      <FilterSuggestInput
                        id="similarity-q"
                        type="search"
                        value={query}
                        items={suggested}
                        onValueChange={setQuery}
                        className={`${control} text-zinc-900 dark:text-zinc-100`}
                        placeholder="標題、媒體、作者或共同段落"
                      />
                    </label>
                    {(selection || mode !== 'all' || relationFilter !== 'all' || query || moreFilterCount(state) > 0) && (
                      <button
                        type="button"
                        onClick={() => {
                          updateUrl({
                            ...selectionPatch(null),
                            mode: 'all',
                            relation: undefined,
                            direction: 'all',
                            q: undefined,
                            page: undefined,
                            ...clearMoreFilters,
                          });
                        }}
                        className={`${linkStyle} pb-2 text-sm underline`}
                      >
                        清除篩選
                      </button>
                    )}
                  </div>

                  <EvidenceMoreFilters state={state} threshold={data.threshold} onChange={(patch) => updateUrl(patch)} />
                </div>
              </PhoneDisclosure>
              {selection && 'node' in selection && (
                <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs leading-6 text-zinc-600 dark:text-zinc-400">
                  <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{selectedTitle}</span>
                  <span>
                    {byId.get(selection.node)?.country} ·{' '}
                    {byId.get(selection.node)?.external
                      ? '僅作為來源／引用對象，未收錄本期內文'
                      : `已比對 ${number(byId.get(selection.node)?.articles ?? 0)} 篇`}
                  </span>
                  {(
                    [
                      [selectedCounts?.outgoing ?? 0, '採用／引用他台'],
                      [selectedCounts?.incoming ?? 0, '被採用／引用'],
                      [selectedNode?.sameByline ?? 0, '不同媒體同署名'],
                      [selectedNode?.attributed ?? 0, '有寫來源'],
                      [selectedNode?.unattributed ?? 0, '未找到來源'],
                    ] as const
                  ).map(([n, label]) => (
                    <span key={label}>
                      {label} <strong className="font-semibold text-zinc-800 tabular-nums dark:text-zinc-200">{number(Number(n))}</strong>
                    </span>
                  ))}
                  {!byId.get(selection.node)?.external && (
                    <MediaHoverLink media={selection.node} className={linkStyle}>
                      站內報導 →
                    </MediaHoverLink>
                  )}
                </p>
              )}
              <p
                role="status"
                aria-live="polite"
                className={`text-xs leading-6 text-zinc-600 dark:text-zinc-400 ${evidenceError ? 'sr-only' : ''}`}
              >
                {evidenceError
                  ? '新聞對照資料載入失敗'
                  : evidenceLoading && !evidence
                    ? '載入關係證據中…'
                    : `${number(total)} 筆 · ${state.sort === 'score' ? '相似度高到低' : '最新在前'}${total ? ` · 顯示 ${number(currentPage * pageSize + 1)}–${number(Math.min(total, (currentPage + 1) * pageSize))}` : ''}${evidenceLoading ? ' · 更新中…' : ''} · 只列圖上媒體之間的關係`}
                {!evidenceError && hiddenSources > 0 && (
                  <>
                    ，另有 {number(hiddenSources)} 篇的來源媒體不在圖上
                    <button
                      type="button"
                      onClick={() => updateFilters({ limit: 0, camp: 'all', tag: '' })}
                      className={`${linkStyle} ml-1.5 underline`}
                    >
                      顯示全部
                    </button>
                  </>
                )}
                <span className="ml-2">
                  <MethodLink />
                </span>
              </p>
              {evidenceError && (
                <ErrorState
                  inline
                  title="新聞對照暫時無法載入"
                  detail="資料來源沒有回應，不代表沒有相關文章。"
                  back={null}
                  retry={() => setRetry((n) => n + 1)}
                />
              )}
              {!evidenceLoading && !evidenceError && evidence && !total && (
                <p className="rounded-lg bg-zinc-50 p-6 text-sm text-zinc-600 dark:text-zinc-400 dark:bg-zinc-950">
                  目前篩選沒有符合的文章，可調整圖上媒體數、分類或文章篩選。這不代表媒體沒有其他新聞。
                </p>
              )}
              {evidenceList.length > 0 && (evidenceLoading || evidenceError) && (
                <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">以下保留先前載入的對照結果；最新資料目前尚未載入。</p>
              )}
              <div
                className="divide-y divide-zinc-200 dark:divide-zinc-800"
                aria-busy={evidenceLoading}
                data-testid="graph-evidence-results"
              >
                {evidenceList.map((item) =>
                  item.kind === 'citation' ? (
                    <CitationEvidence key={item.key} article={item.citation.article} source={item.citation.source} />
                  ) : (
                    <OriginEvidence key={item.key} origin={item.origin} />
                  ),
                )}
              </div>
              {pageCount > 1 && (
                <nav aria-label="文章證據分頁" className="flex items-center justify-center gap-4 text-sm">
                  <button
                    type="button"
                    disabled={currentPage === 0 || evidenceLoading}
                    onClick={() => {
                      setPage(currentPage - 1);
                      openBrowser();
                    }}
                    className={secondaryAction}
                  >
                    上一頁
                  </button>
                  <span>
                    {currentPage + 1}／{pageCount}
                  </span>
                  <button
                    type="button"
                    disabled={currentPage >= pageCount - 1 || evidenceLoading}
                    onClick={() => {
                      setPage(currentPage + 1);
                      openBrowser();
                    }}
                    className={secondaryAction}
                  >
                    下一頁
                  </button>
                </nav>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
