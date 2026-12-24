// Query projections over the scrubbed recording. Keep the actual graph, day,
// thread and per-publication data for research displays wherever available.
import { diffTitle } from '../../../app/src/similarity/text-diff.ts';
export const now = '2026-11-12T18:24:00.000Z';
export const ago = (hours) => new Date(Date.parse(now) - hours * 3600000).toISOString();
export const date = (days) => ago(days * 24 - 8).slice(0, 10);
export const total = (rows, key) => rows.reduce((n, r) => n + r[key], 0);
const lists = [
  [
    '政治人物',
    '沈伯洋 蔣萬安 高金素梅 賴清德 徐佳青 蔡英文 李四川 蘇巧慧 黃國昌 鄭麗文 徐巧芯 韓國瑜 蕭美琴 柯文哲 羅智強 王世堅 何欣純 張善政 陳其邁 王鴻薇',
  ],
  ['科技產業', '輝達 NVIDIA 黃仁勳 台積電 AI 晶片 人工智慧 半導體 鴻海 蘋果 特斯拉 美光 伺服器'],
  ['國際', '美國 日本 中國 新加坡 韓國 俄羅斯 烏克蘭 英國 法國 德國'],
  ['金融市場', '台股 ETF 美股 基金 投信 國安基金 台幣 外資 加權指數 金管會'],
  ['公共衛生', '流感 疫苗 食安 食物中毒 衛福部 疾管署 糖尿病 肺炎 高血壓'],
  ['棒球', '亞冠賽 中華隊 日本隊 林子崴 王念好 中職 統一獅 亞運'],
  ['藝文娛樂', '羅大佑 木村拓哉 張學友 周杰倫 電影 演唱會 金馬獎'],
  ['交通運輸', '高鐵 台鐵 桃園機場 捷運 國道 機車 大眾運輸'],
  ['環境與氣象', '氣象署 冷空氣 颱風 東北季風 降雨 氣候變遷'],
  ['地方選舉', '九合一選舉 台北市長 新北市長 台中市長 高雄市長 候選人 民調 選舉'],
];
export function groups(days) {
  const rows = lists.map(([label, words], i) => {
    const ranking = words.split(' ').map((tag, j) => ({
      tag,
      recent: Math.ceil((days * (72 - i * 5)) / (1 + j / 3)),
      previous: Math.ceil((days * (43 + i)) / (1 + j / 4)),
      groups: [],
    }));
    return {
      id: i + 1,
      label,
      kind: i === 9 ? 'topic' : 'group',
      parentId: null,
      tags: ranking.length,
      active: ranking.length,
      recent: total(ranking, 'recent'),
      previous: total(ranking, 'previous'),
      top: ranking.slice(0, 5),
      ranking,
    };
  });
  for (const [label, names] of [
    ['直轄市長', '蔣萬安 張善政 陳其邁'],
    ['立法委員', '沈伯洋 高金素梅 徐巧芯 羅智強 王世堅 王鴻薇'],
  ]) {
    const id = rows.length + 1;
    const ranking = rows[0].ranking.filter((r) => names.split(' ').includes(r.tag));
    for (const r of ranking) r.groups.push(id);
    rows.push({
      id,
      label,
      kind: 'group',
      parentId: 1,
      tags: ranking.length,
      active: ranking.length,
      recent: total(ranking, 'recent'),
      previous: total(ranking, 'previous'),
      top: ranking.slice(0, 5),
      ranking,
    });
  }
  return rows;
}
const writingRoles = ['公職政治', '前任公職', '評論名嘴', '專家企業', '醫療健康', '氣象', '藝人網紅', '機構', '網友民眾', '未知'];
const platforms = ['Facebook', 'Threads', 'Instagram', 'X', 'YouTube', '節目直播', 'PTT', 'Dcard', '社群'];
const split = (amount, keys, weights) =>
  Object.fromEntries(
    keys.map((key, i) => [
      key,
      Math.round((amount * weights.slice(0, i + 1).reduce((a, b) => a + b, 0)) / 100) -
        Math.round((amount * weights.slice(0, i).reduce((a, b) => a + b, 0)) / 100),
    ]),
  );
function writingCounts(articles, social) {
  return {
    articles,
    social,
    roles: split(social, writingRoles, [35, 4, 16, 7, 6, 4, 12, 4, 9, 3]),
    platforms: split(social, platforms, [62, 12, 8, 6, 2, 4, 2, 2, 2]),
    titleTags: { 懸念: Math.floor(articles * 0.13), 反應: Math.floor(articles * 0.064), 攻擊: Math.floor(articles * 0.027) },
  };
}
const sumCounts = (rows) => {
  const result = writingCounts(total(rows, 'articles'), total(rows, 'social'));
  for (const field of ['roles', 'platforms', 'titleTags'])
    for (const key of Object.keys(result[field]))
      result[field][key] = total(
        rows.map((r) => r[field]),
        key,
      );
  return result;
};
function writing(days, outlets, udn) {
  const daily = Array.from({ length: days }, (_, i) => ({ day: date(days - 1 - i), ...writingCounts(0, 0) }));
  const media = outlets
    .filter((o) => o.last7d > 180 && !o.excludedFromStatistics)
    .slice(0, 65)
    .map((o, i) => {
      const records = daily.map(({ day }, d) => {
        const stored = o.media === 'udn' && udn.daily.find((r) => r.day === day);
        const n = stored ? stored.articles : Math.round((o.last7d * (0.78 + ((d * 7 + i) % 11) * 0.04)) / 7);
        return writingCounts(n, stored ? stored.social : Math.round(n * (0.018 + ((i * 5 + d) % 15) / 130)));
      });
      for (const [d, row] of records.entries()) daily[d] = { day: daily[d].day, ...sumCounts([daily[d], row]) };
      return { media: o.media, name: o.title, ...sumCounts(records) };
    });
  const posters = lists[0][1].split(' ').map((name, i) => ({
    name,
    role: '公職政治',
    roles: ['公職政治'],
    articles: Math.ceil((days * 5) / (1 + i / 6)),
    outlets: Math.min(15, Math.ceil((days * 5) / (1 + i / 6))),
  }));
  return { generatedAt: now, version: udn.version, days, from: daily[0].day, totals: sumCounts(media), media, daily, posters };
}
// Project whole days with the same article and relationship mix as the
// recorded day. Keep rates, thresholds, scores and method metadata unchanged.
function projectGraph(base, hours) {
  const scale = (row, skip = []) =>
    Object.fromEntries(
      Object.entries(row).map(([key, v]) => [key, typeof v === 'number' && !skip.includes(key) ? Math.round((v * hours) / 24) : v]),
    );
  return {
    ...base,
    hours,
    from: ago(hours),
    to: now,
    generatedAt: now,
    coverage: base.coverage.map((row) => scale(row)),
    index: scale(base.index, ['windowDays']),
    nodes: base.nodes.map((row) => scale(row)),
    edges: base.edges.map((row) => scale(row, ['score'])),
  };
}
// Citation details are missing from the recording. Build fictional source
// excerpts for each measured edge instead of attaching quotes to real URLs.
function citationRows(graph, p) {
  const nodes = new Map(graph.nodes.map((n) => [n.id, n]));
  const rows = [];
  const topics = [
    '地方選舉民調與投票意向',
    '晶片供應鏈最新動向',
    '亞洲股市盤中走勢',
    '企業人事調整與投資計畫',
    '國際原物料價格變化',
    '產業景氣調查結果',
  ];
  let offset = 0;
  for (const edge of graph.edges) {
    if (edge.kind !== 'citation') continue;
    offset += edge.count;
    if (p.node && ![edge.source, edge.target].includes(p.node)) continue;
    if (p.direction === 'incoming' && p.node !== edge.target) continue;
    if (p.direction === 'outgoing' && p.node !== edge.source) continue;
    if ((p.source && edge.source !== p.source) || (p.target && edge.target !== p.target)) continue;
    const outlet = nodes.get(edge.source),
      origin = nodes.get(edge.target);
    const { name, country, countryCode } = origin;
    for (let j = 0; j < edge.count; j++) {
      const id = 800000000 + offset - j,
        topic = topics[id % topics.length];
      const source = {
        media: origin.id,
        name,
        country,
        countryCode,
        kind: 'explicit',
        evidence: '根據《' + name + '》報導，' + topic + '持續受到關注，最新資料將於本週公布。',
      };
      const title = topic + '受矚目　各界關注下一步發展';
      if (p.q && !(title + source.evidence).includes(p.q)) continue;
      const publishedAt = ago((((id * 17) % 1000) / 1000) * Number(p.hours ?? 48));
      const article = {
        id,
        media: outlet.id,
        mediaTitle: outlet.name,
        country: outlet.country,
        countryCode: outlet.countryCode,
        title,
        publishedAt,
        url: 'https://example.com/news/' + id,
        authors: [],
        attributions: [source],
        bodyLength: 570 + (id % 320),
      };
      rows.push({ article, source });
    }
  }
  return rows.sort((a, b) => b.article.publishedAt.localeCompare(a.article.publishedAt));
}
function evidence(pairs, p, graph) {
  const articles = {},
    groups = {},
    items = [];
  const page = Number(p.page || 0);
  const take = 20;
  const within = (a) => a.publishedAt >= ago(Number(p.hours || 168)) && a.publishedAt <= now;
  const filtered = pairs.filter(
    (r) =>
      p.mode !== 'citation' &&
      within(r.own) &&
      within(r.other) &&
      r.score >= Number(p.threshold ?? 0.65) &&
      (!p.node || [r.own.media, r.other.media].includes(p.node)) &&
      (!p.q || (r.own.title + r.other.title).includes(p.q)),
  );
  const citations = p.mode === 'similarity' || p.relation || p.edgeKind === 'similarity' ? [] : citationRows(graph, p);
  const results = [...filtered, ...citations].sort((a, b) => {
    const time = (r) => r.article?.publishedAt ?? (r.own.publishedAt > r.other.publishedAt ? r.own.publishedAt : r.other.publishedAt);
    return time(b).localeCompare(time(a));
  });
  for (const r of results.slice(page * take, (page + 1) * take)) {
    if (r.article) {
      const { article, source } = r;
      articles[article.id] = article;
      items.push({ kind: 'citation', key: 'citation-' + article.id, publishedAt: article.publishedAt, articleId: article.id, source });
      continue;
    }
    const a = r.own,
      b = r.other,
      id = a.id + '-' + b.id;
    const [source, later] = a.publishedAt < b.publishedAt ? [a, b] : [b, a];
    const relation = {
      kind: r.sameAuthor ? 'same-byline' : r.attributed ? 'attributed' : 'unattributed',
      sharedAuthors: a.authors.filter((n) => b.authors.includes(n)),
      aCitesB: r.ownCitesOther,
      bCitesA: r.otherCitesOwn,
      commonSources: [],
      publication: a.publishedAt === b.publishedAt ? 'same' : source === a ? 'a-earlier' : 'b-earlier',
    };
    const directPair = {
      id,
      a,
      b,
      relation,
      score: r.score,
      containment: r.containment,
      sharedShingles: r.sharedShingles,
      kind: r.kind,
      evidence: r.evidence,
    };
    articles[a.id] = a;
    articles[b.id] = b;
    groups[id] = {
      id,
      sourceId: source.id,
      articleIds: [source.id, later.id],
      tiedFirst: a.publishedAt === b.publishedAt ? 2 : 1,
      pairCount: 1,
      pairs: [directPair],
    };
    items.push({
      kind: 'origin',
      key: id,
      publishedAt: later.publishedAt,
      articleId: later.id,
      sourceId: source.id,
      groupId: id,
      directPair,
      diff: { title: diffTitle(source.title, later.title), body: null },
    });
  }
  return { total: results.length, page, pageSize: take, hiddenSources: 0, items, groups, articles };
}
export function publicData(data) {
  const get = (k) => data.get('/api/v1/' + k);
  const media = get('media'),
    outlets = get('media-stats').media;
  const topic = get('topics?kind=topic&limit=120');
  const credit = get('journalists/虛星舟?hours=168&threshold=0.65');
  const graph = projectGraph(get('similarity?hours=24&threshold=0.65'), 48);
  const articles = new Map();
  for (const doc of data.values()) {
    if (!doc) continue;
    const rows = Array.isArray(doc.articles) ? doc.articles : [];
    for (const o of doc.byOutlet ?? [])
      for (const a of o.articles)
        if (!articles.has(a.id)) articles.set(a.id, { ...a, media: o.media, mediaTitle: o.title, tags: doc.majorTags });
    for (const a of [...rows, doc.article])
      if (a?.id && a.title && a.media && a.publishedAt && a.url) articles.set(a.id, { ...articles.get(a.id), ...a });
  }
  const supplement = new Map();
  // Next prefetches article metadata for links in the traffic tables.
  const observation = get('site-observation?days=7');
  for (const row of [...observation.pages, ...observation.content]) {
    const id = Number(row.path.match(/^\/article\/(\d+)\//)?.[1]);
    if (id && row.title)
      supplement.set(id, {
        id,
        title: row.title,
        url: 'https://example.com/archive/' + id,
        media: 'archive',
        mediaTitle: '封存資料',
        publishedAt: ago(24 * (1 + (id % 6))),
        tags: [],
        image: null,
        description: null,
      });
  }
  for (const { article } of citationRows(graph, { hours: 48, node: 'udn' }))
    supplement.set(article.id, { ...article, tags: [], image: null, description: null });
  for (const doc of data.values()) {
    if (!doc) continue;
    if (Array.isArray(doc.hours))
      for (const hour of doc.hours)
        for (const a of hour.news ?? []) {
          if (a.id && !supplement.has(a.id))
            supplement.set(a.id, {
              ...a,
              publishedAt: hour.hourStart,
              mediaTitle: media[a.media]?.title ?? a.media,
              tags: hour.major ?? [],
            });
        }
    for (const entry of [...(doc.feed ?? []), ...(doc.topics ?? [])]) {
      for (const a of entry.coverage?.latest ?? []) supplement.set(a.id, { ...a, publishedAt: a.time, tags: entry.coverage.tags });
    }
    for (const pair of doc.pairs ?? []) for (const a of [pair.own, pair.other]) if (a?.id) supplement.set(a.id, a);
  }
  const all = [...articles.values()]
    .filter((a) => a.publishedAt <= now && a.url && a.title)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const entries = get('ranking?category=all&gate=all&limit=500&order=score').entries;
  const recent = get('articles?facets=1&hours=24&limit=30&settled=1');
  const period = get('events/threads/period?days=1&limit=7');
  const tagData = [...data].filter(([k]) => k.includes('/tags/') && k.includes('/articles?')).map(([, v]) => v);
  const featureFeed = topic.feed.map((row, i) => ({ ...row, kind: 'feature', id: String(900001 + i) }));
  const feature = get('articles/103530045/content').article;
  const featureMatches = all.filter((a) => a.id !== feature.id && a.tags?.includes('黃仁勳') && a.publishedAt >= ago(72));
  const featureStories = featureMatches.filter((a) => a.media === feature.media).slice(0, 16);
  featureFeed[0] = {
    ...featureFeed[0],
    ...feature,
    id: '900001',
    kind: 'feature',
    time: feature.publishedAt,
    updatedAt: feature.publishedAt,
    storyCount: featureStories.length,
    storyFirstAt: featureStories.at(-1)?.publishedAt,
    storyLastAt: featureStories[0]?.publishedAt,
    coverage: {
      tags: ['黃仁勳', '輝達'],
      count: featureMatches.length,
      capped: false,
      mediaCount: new Set(featureMatches.map((a) => a.media)).size,
      latest: featureMatches.slice(0, 4).map((a) => ({ ...a, time: a.publishedAt })),
    },
  };
  const projection = (path, p) => {
    const days = Number(p.days || 7),
      limit = Number(p.limit || 30),
      hours = Number(p.hours || 48),
      page = Number(p.page || 0);
    const [, resource, id, part] = path.replace('/api/v1', '').split('/');
    if (path === '/api/status')
      return {
        status: 'ok',
        scope: 'api_availability',
        description: 'API 服務回應狀態與端點用途；個別資料查詢或取回作業的結果請參閱各端點。',
        services: [
          { name: 'API', status: 'ok', description: '提供新聞、關鍵字、事件與媒體資料。' },
          { name: 'Nearline', status: 'ok', description: '查詢封存資料、提交取回作業及讀取結果。' },
        ],
        endpoints: data.get('/api/v1').endpoints.map((e) => ({ ...e, description: e.summary })),
      };
    if (resource === 'articles' && !id) {
      const rows = all.filter(
        (a) =>
          (!p.media || a.media === p.media) &&
          (!p.camp || media[a.media]?.camp === p.camp) &&
          (!p.tag || a.tags?.includes(p.tag)) &&
          (!p.q || (a.title + a.description + a.tags).includes(p.q)) &&
          (!p.credit || a.authors?.join('').includes(p.credit)) &&
          a.publishedAt >= (p.since || ago(hours)) &&
          a.publishedAt < (p.until || now),
      );
      const camps = { blue: 0, green: 0, other: 0 },
        counts = {};
      for (const a of rows) {
        camps[media[a.media]?.camp ?? 'other']++;
        counts[a.media] = (counts[a.media] ?? 0) + 1;
      }
      const list = rows.slice(0, limit).map((a) => ({ ...a, camp: media[a.media]?.camp ?? 'other', datePending: false }));
      const last = list.at(-1);
      return {
        query: { ...recent.query, ...p, since: p.since || ago(hours), until: p.until || now, limit },
        count: list.length,
        articles: list,
        facets: {
          total: rows.length,
          camps,
          media: Object.entries(counts)
            .map(([media, count]) => ({ media, count }))
            .sort((a, b) => b.count - a.count),
        },
        nextCursor: rows.length > limit ? Date.parse(last.publishedAt) + '_' + last.id : null,
      };
    }
    if (resource === 'articles' && id) {
      const a = articles.get(Number(id)) ?? supplement.get(Number(id));
      if (part === 'content' && a)
        return {
          article: {
            ...a,
            authors: a.authors ?? a.byline ?? [],
            publisher: a.publisher ?? { name: a.mediaTitle, media: a.media, country: '台灣', countryCode: 'TW' },
            discoverySources: [],
            collections: [],
          },
          content: {
            status: 'not_fetched',
            body: null,
            chars: 0,
            source: null,
            fetchedAt: null,
            expiresAt: null,
            attributions: a.attributions ?? [],
          },
        };
      if (part === 'similarity')
        return { articleId: Number(id), threshold: Number(p.threshold ?? 0.65), indexedAt: null, chars: null, windowDays: 7, matches: [] };
      if (part === 'related' && a) {
        const rows = all
          .filter((b) => b.id !== a.id && Math.abs(Date.parse(a.publishedAt) - Date.parse(b.publishedAt)) < 3 * 86400000)
          .map((b) => ({ ...b, sharedTags: (a.tags ?? []).filter((t) => b.tags?.includes(t)) }))
          .filter((b) => b.sharedTags.length)
          .sort((a, b) => b.sharedTags.length - a.sharedTags.length);
        const tags = (a.tags ?? [])
          .map((tag) => {
            const hits = rows.filter((b) => b.sharedTags.includes(tag));
            return { tag, articles: hits.length, media: new Set(hits.map((b) => b.media)).size };
          })
          .filter((t) => t.articles);
        const events = get('articles/103767383/related')
          .events.map((e) => ({
            ...e,
            majorTags: period.threads.find((t) => t.id === e.id)?.majorTags ?? e.sharedTags,
            sharedTags: e.sharedTags.filter((t) => a.tags?.includes(t)),
          }))
          .filter((e) => e.sharedTags.length);
        return {
          articleId: a.id,
          windowDays: 3,
          tags,
          events,
          sameMedia: rows.filter((b) => b.media === a.media).slice(0, 10),
          otherMedia: rows.filter((b) => b.media !== a.media).slice(0, 10),
        };
      }
      if (part === 'writing') return { articleId: Number(id), version: 'writing-v4', analyzedAt: now, social: null, titleTags: [] };
    }
    if (resource === 'tag-groups') {
      const rows = groups(days);
      if (!id || id === 'overview') return { days, groups: rows };
      const group = rows.find((g) => g.id === Number(id));
      if (group) {
        const children = rows.filter((g) => g.parentId === group.id);
        return { ...group, parents: rows.filter((g) => g.id === group.parentId), children, subgroups: children, days };
      }
    }
    if (resource === 'keywords' && id === 'new') {
      const min = Number(p.min || 1);
      const keywords = entries.slice(0, 120).map((e, i) => {
        const count = min + Math.ceil(160 / (1 + i / 3)),
          firstAt = ago(((days * 24 - 1) * (i + 1)) / 121),
          peakCount = Math.max(Math.ceil(count / Math.ceil(((days * 24 - 1) * (i + 1)) / 121 / 24)), Math.ceil(count * 0.6));
        const names = Object.keys(e.media).slice(0, Math.min(6, count));
        return {
          tag: e.tag + ['最新進展', '後續效應', '專訪', '爭議', '新動向', '關鍵時刻', '討論熱度', '年度回顧'][i % 8],
          articleCount: count,
          firstAt,
          lastAt: ago(i / 121),
          peakDay: date(0),
          peakCount,
          media: Object.fromEntries(names.map((n, j) => [n, Math.floor(count / names.length) + (j < count % names.length ? 1 : 0)])),
        };
      });
      const field = { count: 'articleCount', peak: 'peakCount', first: 'firstAt', last: 'lastAt' }[p.sort] ?? 'articleCount';
      keywords.sort((a, b) => (a[field] > b[field] ? 1 : -1) * (p.dir === 'asc' ? 1 : -1));
      return { days, minArticles: min, total: keywords.length, keywords: keywords.slice(0, limit) };
    }
    if (resource === 'writing') {
      const overview = writing(days, outlets, get('media/udn/writing?days=90'));
      if (!id) return overview;
      const rows = all
        .filter((a) => !p.media || a.media === p.media)
        .filter((a) => (p.tag ? /[？?！曝驚揭這]/.test(a.title) : overview.posters.some((r) => a.title.includes(r.name))))
        .slice(0, limit + 1)
        .map((a, i) => {
          const poster = p.poster ?? overview.posters.find((r) => a.title.includes(r.name))?.name ?? null;
          const platform = p.platform ?? platforms[i % 5],
            role = p.role ?? '公職政治';
          return {
            ...a,
            name: a.mediaTitle,
            platform: poster ? platform : null,
            poster,
            role: poster ? role : null,
            roles: poster ? [role] : [],
            evidence: poster ? poster + '在' + platform + '發文表示' : null,
            titleTags: p.tag ? [p.tag] : [],
          };
        });
      return { articles: rows.slice(0, limit), next: rows.length > limit ? rows[limit - 1].id : null };
    }
    if (resource === 'bylines') {
      const summaries = outlets.slice(0, 65).flatMap((o, i) =>
        ['desk', 'organization', 'unknown'].map((kind) => {
          const name = kind === 'desk' ? '編輯中心' : kind === 'organization' ? o.title : '綜合整理';
          return {
            key: kind + ':' + o.media + (kind === 'organization' ? '' : ':' + name),
            kind,
            media: kind === 'organization' ? null : o.media,
            organization: kind === 'organization' ? o.media : null,
            name,
            roles: [],
            articles: Math.max(1, Math.floor(((80 - i) * hours) / 48)),
            latest: ago(i / 8),
            outlets: [{ media: o.media, name: o.title, count: Math.max(1, Math.floor(((80 - i) * hours) / 48)) }],
          };
        }),
      );
      summaries.push(
        ...get('journalists?hours=48&limit=3000&threshold=0.65').journalists.map((j) => ({
          key: 'person:' + j.name,
          kind: 'person',
          media: null,
          organization: null,
          name: j.name,
          roles: [],
          articles: j.articles,
          latest: j.latest,
          outlets: j.media,
        })),
      );
      const base = { hours, generatedAt: now, page };
      if (id) {
        const byline = summaries.find((s) => s.key === id);
        if (!byline) return;
        const rows = (id === 'person:虛星舟' ? credit.articles : all.filter((a) => a.media === byline.outlets[0].media))
          .filter((a) => a.publishedAt >= ago(hours) && a.publishedAt <= now)
          .slice(0, byline.articles);
        return {
          ...base,
          byline,
          total: rows.length,
          pageSize: 30,
          articles: rows
            .slice(page * 30, page * 30 + 30)
            .map((a) => ({ ...a, credits: [byline.name], entities: [byline], attributions: [] })),
        };
      }
      const rows = summaries.filter(
        (s) => (!p.kind || p.kind === s.kind) && (!p.q || s.name.includes(p.q)) && (!p.media || s.outlets.some((o) => o.media === p.media)),
      );
      const key = { name: (s) => s.name, outlet: (s) => s.outlets[0]?.name ?? '' }[p.sort];
      if (key) rows.sort((a, b) => key(a).localeCompare(key(b), 'zh-Hant') * (p.dir === 'desc' ? -1 : 1));
      else if (p.dir === 'asc') rows.sort((a, b) => a.articles - b.articles);
      return {
        ...base,
        pageSize: 50,
        total: rows.length,
        credited: 37508,
        counts: { desk: 65, organization: 65, unknown: 65, person: 3000 },
        outlets: outlets.map((o) => ({ media: o.media, name: o.title })),
        bylines: rows.slice(page * 50, page * 50 + 50),
      };
    }
    if (resource === 'topics') {
      const feed = p.kind === 'feature' ? featureFeed : topic.feed;
      if (id && part === 'stories') {
        const row = featureFeed.find((t) => t.id === id);
        if (row) {
          const src = get('topics/' + topic.feed[featureFeed.indexOf(row)].id + '/stories') ?? get('topics/3656074/stories');
          const stories = featureStories.map((a) => ({ ...a, date: a.publishedAt, key: String(a.id), authors: a.authors ?? [] }));
          return { ...src, ...row, stories, total: stories.length, articleId: feature.id };
        }
      }
      if (p.media) {
        const base = get('topics?kind=topic&limit=200&media=' + p.media);
        if (base)
          return {
            ...base,
            kind: p.kind,
            count: base.counts?.[p.kind] ?? base.count,
            topics: base.topics
              .slice(0, Math.min(limit, base.counts?.[p.kind] ?? limit))
              .map((r, i) =>
                p.kind === 'feature' && !i ? featureFeed[0] : { ...r, kind: p.kind, id: p.kind === 'feature' ? String(900001 + i) : r.id },
              ),
          };
      }
      if (p.q || p.tag) {
        const topics = feed.filter((t) => (p.tag ? t.tags?.includes(p.tag) : t.title?.includes(p.q)));
        return {
          ...topic,
          topics,
          total: topics.length,
          mediaCount: new Set(topics.map((t) => t.media)).size,
          counts: { topic: topics.length, feature: topics.length },
          kind: p.kind,
        };
      }
      return {
        ...topic,
        kind: p.kind,
        tags: p.kind === 'feature' ? topic.tags.map((t) => ({ ...t, feature: t.topic, topic: 0 })) : topic.tags,
        feed: feed.slice(0, limit),
        media: topic.media.map((m) => ({
          ...m,
          recent: feed.filter((t) => t.media === m.media),
          latest: feed.find((t) => t.media === m.media) ?? null,
        })),
      };
    }
    if (resource === 'media' && part === 'keywords') {
      const records = all.filter((a) => a.media === id && a.publishedAt >= ago(hours));
      const counts = {};
      for (const a of records) for (const tag of a.tags ?? []) counts[tag] = (counts[tag] ?? 0) + 1;
      return {
        media: id,
        hours,
        from: ago(hours),
        to: now,
        sampledArticles: records.length,
        capped: false,
        comparison: null,
        terms: Object.entries(counts)
          .map(([label, count]) => ({ label, count, share: count / records.length }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 60),
      };
    }
    if (resource === 'media' && part === 'writing') {
      const base = get('media/udn/writing?days=90');
      const row = outlets.find((o) => o.media === id);
      if (!row) return;
      const daily = base.daily.slice(-days).map(({ day, articles, social }) => {
        const scale = row.last7d / Math.max(1, outlets.find((o) => o.media === 'udn').last7d);
        return { day, articles: Math.round(articles * scale), social: Math.round(social * scale) };
      });
      return {
        ...base,
        days,
        from: daily[0].day,
        daily,
        media: id,
        name: row.title,
        excludedFromStatistics: !!row.excludedFromStatistics,
        totals: writingCounts(total(daily, 'articles'), total(daily, 'social')),
      };
    }
    if (resource === 'media' && part === 'content') {
      const base = get('media/udn/content?limit=60');
      const rows = all.filter(
        (a) =>
          a.media === id &&
          (!p.hours || a.publishedAt >= ago(hours)) &&
          (!p.cursor || a.id < Number(p.cursor)) &&
          (!p.q || a.title.includes(p.q)),
      );
      const articles = rows.slice(0, limit);
      return {
        ...base,
        media: id,
        title: media[id]?.title ?? id,
        publisher: articles[0]?.publisher ?? null,
        limit,
        articles,
        count: articles.length,
        nextCursor: rows.length > limit ? String(articles.at(-1).id) : null,
      };
    }
    if (resource === 'similarity' && !id) {
      return hours === 48 ? graph : projectGraph(get('similarity?hours=24&threshold=0.65'), hours);
    }
    if (resource === 'tags') {
      if (id === 'suggest' && p.q === '黃仁勳')
        return {
          tags: ['黃仁勳', '黃仁勳婚外情', '黃仁勳辭職', '黃仁勳輝達', '黃仁勳接班人', '黃仁勳演講', '黃仁勳台灣', '黃仁勳國會'].map(
            (tag, i) => ({ tag, articles: 830 - i * 111 }),
          ),
        };
      if (id === 'suggest')
        return {
          tags: entries
            .filter((e) => e.tag.includes(p.q))
            .slice(0, 10)
            .map((e) => ({ tag: e.tag, articles: e.count })),
        };
      if (part === 'person') return { tag: id, person: null };
      if (part === 'visual') return { tag: id, visual: get('tag-visuals').visuals[id] ?? null };
      if (part === 'relations') return { tag: id, tagId: id, relations: [], voting: 0, pictures: [], truncated: false };
      if (part === 'articles')
        return {
          tag: id,
          hours,
          articles: (tagData.find((d) => d.tag === id)?.articles ?? all.filter((a) => a.tags?.includes(id))).slice(0, limit),
        };
      if (part === 'groups')
        return {
          tag: id,
          groups: groups(days)
            .filter((g) => g.ranking.some((r) => r.tag === id))
            .map((g) => ({ ...g, source: 'admin' })),
        };
      if (part === 'status')
        return { tag: id, ranking: null, related: [], threads: [], history: null, archive: null, firstCollection: null, drafts: null };
      if (part === 'flow' || part === 'series') {
        const record = [...data].find(([k]) => k.startsWith(path + '?'));
        if (record && part === 'flow' && p.span === 'hour') {
          const terms = get('tags/黃仁勳/status').related;
          const points = get('tags/黃仁勳/series?category=all&hours=72')
            .points.slice(-hours)
            .map(({ t, hourlyCount: count }) => ({
              t,
              count,
              tags: terms.map(({ tag, share }) => [tag, Math.round(count * share)]).filter(([, n]) => n > 0),
            }));
          return {
            ...record[1],
            hours: points.length,
            span: 'hour',
            from: points[0].t,
            to: new Date(Date.parse(points.at(-1).t) + 3600000).toISOString(),
            points,
          };
        }
        if (record) return record[1];
        if (part === 'series') return { ...get('tags/黃仁勳/series?category=all&hours=72'), tag: id, hasMore: false, points: [] };
      }
    }
    if (resource === 'events') {
      if (!id) {
        const base = get('events?limit=30');
        // The recording predates threadTags; the same threads were recorded with their keywords elsewhere.
        const tagsOf = new Map([...data.values()].flatMap((d) => d?.threads ?? []).map((t) => [String(t.id), t.majorTags]));
        const events = base.events.slice(0, limit).map((e) => ({ ...e, threadTags: tagsOf.get(e.relatedEventPk) ?? null }));
        return { ...base, events };
      }
      if (id === 'threads' && /^\d+$/.test(part)) {
        const thread =
          period.threads.find((t) => t.id === Number(part)) ??
          [...data.values()].flatMap((d) => d?.threads ?? []).find((t) => t.id === Number(part));
        if (thread) {
          const hours = (thread.rankTrail ?? [])
            .flatMap((rank, i, trail) =>
              rank === null
                ? []
                : [
                    {
                      hourStart: new Date(Date.parse(thread.trailEnd) - (trail.length - 1 - i) * 3600000).toISOString(),
                      rank,
                      score: thread.maxScore / rank,
                      major: thread.majorTags,
                      news: [],
                    },
                  ],
            )
            .reverse();
          return { thread: { ...thread, category: 'news', history: {}, allTags: thread.majorTags }, related: [], hours };
        }
      }
      if (part === 'period') return { ...period, days, from: ago(days * 24), to: now, threads: period.threads.slice(0, limit) };
      if (part === 'suggest')
        return { threads: period.threads.filter((t) => t.majorTags.join('').includes(p.q)).map((t) => ({ ...t, tags: t.majorTags })) };
      if (!part && p.day) {
        const base = get('events/threads?day=2026-11-07');
        return { ...base, day: p.day, threads: base.threads.filter((t) => t.firstTime.slice(0, 10) <= p.day) };
      }
    }
    if (resource === 'similarity' && id === 'evidence') return evidence(credit.pairs, p, graph);
    if (resource === 'similarity' && id === 'daily') {
      const daily = get('similarity/daily?from=2026-10-15&threshold=0.65&to=2026-11-13');
      const pick = (row) =>
        Object.fromEntries(
          Object.entries(row).map(([k, v]) => [
            k,
            Array.isArray(v) ? v.filter((_, i) => daily.days[i] >= p.from && daily.days[i] <= p.to) : v,
          ]),
        );
      return {
        ...daily,
        from: p.from,
        to: p.to,
        days: pick({ days: daily.days }).days,
        totals: pick(daily.totals),
        media: daily.media.map(pick),
      };
    }
    if (resource === 'site-observation') {
      const obs = structuredClone(get('site-observation?days=7'));
      obs.days = days;
      obs.start = date(days - 1);
      const traffic = obs.traffic;
      const dayList = Array.from({ length: days }, (_, i) => date(days - 1 - i)).filter((d) => d >= obs.trackingSince);
      traffic.daily = dayList.map((d, i) => ({ ...(traffic.daily.find((r) => r.date === d) ?? traffic.daily[i % 6]), date: d }));
      obs.search.daily = dayList
        .slice(0, -1)
        .map((d) => ({ ...(obs.search.daily.find((r) => r.date === d) ?? obs.search.daily[0]), date: d }));
      const factor = total(traffic.daily, 'views') / traffic.views;
      traffic.views = total(traffic.daily, 'views');
      traffic.sessions = total(traffic.daily, 'sessions');
      for (const field of ['channels', 'devices', 'events']) {
        const rows = traffic[field];
        const ratio = field === 'events' ? factor : traffic.sessions / total(rows, 'value');
        for (const r of rows) r.value = Math.round(r.value * ratio);
        if (field !== 'events') rows[0].value += traffic.sessions - total(rows, 'value');
      }
      for (const rows of [obs.content, obs.pages]) for (const r of rows) r.views = Math.round(r.views * factor);
      return obs;
    }
    if (resource === 'journalists' && !id) return get('journalists?hours=48&limit=3000&threshold=0.65');
    if (resource === 'ranking') {
      // The growth list was recorded without the columns the page asks for.
      // Take them from another recorded list of the same tag, else derive them.
      const known = new Map(
        [...data]
          .filter(([k]) => k.startsWith('/api/v1/ranking?archive=1'))
          .flatMap(([, v]) => v.entries.map((r) => [r.tag, r])),
      );
      const detail = (r) => {
        const like = known.get(r.tag);
        if (like) return { trend: like.trend, related: like.related, archive: like.archive, drafts: like.drafts, firstCollection: null, charted: null };
        const model = [...known.values()][r.tag.codePointAt(0) % known.size];
        const scale = r.count / (model.trend?.at(-1)?.count || r.count);
        return {
          trend: model.trend?.map((t) => ({ ...t, count: Math.round(t.count * scale) })) ?? null,
          related: model.related,
          archive: model.archive && { ...model.archive, peakCount: Math.max(r.count, Math.round(model.archive.peakCount * scale)) },
          drafts: null,
          firstCollection: null,
          charted: null,
        };
      };
      const matches = [...data]
        .filter(([k, v]) => k.startsWith('/api/v1/ranking?') && v.snapshot.category === p.category && v.order === p.order)
        .map(([, v]) => v)
        .sort((a, b) => b.entries.length - a.entries.length);
      if (matches.length) {
        const gate = p.gate ?? 'all';
        const rows = matches[0].entries
          .filter((r) => gate === 'all' || r.signals?.[gate])
          .map((r) => (p.trend || p.archive ? { ...detail(r), ...r } : r));
        return { ...matches[0], gate, matchedCount: rows.length, entries: rows.slice(0, limit) };
      }
    }
  };
  return { projection, articles, all, media, outlets, period, entries };
}
