// All writes are scoped to the current fixture scenario. Switching scenarios
// discards changes, including an admin's edits and the reader's preferences.

import { METRICS } from '../../../app/src/admin/user-activity.ts';
import { ago, date, groups, now, total } from './public.mjs';

const metrics = METRICS.map(({ key, label, group }) => ({ key, label, group }));
const series = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
const address = (i) => 'reader' + i + '@example.com';
const initialUsers = series(5, (i) => ({
  id: i + 1,
  name: i === 0 ? '虛小雨' : i === 1 ? '虛海星' : '測試讀者 ' + (i + 1),
  email: i === 1 ? 'admin@example.com' : address(i + 1),
  picture: null,
  role: i === 1 || i === 2 ? 'admin' : 'reader',
  adminSource: i === 1 ? 'config' : i === 2 ? 'granted' : null,
  grantedBy: i === 2 ? 'admin@example.com' : null,
  createdAt: ago(360 + i * 12),
  lastLoginAt: ago(i * 1.75),
}));
const definitions = [
  { key: 'blue', label: '藍營傾向', sort: 1 },
  { key: 'green', label: '綠營傾向', sort: 2 },
];
const activity = Object.fromEntries(
  initialUsers.map((u) => [
    u.id,
    {
      lastActiveAt: u.lastLoginAt,
      counts: Object.fromEntries(metrics.map((m, i) => [m.key, m.group === 'admin' && u.role !== 'admin' ? 0 : (u.id * 7 + i * 13) % 31])),
    },
  ]),
);
const candidates = ['資料中心', '人工智慧', '矽谷', '晶片設計', '圖形處理器'].map((target, i) => ({
  key: 'related:' + target,
  type: 'related',
  target,
  origin: 'submission',
  sourceLabel: '讀者提議',
  note: '近期多篇報導提及這個主題。',
  submissionId: i + 1,
  status: 'voting',
  agree: 1,
  disagree: 0,
  myVote: 0,
  mine: false,
}));
const adminGroups = groups(7).map((g) => ({ ...g, counts: { review: g.tags, auto: g.tags, confirmed: g.tags, rejected: 1 } }));
const members = (g, status) =>
  g.ranking.map(({ tag }, i) => ({
    tag,
    groupId: g.id,
    source: 'wikidata',
    status,
    score: 0.91 - i * 0.02,
    note: '依照公開資料與近期分類提出',
    reviewedBy: null,
  }));
export function accountData(data, reader, { articles, all, media, outlets, period, projection }, state) {
  const account = structuredClone(reader);
  const users = structuredClone(initialUsers);
  const admin = state.session === 'admin';
  const signedIn = ['admin', 'reader', 'in', 'expired'].includes(state.session);
  const user = signedIn ? users[admin ? 1 : 0] : null;
  const list = outlets.map((o) => ({
    media: o.media,
    title: o.title,
    icon: o.icon,
    categories: ['blue', 'green'].includes(o.camp) ? [o.camp] : [],
    tags: o.labels?.map((l) => l.label) ?? [],
    tagDomains: o.tagDomains ?? [],
    edits: { count: 2, lastAt: ago(4), lastBy: users[1].email },
    robots: o.robots?.[0] ?? null,
    generatedRules: null,
  }));
  const reports = all.slice(0, 24).map((a, i) => ({
    id: i + 1,
    kind: ['tags', 'byline', 'media', 'other'][i % 4],
    tags: i % 4 === 0 ? a.tags : null,
    currentTags: a.tags ?? [],
    message: [
      '請核對標題提及的關鍵字，原文尚有補充。',
      '原文列出共同採訪，請協助確認署名。',
      '這篇報導另有原始來源，建議核對媒體歸屬。',
      '原文已經更新，請確認目前的摘要是否仍然適用。',
    ][i % 4],
    status: 'open',
    createdAt: ago(i + 1),
    resolution: null,
    reporter: users[(i + 3) % users.length],
    article: a,
  }));
  const detail = (a) => ({
    ...a,
    fetchStatus: 'ok',
    fetchedAt: a.publishedAt,
    editedAt: null,
    editedBy: null,
    log: [],
    bylineLog: [],
    bylineEditedAt: null,
    bylineEditedBy: null,
    authors: a.authors ?? [],
  });
  const avatars = data.get('/api/v1/tag-avatars').avatars;
  const visuals = data.get('/api/v1/tag-visuals').visuals;
  const available = (url) => url && [...data.keys()].some((key) => key.startsWith(decodeURIComponent(url).split('?')[0] + '?'));
  const photos = Object.entries(avatars).filter(([, url]) => available(url));
  const logos = Object.entries(visuals).filter(([, v]) => available(v.image));
  const visualCandidate = ([tag, v]) => ({
    tag,
    rank: 1,
    kind: v.kind,
    value: v.emoji,
    label: tag,
    note: null,
    pageUrl: null,
    license: null,
    image: v.image,
    large: v.image,
  });
  const portrait = (tag) => ({
    rank: 1,
    kind: 'sketch',
    file: tag + '.png',
    pageUrl: 'https://example.com/illustration',
    license: 'CC0',
    artist: '範例畫室',
    score: 0.86,
    scores: { size: 0.83, front: 0.93, sharp: 0.85, light: 0.84, same: 0.92, det: 0.95 },
    verdict: 'review',
    image: avatars[tag],
    large: avatars[tag],
    votes: 7,
    uploaded: false,
    mine: false,
  });
  const votes = structuredClone(candidates);
  const pictureVotes = new Map();
  const keys = [{ id: 1, prefix: 'demo_1234', label: '研究筆記', createdAt: ago(68), lastUsedAt: ago(5) }];
  account.prefs.prefs.history = state.history !== 'off';
  account.prefs.prefs.hiddenMedia = state.scenario === 'my-settings-empty' ? [] : ['ettoday', 'ctwant'];
  account.suggestions.reading = {
    tags: account.suggestions.related,
    otherSide: {
      // The server names the camp the reader reads most and lists the other one's reports.
      camp: 'blue',
      share: 0,
      articles: all
        .filter((a) => media[a.media]?.camp === 'green')
        .slice(0, 3)
        .map((a) => ({ ...a, tag: a.tags[0] })),
    },
  };
  account.feed.events = period.threads
    .filter((t) => account.follows.follows.some((f) => f.kind === 'event' && f.target === String(t.id)))
    .map((t) => ({
      ...t,
      title: t.majorTags.join('、'),
      tags: t.majorTags,
      active: true,
      headlines: t.news.slice(0, 3).map((a) => ({ ...a, mediaTitle: media[a.media]?.title ?? a.media })),
    }));
  const days = 30;
  const daily = series(days, (i) => ({ day: date(29 - i), count: 1 + ((i * 7) % 11) }));
  const n = total(daily, 'count');
  // Blue, green, blue, neutral, green; the first takes what rounding leaves.
  const shares = [0, 0.09, 0.22, 0.14, 0.06].map((part) => Math.round(n * part));
  shares[0] = n - total(shares.map((count) => ({ count })), 'count');
  const history = {
    enabled: true,
    days,
    total: n,
    media: ['udn', 'ltn', 'chinatimes', 'technews', 'setn'].map((key, i) => ({
      media: key,
      title: media[key]?.title ?? key,
      camp: media[key]?.camp === 'other' ? null : media[key]?.camp,
      count: shares[i],
    })),
    countries: [{ country: '台灣', count: n }],
    tags: groups(7)[1].ranking.map((r, i) => ({ tag: r.tag, count: 28 - i * 2 })),
    daily,
    recent: all
      .filter((a) => ['udn', 'ltn', 'chinatimes', 'technews', 'setn'].includes(a.media))
      .slice(0, 10)
      .map((a, i) => ({ ...a, readAt: ago(i + 1) })),
  };
  history.camps = { blue: 0, green: 0, other: 0 };
  for (const row of history.media) history.camps[row.camp ?? 'other'] += row.count;
  const { blue, green } = history.camps;
  // OTHER_SIDE_SHARE in app/src/reader/suggestions.ts: below it the server suggests nothing.
  if (blue / (blue + green) < 0.75) throw Error('The fictional reader must read mostly one camp');
  account.suggestions.reading.otherSide.share = Math.round((blue / (blue + green)) * 100) / 100;
  let token = { url: 'https://example.com/feed/demo.xml', createdAt: ago(42) };
  return (path, p, method, body) => {
    const write = method !== 'GET';
    const [, , section, id, part] = path.split('/');
    if (path === '/auth/me') return { enabled: true, user };
    if (path === '/auth/logout') return { ok: true };
    if (section === 'pictures') {
      if (id === 'jobs') return { state: 'completed', result: { status: 'approved' } };
      if (part === 'upload') return { status: 'approved' };
      if (part === 'vote') pictureVotes.set(id, body.rank);
      return {
        tag: id,
        kind: avatars[id] ? 'avatar' : 'visual',
        locked: admin,
        hidden: false,
        shownRank: 1,
        myVote: pictureVotes.has(id) ? pictureVotes.get(id) : 1,
        admin,
        uploadsLeft: 3,
        candidates: avatars[id]
          ? ['color', 'ink', 'fill'].map((layer, i) => ({
              ...portrait(id),
              rank: i + 1,
              votes: 7 - i * 3,
              mine: i === 2,
              uploaded: i === 2,
              image: avatars[id] + '&layer=' + layer,
              large: avatars[id] + '&layer=' + layer,
            }))
          : [visualCandidate([id, visuals[id] ?? { kind: 'emoji', emoji: '🌿' }])],
      };
    }
    if (section === 'tags') {
      if (write) {
        const item = votes.find((c) => c.key === body.key);
        if (item) {
          item.myVote = body.value;
          item.agree = 1 + Number(body.value === 1);
          item.disagree = Number(body.value === -1);
        }
      }
      return { signedIn, admin, candidates: votes, status: 'pending', ok: true };
    }
    if (section === 'users') {
      if (write) {
        const target = users.find((u) => u.id === Number(id));
        if (target && target.adminSource !== 'config')
          Object.assign(target, {
            role: body.role,
            adminSource: body.role === 'admin' ? 'granted' : null,
            grantedBy: body.role === 'admin' ? user.email : null,
          });
        return { user: target };
      }
      return { users };
    }
    if (section === 'me') {
      if (id === 'history')
        return part === 'report'
          ? account.prefs.prefs.history
            ? history
            : {
                enabled: false,
                days,
                total: 0,
                media: [],
                daily: [],
                recent: [],
                tags: [],
                countries: [],
                camps: { blue: 0, green: 0, other: 0 },
              }
          : { ok: true };
      if (id === 'reports') return write ? { ok: true, id: 25 } : { reports: reports.slice(0, 3) };
      if (id === 'feed-token') {
        if (write)
          token = method === 'DELETE' ? { url: null, createdAt: null } : { url: 'https://example.com/feed/new.xml', createdAt: now };
        return token;
      }
      if (id === 'api-keys') {
        if (method === 'POST') keys.push({ id: keys.length + 2, prefix: 'demo_5678', createdAt: now, lastUsedAt: null, label: body.label });
        if (method === 'DELETE') {
          const index = keys.findIndex((k) => k.id === Number(part));
          if (index >= 0) keys.splice(index, 1);
        }
        return { keys, max: 3, key: 'demo_not_a_real_key' };
      }
      if (write && id === 'prefs') Object.assign(account.prefs.prefs, body);
      if (write && id === 'saves') {
        account.saves.saves = account.saves.saves.filter((a) => a.kind !== body.kind || a.id !== body.id);
        if (body.saved)
          account.saves.saves.unshift({
            ...body,
            savedAt: now,
            article: articles.get(body.id),
            event: period.threads.find((t) => t.id === body.id),
          });
      }
      if (write && id === 'follows') {
        account.follows.follows = account.follows.follows.filter((a) => a.kind !== body.kind || a.target !== body.target);
        if (body.follow) account.follows.follows.push(body);
      }
      return account[id];
    }
    if (section !== 'admin') return;
    const status = p.status ?? 'review';
    if (id === 'reports') {
      if (part) return { ...reports[Number(part) - 1], ...body, ok: true };
      return { open: reports.length, reports: reports.map((r) => ({ ...r, status })) };
    }
    if (id === 'user-activity') return { metrics, users: activity };
    if (id === 'media') {
      if (!part) return { media: list, categories: definitions };
      const outlet = list.find((o) => o.media === part);
      if (path.endsWith('/refetch'))
        return {
          added: false,
          article: detail(all.find((a) => a.url === body.url) ?? articles.get(102730222)),
          result: { failed: 1, rejected: 0 },
        };
      if (path.endsWith('/taiwan-share'))
        return { override: body.share === null ? null : { ...body, updatedAt: now, updatedBy: user.email } };
      if (write && body.categories) outlet.categories = body.categories;
      if (write) return { ok: true, jobId: 1, categories: body.categories ?? outlet.categories, media: part, ...body };
      return {
        ...outlet,
        definitions,
        crawler: { group: 'news', disabled: false, aggregator: false },
        runs: series(12, (i) => ({
          stage: 'listing',
          status: 'ok',
          startedAt: ago(i + 0.1),
          finishedAt: ago(i),
          fetched: 60,
          inserted: 14 + i,
          updated: 15,
          failed: 0,
        })),
        log: [{ id: 1, category: 'blue', action: 'add', email: users[1].email, at: ago(4) }],
        robots: [{ host: outlet.tagDomains[0] ?? part, status: 'allowed', httpStatus: 200, checkedAt: ago(4) }],
        generatedRules: { active: null, history: [], attempts: [] },
      };
    }
    if (id === 'lookup') {
      const a = all.find((a) => a.url === p.url || p.url?.includes('/article/' + a.id + '/')) ?? articles.get(103767383);
      return { url: p.url, candidates: list.filter((o) => o.media === a.media), article: detail(a) };
    }
    if (id === 'articles' && path.endsWith('/body'))
      return { ...data.get('/api/v1/articles/' + part + '/content')?.content, archived: false };
    if (id === 'articles') {
      const a = articles.get(Number(part)) ?? articles.get(103767383);
      return {
        article: { ...detail(a), ...body },
        body: data.get('/api/v1/articles/' + part + '/content')?.content.body ?? a.description,
        ok: true,
      };
    }
    if (id === 'jobs' || part === 'jobs')
      return { state: 'completed', result: { fetched: 18, inserted: 3, updated: 8, failed: 0 }, error: null };
    if (id === 'tag-submissions') {
      if (part === 'summary')
        return { relation: { pending: 16, approved: 34, revoked: 2 }, picture: { approved: photos.length, revoked: 2 } };
      const picture = p.kind === 'picture';
      return {
        items: series(picture ? photos.length : 16, (i) => ({
          id: i + 1,
          kind: p.kind,
          tag: picture ? photos[i][0] : groups(7)[0].ranking[i].tag,
          type: 'related',
          target: '地方選舉',
          reason: '多篇報導討論這個關聯，建議一併呈現。',
          createdAt: ago(i + 1),
          createdBy: address(i + 3),
          status,
          imageUrl: picture ? photos[i][1] : null,
          rightsConfirmed: true,
        })),
        next: null,
        ok: true,
      };
    }
    if (id === 'tag-groups') {
      if (!part) return { groups: adminGroups };
      if (part === 'tags') {
        const tag = path.split('/').at(-1);
        return {
          tag,
          members: adminGroups.flatMap((g) => members(g, 'confirmed')).filter((m) => m.tag === tag),
          wikidata: data.get('/api/v1/tags/' + tag + '/person')?.person ?? null,
        };
      }
      const g = adminGroups.find((g) => g.id === Number(part)) ?? adminGroups[0];
      return { groupId: g.id, status, offset: 0, next: null, members: members(g, status), ok: true, group: g };
    }
    if (id === 'tags')
      return {
        articles: all
          .filter((a) => a.tags?.includes(part))
          .slice(0, 30)
          .map((a) => ({
            ...a,
            mediaName: a.mediaTitle,
            relations: [{ kind: 'tagged', label: '原文標籤', evidence: null, platform: null, version: null }],
          })),
        next: null,
      };
    if (id === 'writing') return { posters: projection('/api/v1/writing', { days: 30 }).posters };
    if (id === 'avatars' || id === 'tag-visuals') {
      const people = photos.map(([tag]) => ({ tag, label: tag, status, checkedAt: ago(8), shownRank: 1, candidates: [portrait(tag)] }));
      const rows = logos.map((entry) => ({ ...visualCandidate(entry), status, shownRank: 1, candidates: [visualCandidate(entry)] }));
      return {
        status,
        counts: { [status]: id === 'avatars' ? people.length : rows.length },
        kind: null,
        kinds: { logo: rows.length },
        offset: 0,
        next: null,
        people,
        visuals: rows,
        ok: true,
        jobId: '1',
      };
    }
  };
}
