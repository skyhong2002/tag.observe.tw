import Link from 'next/link';
import { Suspense } from 'react';
import { CampBadge, FullBar, SplitBar } from '@/components/CampBar';
import { Movement, OutletStrip, RankTrail } from '@/components/EventCard';
import MediaHoverLink from '@/components/MediaHoverLink';
import { EventMethod, HomeMethod, MediaCardMethod } from '@/components/MethodNotes';
import SiteFooter from '@/components/SiteFooter';
import SiteHeader from '@/components/SiteHeader';
import { taipei } from '@/lib/api';
import { DEMO_CAMPS, type DemoStory, loadDemo, loadHomeGraph, loadHomeJournalists, loadHomeTopics } from '@/lib/demo';
import { homeRankingRows, rankingReady } from '@/lib/home-ranking.mts';
import type { EventCoverage } from '@/lib/pages';
import { pageMetadata } from '@/lib/seo.mts';
import CampGaps from './_home/CampGaps';
import CampOutletDirectory from './_home/CampOutletDirectory';
import CampShareSummary from './_home/CampShareSummary';
import EventRecovery, { NoEvents } from './_home/EventRecovery';
import GraphPanel from './_home/GraphPanel';
import HeadlineSidebar from './_home/HeadlineSidebar';
import HomeRanking from './_home/HomeRanking';
import HomeTopicsRecovery from './_home/HomeTopicsRecovery';
import styles from './_home/home.module.css';
import JournalistPanel from './_home/JournalistPanel';
import MastheadCloud from './_home/MastheadCloud';
import NewsImage from './_home/NewsImage';
import { GapsRecovery, GraphRecovery, JournalistRecovery } from './_home/PanelRecovery';
import ReadersPanel from './_home/ReadersPanel';
import TopicPanel from './_home/TopicPanel';

export const revalidate = 120;
// Stay ISR even when an API call fails while rendering: the fresh retry in
// lib/api.ts (cache: 'no-store') would otherwise turn the whole page dynamic,
// for the rest of the release if it happens during the build.
export const dynamic = 'force-static';
export const metadata = pageMetadata(
  '/',
  '新文易數',
  '同一件事，各家怎麼說。比較台灣新聞媒體的報導標題，探索熱門事件、關鍵字排行與議題趨勢。',
);

function Arrow() {
  return <span aria-hidden="true">→</span>;
}

/** Outlet split for one story, drawn from the event snapshot's coverage. */
function Distribution({ coverage, compact = false }: { coverage: EventCoverage | null; compact?: boolean }) {
  if (!coverage || coverage.outlets.length === 0) return <span className={styles.muted}>報導分布暫無資料</span>;
  if (!compact) return <FullBar c={coverage} />;
  return (
    <div className={styles.compactDistribution}>
      <SplitBar c={coverage} width="w-16" />
      <span>
        {coverage.outlets.length} 家媒體 · {coverage.articles} 篇關聯報導
      </span>
      <CampBadge c={coverage} />
    </div>
  );
}

/** One line under the headline: source, when it charted, movement and the
 *  day's rank trail. The rank itself is the card's number. */
function StoryMeta({ story, trail = 'h-5 w-16' }: { story: DemoStory; trail?: string }) {
  return (
    <p className={styles.source}>
      <MediaHoverLink media={story.media} className="hover:underline">
        {story.source}
      </MediaHoverLink>
      {story.event.firstTime && <span>· {taipei(story.event.firstTime)} 上榜</span>}
      <Movement e={story.event} />
      <RankTrail e={story.event} className={trail} />
    </p>
  );
}

async function DeferredJournalists({ data }: { data: ReturnType<typeof loadHomeJournalists> }) {
  const brief = await data;
  return brief ? <JournalistPanel brief={brief} /> : <JournalistRecovery />;
}

async function DeferredGraph({ data }: { data: ReturnType<typeof loadHomeGraph> }) {
  const graph = await data;
  return graph ? <GraphPanel graph={graph} /> : <GraphRecovery />;
}

async function DeferredTopics({ data }: { data: ReturnType<typeof loadHomeTopics> }) {
  const topics = await data;
  return topics ? <TopicPanel topics={topics} /> : <HomeTopicsRecovery />;
}

async function DeferredHomeMethod({
  basisCount,
  journalists,
  graph,
}: {
  basisCount?: number;
  journalists: ReturnType<typeof loadHomeJournalists>;
  graph: ReturnType<typeof loadHomeGraph>;
}) {
  const [j, g] = await Promise.all([journalists, graph]);
  return <HomeMethod basisCount={basisCount} journalistHours={j?.hours} graphHours={g?.hours} />;
}

async function DeferredCampShare({ data }: { data: Awaited<ReturnType<typeof loadDemo>>['campShare'] }) {
  return (
    <CampShareSummary initialShare={await data}>
      <Suspense fallback={<PanelLoading />}>
        <CampOutletDirectory />
      </Suspense>
    </CampShareSummary>
  );
}

function PanelLoading() {
  return (
    <p className={styles.notice} role="status">
      資料載入中…
    </p>
  );
}

// No searchParams: reading them would make this page dynamic and skip the
// ISR cache. The gateway answers the home page's legacy query strings
// (app/src/legacy-redirects.js, homeQueryRoute).
export default async function HomePage() {
  const journalists = loadHomeJournalists();
  const graph = loadHomeGraph();
  const topics = loadHomeTopics();
  const data = await loadDemo();
  const [lead, ...rest] = data.stories;
  const ranking = data.ranking;
  const updated = data.events?.builtAt ?? ranking?.snapshot.computedAt;
  // Short enough to sit under the masthead inside the cloud: 10/10（六）23:34 更新.
  const edition = updated
    ? (() => {
        const parts = new Intl.DateTimeFormat('zh-TW', {
          timeZone: 'Asia/Taipei',
          hourCycle: 'h23',
          month: 'numeric',
          day: 'numeric',
          weekday: 'narrow',
          hour: '2-digit',
          minute: '2-digit',
        }).formatToParts(new Date(updated));
        const at = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '';
        return `${at('month')}/${at('day')}（${at('weekday')}）${at('hour')}:${at('minute')} 更新`;
      })()
    : '等待資料更新';
  return (
    <div className={styles.home}>
      <a href="#news-main" className={styles.skip}>
        跳至新聞內容
      </a>
      <SiteHeader mastheadId="masthead" />
      <main id="news-main" className={styles.main}>
        <MastheadCloud edition={edition} />

        {data.events?.stale && <p className={styles.notice}>事件分群更新延遲，目前顯示最近一次的結果。</p>}

        <div className={styles.columns}>
          <aside className={styles.left} aria-label="關鍵字排行、記者與讀者關注">
            <div className={styles.sectionHeading}>
              <h2>熱門關鍵字</h2>
              <Link prefetch={false} href="/ranking/?category=news">
                完整排行 <Arrow />
              </Link>
            </div>
            <HomeRanking initialRows={rankingReady(ranking) ? homeRankingRows(ranking) : null} />

            <div className={`${styles.sectionHeading} ${styles.sectionHeadingLater}`}>
              <h2>記者動態</h2>
              <Link prefetch={false} href="/journalist/">
                全部記者 <Arrow />
              </Link>
            </div>
            {/* Space is held only while a panel loads: a failed or absent one must not leave a hole. */}
            <div className="has-[>[role=status]]:min-h-72" data-vital-region="home-journalists">
              <Suspense fallback={<PanelLoading />}>
                <DeferredJournalists data={journalists} />
              </Suspense>
            </div>
            <div className="has-[>[role=status]]:min-h-80" data-vital-region="home-readers">
              <Suspense fallback={<PanelLoading />}>
                <ReadersPanel />
              </Suspense>
            </div>
          </aside>

          <section className={styles.center} aria-label="焦點事件">
            <div className={styles.sectionHeading}>
              <h2>焦點事件</h2>
              <Link prefetch={false} href="/event/">
                {data.focus.count ? `${data.focus.daily ? '今天' : '本小時'}全部 ${data.focus.count} 件` : '事件表'} <Arrow />
              </Link>
            </div>
            {lead ? (
              <>
                <article className={styles.hero} data-vital-region="home-hero">
                  <Link prefetch={false} href={lead.href} className={styles.heroImage} tabIndex={-1} aria-hidden="true">
                    <NewsImage src={lead.image} priority />
                  </Link>
                  <div className={styles.heroContent}>
                    <span className={styles.heroBadge}>
                      焦點 01 {lead.tags.length > 0 && <span>／ {lead.tags.slice(0, 2).join(' · ')}</span>}
                    </span>
                    <h3>
                      <Link prefetch={false} href={lead.href} className={styles.heroLink}>
                        {lead.title}
                      </Link>
                    </h3>
                    <StoryMeta story={lead} trail="h-6 w-20" />
                    <Distribution coverage={lead.coverage} />
                    {lead.coverage && (
                      <div className={styles.heroCamp}>
                        <CampBadge c={lead.coverage} />
                        <OutletStrip c={lead.coverage} media={data.media} />
                      </div>
                    )}
                    <div className={styles.heroFoot}>
                      <span>{!lead.coverage && `精選報導來自 ${lead.sampleOutlets} 家媒體`}</span>
                      <Link prefetch={false} href={lead.href}>
                        比較各家標題 <Arrow />
                      </Link>
                    </div>
                  </div>
                </article>
                <div className={styles.legend}>
                  {DEMO_CAMPS.map((c) => (
                    <span key={c.key}>
                      <i className={styles[c.key]} />
                      {c.label}
                    </span>
                  ))}
                  <a href="#method">本頁的資料來源與計算方式 ⓘ</a>
                </div>
                <div className={styles.storyList}>
                  {rest.map((s, i) => (
                    <article key={s.key} className={styles.story}>
                      <div className={styles.storyBody}>
                        <p className={styles.storyTags}>
                          <span className={styles.storyIndex}>{String(i + 2).padStart(2, '0')}</span>
                          {s.tags.slice(0, 3).join(' / ')}
                        </p>
                        <h3>
                          <Link prefetch={false} href={s.href}>
                            {s.title}
                          </Link>
                        </h3>
                        <StoryMeta story={s} />
                        <Distribution coverage={s.coverage} compact />
                      </div>
                      <Link prefetch={false} href={s.href} className={styles.thumbnail} aria-label={`查看事件：${s.title}`} tabIndex={-1}>
                        <NewsImage src={s.image} />
                      </Link>
                    </article>
                  ))}
                  <Link prefetch={false} href="/event/" className={styles.more}>
                    探索更多事件 <Arrow />
                  </Link>
                </div>
              </>
            ) : data.eventsUnread ? (
              <EventRecovery />
            ) : (
              <NoEvents />
            )}
          </section>

          <aside className={styles.right} aria-label="藍綠溫差與標題對照">
            <div className={styles.sectionHeading}>
              <h2>藍綠溫差</h2>
              <Link prefetch={false} href="/event/">
                今天全部事件 <Arrow />
              </Link>
            </div>
            {data.gaps ? <CampGaps gaps={data.gaps} daily={data.gapsDaily} /> : <GapsRecovery />}

            <div className={`${styles.sectionHeading} ${styles.sectionHeadingLater}`}>
              <h2>同題不同標</h2>
            </div>
            <Suspense fallback={<p className={styles.notice}>正在整理標題對照…</p>}>
              <HeadlineSidebar query="" />
            </Suspense>
          </aside>
        </div>

        <div className={styles.band}>
          <section className={styles.panel} aria-label="媒體關係圖摘要">
            <div className={styles.sectionHeading}>
              <h2>媒體關係圖</h2>
              <Link prefetch={false} href="/similarity/">
                看整張圖 <Arrow />
              </Link>
            </div>
            <div className="has-[>[role=status]]:min-h-80" data-vital-region="home-graph">
              <Suspense fallback={<PanelLoading />}>
                <DeferredGraph data={graph} />
              </Suspense>
            </div>
          </section>
          <section className={styles.panel} aria-label="最近更新的議題">
            <div className={styles.sectionHeading}>
              <h2>最近更新的議題</h2>
              <Link prefetch={false} href="/topic/">
                議題表 <Arrow />
              </Link>
            </div>
            <div className={styles.topicPanel} data-vital-region="home-topics">
              <Suspense fallback={<PanelLoading />}>
                <DeferredTopics data={topics} />
              </Suspense>
            </div>
          </section>
        </div>

        <Suspense
          fallback={
            <section className={`${styles.campShare} min-h-64 max-sm:min-h-[34rem]`} aria-label="過去 24 小時新聞量藍綠分布">
              <p role="status">新聞量分布載入中…</p>
            </section>
          }
        >
          <DeferredCampShare data={data.campShare} />
        </Suspense>

        <SiteFooter
          notes={
            <>
              <Suspense fallback={<HomeMethod basisCount={ranking?.snapshot.basis.media.length} />}>
                <DeferredHomeMethod basisCount={ranking?.snapshot.basis.media.length} journalists={journalists} graph={graph} />
              </Suspense>
              <EventMethod page="table" />
              <MediaCardMethod />
            </>
          }
        />
      </main>
    </div>
  );
}
