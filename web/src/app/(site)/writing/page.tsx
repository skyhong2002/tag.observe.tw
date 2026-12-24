import Link from 'next/link';
import LoadFailure from '@/components/LoadFailure';
import MethodLink from '@/components/MethodLink';
import SectionTabs from '@/components/SectionTabs';
import Sparkline from '@/components/Sparkline';
import { count } from '@/lib/numbers';
import { pageMetadata } from '@/lib/seo.mts';
import { dayText } from '@/lib/taipei-time';
import { fetchWritingArticles, fetchWritingOverview, PLATFORM_LABEL, ROLE_LABEL, ROLES, type Role, share } from '@/lib/writing';
import { DayPicker, daysQuery, writingDays } from './DayPicker';
import OutletTable from './OutletTable';
import WritingList from './WritingList';

export const revalidate = 300;
export const metadata = pageMetadata(
  '/writing/',
  '轉述社群貼文 · 看寫法',
  '哪些報導的開頭是在轉述某人的臉書、Threads 或節目發言，發言者是誰、各家媒體的比例與變化。',
);

type Query = { days?: string; role?: string; media?: string; poster?: string; platform?: string; before?: string };
const TABLE_ROLES: Role[] = ['公職政治', '前任公職', '評論名嘴', '醫療健康', '藝人網紅', '網友民眾'];

export default async function WritingPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const days = writingDays(query.days);
  const role = (ROLES as readonly string[]).includes(query.role ?? '') ? (query.role as Role) : undefined;
  const filters = { role, media: query.media?.slice(0, 32), poster: query.poster?.slice(0, 40), platform: query.platform };
  const [overview, list] = await Promise.all([
    fetchWritingOverview(days),
    fetchWritingArticles({ ...filters, days, limit: 30, before: query.before }),
  ]);
  const keep = { days: days === 30 ? undefined : String(days) };
  const filterHref = (extra: Record<string, string | undefined>) => {
    const q = new URLSearchParams(Object.entries({ ...keep, ...extra }).filter((e): e is [string, string] => !!e[1]));
    return `/writing/${q.size ? `?${q}` : ''}#articles`;
  };
  const totals = overview?.totals;
  const trend = overview?.daily.map((d) => (d.articles >= 200 ? d.social / d.articles : null)) ?? [];
  const values = trend.filter((v): v is number => v !== null);
  const mediaName = overview?.media.find((m) => m.media === filters.media)?.name ?? filters.media;
  const active = [
    filters.media && `媒體：${mediaName}`,
    filters.role && `標籤：${ROLE_LABEL[filters.role]}`,
    filters.poster && `發言者：${filters.poster}`,
    filters.platform && `平台：${PLATFORM_LABEL[filters.platform] ?? filters.platform}`,
  ].filter(Boolean);
  return (
    <div className="space-y-8">
      <header className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">轉述社群貼文</h1>
        <SectionTabs here="/writing/" query={daysQuery(days)} />
        <div>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">
            內文開頭寫明「某人在臉書、Threads、X
            或節目上發文／表示」的報導，以及發言者的角色或背景標籤。這是描述寫法，不評斷報導好壞：轉述官員發文本來就是常見的新聞來源。
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-zinc-600 dark:text-zinc-400">
            <DayPicker days={days} path="/writing/" params={{ ...filters, platform: filters.platform }} />
            <MethodLink />
          </div>
        </div>
      </header>

      {!overview || !totals ? (
        <LoadFailure noindex title="統計暫時無法載入" />
      ) : (
        <>
          <section aria-label="總覽" className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
            <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                近 {days} 天分析 {totals.articles.toLocaleString('zh-TW')} 篇
              </p>
              <p className="mt-1 text-3xl font-semibold tabular-nums">{share(totals.social, totals.articles)}</p>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">開頭轉述社群貼文（{totals.social.toLocaleString('zh-TW')} 篇）</p>
              {values.length > 1 && (
                <div className="mt-3">
                  <p className="mb-1 text-xs text-zinc-600 dark:text-zinc-400">
                    每天轉述貼文的比例，{(100 * Math.min(...values)).toFixed(1)}%–{(100 * Math.max(...values)).toFixed(1)}%
                  </p>
                  {/* From zero to the busiest day, both printed: a line without a scale says nothing about how much it moved. */}
                  <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 text-xs tabular-nums text-zinc-600 dark:text-zinc-400">
                    <span className="flex flex-col justify-between text-right leading-none">
                      <span>{(100 * Math.max(...values)).toFixed(1)}%</span>
                      <span>0%</span>
                    </span>
                    <span className="block border-b border-l border-zinc-300 dark:border-zinc-700">
                      <Sparkline
                        values={trend.map((v) => (v === null ? null : v / Math.max(...values)))}
                        color="currentColor"
                        className="block h-20 w-full"
                      />
                    </span>
                    <span />
                    <span className="mt-1 flex justify-between">
                      <span>{dayText(overview.from)}</span>
                      <span>{dayText(overview.daily.at(-1)?.day ?? overview.from)}</span>
                    </span>
                  </div>
                </div>
              )}
              <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                {Object.entries(totals.platforms)
                  .filter(([, n]) => n)
                  .sort((a, b) => b[1] - a[1])
                  .map(([p, n]) => (
                    <Link key={p} href={filterHref({ platform: p })} className="hover:underline">
                      {PLATFORM_LABEL[p] ?? p}{' '}
                      <span className="tabular-nums text-zinc-600 dark:text-zinc-400">{share(n, totals.social)}</span>
                    </Link>
                  ))}
              </p>
            </div>
            <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
              <h2 className="mb-3 text-sm font-medium">誰的貼文被轉述</h2>
              <ul className="space-y-1.5 text-sm">
                {ROLES.map((r) => {
                  const n = totals.roles[r] ?? 0;
                  return (
                    <li key={r}>
                      <Link
                        href={filterHref({ media: filters.media, role: r })}
                        className="grid grid-cols-[7.5rem_minmax(0,1fr)_3.5rem] items-center gap-2 hover:underline"
                      >
                        <span className="truncate">{ROLE_LABEL[r]}</span>
                        <span className="h-2 rounded-full bg-zinc-100 dark:bg-zinc-800">
                          <span
                            className="block h-2 rounded-full bg-zinc-600 dark:bg-zinc-400"
                            style={{ width: `${totals.social ? (100 * n) / totals.social : 0}%` }}
                          />
                        </span>
                        <span className="text-right tabular-nums text-zinc-600 dark:text-zinc-400">{share(n, totals.social)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-3 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
                「尚未標記」表示目前無法辨識角色或背景。同一位發言者可有多個標籤，各標籤篇數與比例可能重疊，不可直接相加。
              </p>
            </div>
          </section>

          <section aria-labelledby="outlets" className="space-y-3">
            <h2 id="outlets" className="text-lg font-semibold">
              各媒體
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              比例的分母是各家已分析的文章；近 {days} 天分析不到 100 篇的媒體與轉載站不列入。點比例看那些報導。
            </p>
            <OutletTable
              caption="各媒體轉述社群貼文的比例，依發言者標籤分列"
              path="/writing/"
              query={Object.fromEntries(Object.entries(keep).filter((e): e is [string, string] => !!e[1]))}
              rows={overview.media.map((m) => ({
                media: m.media,
                name: m.name,
                articles: m.articles,
                values: { social: m.social, ...m.roles },
              }))}
              columns={[
                { key: 'social', label: '轉述貼文', hint: '開頭轉述社群貼文的比例' },
                ...TABLE_ROLES.map((r) => ({ key: r, label: ROLE_LABEL[r], hint: `轉述${ROLE_LABEL[r]}貼文的比例`, filter: { role: r } })),
              ]}
            />
          </section>

          {overview.posters.length > 0 && (
            <section aria-labelledby="posters" className="space-y-3">
              <h2 id="posters" className="text-lg font-semibold">
                最常被轉述的發言者
              </h2>
              <ol className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
                {overview.posters.map((p, i) => (
                  <li key={p.name} className="flex flex-wrap items-baseline gap-2">
                    <span className="w-6 text-right text-xs tabular-nums text-zinc-600 dark:text-zinc-400">{i + 1}</span>
                    <Link href={filterHref({ poster: p.name })} className="font-medium hover:underline">
                      {p.name}
                    </Link>
                    {(p.roles ?? [p.role])
                      .filter((r) => r !== '未知')
                      .map((r) => (
                        <Link
                          key={r}
                          href={filterHref({ role: r })}
                          className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-600 hover:underline dark:bg-zinc-800 dark:text-zinc-400"
                        >
                          {ROLE_LABEL[r]}
                        </Link>
                      ))}
                    <span className="ml-auto whitespace-nowrap text-xs tabular-nums text-zinc-600 dark:text-zinc-400">
                      {count(p.articles)} 篇 · {p.outlets} 家
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </>
      )}

      <section aria-labelledby="articles" className="space-y-2">
        <h2 id="articles" className="scroll-mt-24 text-lg font-semibold">
          轉述社群貼文的報導
        </h2>
        <p className="flex flex-wrap items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
          {active.length ? (
            <>
              {active.map((a) => (
                <span key={a as string} className="rounded bg-zinc-100 px-2 py-0.5 dark:bg-zinc-800">
                  {a}
                </span>
              ))}
              <Link href={filterHref({})} className="text-brand-700 hover:underline dark:text-brand-400">
                清除條件
              </Link>
            </>
          ) : (
            '最新的在前；點上方的標籤、媒體或發言者可以篩選。'
          )}
        </p>
        {list ? (
          <WritingList articles={list.articles} />
        ) : (
          <LoadFailure title="報導清單暫時無法載入" detail="資料來源沒有回應，不代表沒有符合條件的報導。可以重試一次。" />
        )}
        {list?.next && (
          <p className="pt-2 text-sm">
            <Link
              href={filterHref({ ...filters, platform: filters.platform, before: String(list.next) })}
              className="text-brand-700 hover:underline dark:text-brand-400"
            >
              更早的報導 →
            </Link>
          </p>
        )}
      </section>
    </div>
  );
}
