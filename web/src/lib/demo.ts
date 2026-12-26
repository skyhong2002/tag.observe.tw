import { API_ORIGIN, fetchMedia, fetchRanking, type MediaInfo, type Ranking } from './api';
import { campOutlets, type MediaStatRow } from './camp-outlets.mts';
import { type CampShare, campShareCounts } from './camp-share.mts';

export { campOutlets, DEMO_CAMPS, type MediaStatRow } from './camp-outlets.mts';
export type { CampOutlet, CampShare, DemoCamp } from './camp-share.mts';
export { type CampGap, campGaps } from './home-events.mts';
export { type GraphOutlet, type GraphSummary, graphSummary } from './home-graph.mts';
export type { JournalistBrief } from './home-journalists.mts';

import { clipHeadline, headlineTags, selectEventCover, selectEventLead } from './event-presentation.mts';
import { campGaps } from './home-events.mts';
import { graphSummary } from './home-graph.mts';
import { type JournalistBrief, journalistBrief } from './home-journalists.mts';
import { summarizeHomeTopics } from './home-topics.mts';
import { isAllowedImage } from './images';
import { fetchJournalists } from './journalists';
import {
  dayStories,
  dayStoryAsEvent,
  type EventCoverage,
  type EventItem,
  fetchEventDay,
  fetchEvents,
  fetchTopics,
  threadAsEvent,
} from './pages';
import { fetchSimilarity, type SimilarityData } from './similarity';

export interface DemoStory {
  key: string;
  href: string;
  title: string;
  tags: string[];
  image: string | null;
  media: string;
  source: string;
  /** Outlets and camps on the story, from the event snapshot. */
  coverage: EventCoverage | null;
  sampleOutlets: number;
  score: number;
  /** The event behind the story: movement, rank trail, hours on the table. */
  event: EventItem;
  times: { first?: string | null; last?: string | null; latest?: string | null };
}

export async function mediaStats(): Promise<MediaStatRow[]> {
  try {
    const res = await fetch(`${API_ORIGIN}/api/v1/media-stats`, { next: { revalidate: 120 }, signal: AbortSignal.timeout(6000) });
    return res.ok ? ((await res.json()) as { media: MediaStatRow[] }).media : [];
  } catch {
    return [];
  }
}

function story(event: EventItem, media: MediaInfo, times: DemoStory['times']): DemoStory | null {
  const news = event.news.filter((n) => n.title.trim());
  const lead = selectEventLead(news, event.major);
  if (!lead) return null;
  // Keep the selected outlet's original title and credit together; the cover
  // falls back to another outlet's photo when the lead's is missing, generic
  // or off the image allowlist, as the event table does.
  const cover = selectEventCover(news, lead, isAllowedImage);
  // Prefer tags the headline itself says; when it uses none of them verbatim
  // (宜蘭 for 宜蘭縣), fall back to the event's major tags rather than none.
  const title = clipHeadline(lead.title);
  const matched = headlineTags(title, [...event.major, ...event.tags.map((t) => t.tag)]);
  const tags = matched.length > 0 ? matched : event.major;
  return {
    key: event.relatedEventPk ?? `rank-${event.rank}`,
    href: event.relatedEventPk
      ? `/eve/${event.relatedEventPk}/`
      : `/tag/${encodeURIComponent(tags[0] ?? event.major[0] ?? event.tags[0]?.tag ?? '')}/`,
    title,
    tags,
    image: cover?.image ?? null,
    media: lead.media,
    source: media[lead.media]?.title ?? lead.media,
    coverage: event.coverage ?? null,
    sampleOutlets: new Set(news.map((n) => n.media)).size,
    score: event.score,
    event,
    times,
  };
}

export function campShare(news: Ranking | null, blue: Ranking | null, green: Ranking | null, stats: MediaStatRow[] = []): CampShare | null {
  const share = campShareCounts(news, blue, green);
  if (!share) return null;
  const outlets = campOutlets(stats);
  return { ...share, camps: share.camps.map((c) => ({ ...c, outlets: outlets[c.camp] })) };
}

async function similarity(): Promise<SimilarityData | null> {
  try {
    return await fetchSimilarity({ hours: 24 }, 0.65);
  } catch {
    return null;
  }
}

export async function loadDemo() {
  const eventsRequest = fetchEvents(24);
  const dayRequest = fetchEventDay();
  const rankingRequest = fetchRanking('news', 'score', 16, true).catch(() => null);
  const mediaRequest = fetchMedia().catch((): MediaInfo => ({}));
  // The volume summary sits below the news. Start its requests now, but do
  // not let slow category rankings hold back the server-rendered LCP image.
  // Reuse the news request; all optional failures remain a recoverable null.
  const share = Promise.all([
    rankingRequest,
    fetchRanking('blue', 'score', 1).catch(() => null),
    fetchRanking('green', 'score', 1).catch(() => null),
  ])
    .then(([news, blue, green]) => campShare(news, blue, green))
    .catch(() => null);
  const [events, day, ranking, media] = await Promise.all([eventsRequest, dayRequest, rankingRequest, mediaRequest]);
  const unique = [...new Map((events?.events ?? []).map((e) => [e.relatedEventPk ?? `rank-${e.rank}`, e])).values()];
  // 焦點事件 follow the event table's default: today's stories by whole-day
  // weight, falling back to this hour's table before the day has any.
  const today = day ? dayStories(day.threads) : [];
  // Times span the same threads as the daily rank. Keep outlet counts and
  // the representative headline on the lead thread as before.
  const stories = (
    today.length
      ? today.slice(0, 12).map((s, i) => {
          const threads = [s.lead, ...s.folded];
          return story(dayStoryAsEvent(s, i + 1), media, {
            first: threads.map((t) => t.firstTime).sort()[0],
            last: threads
              .map((t) => t.lastTime)
              .sort()
              .at(-1),
            latest: threads
              .flatMap((t) => t.coverage?.latestPublishedAt ?? [])
              .sort()
              .at(-1),
          });
        })
      : unique.slice(0, 12).map((e) => story(e, media, { first: e.firstTime, last: events?.hour, latest: e.coverage?.latestPublishedAt }))
  ).filter((s): s is DemoStory => s !== null);
  return {
    events,
    /** How many stories 焦點事件 draws from, and over what. */
    focus: { count: today.length || unique.length, daily: today.length > 0 },
    ranking,
    media,
    stories,
    campShare: share,
    /** No story to lead with, and a read failed: not the same as a quiet day. */
    eventsUnread: stories.length === 0 && (!day || !events),
    // The whole day, not just this hour: a camp's blind spots show up over hours.
    // This hour's events too, so the column is not empty just after midnight.
    // null when neither was read: then nobody can say there is no gap.
    gaps:
      day || events
        ? campGaps([
            ...new Map(
              [...(day?.threads ?? []).map((t, i) => threadAsEvent(t, i + 1)), ...unique].map((e) => [
                e.relatedEventPk ?? `rank-${e.rank}`,
                e,
              ]),
            ).values(),
          ])
        : null,
    /** Whether `gaps` covers the day or, with the day unread, only this hour. */
    gapsDaily: Boolean(day),
  };
}

// These panels stream independently; a slow graph must not hold up the lead story.
export async function loadHomeJournalists(): Promise<JournalistBrief | null> {
  const data = await fetchJournalists(48, 0.65, 6);
  return data ? journalistBrief(data) : null;
}

export async function loadHomeGraph() {
  return graphSummary(await similarity());
}

export async function loadHomeTopics() {
  return summarizeHomeTopics(await fetchTopics(120));
}
