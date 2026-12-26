// Only the named resource fails in partial states. Keep other page sections
// and the auth handshake available so the intended recovery UI is reachable.
const failures = {
  'my-unavailable': /^\/auth\/me$/,
  'my-saved-stuck': /\/me\/saves$/,
  'tag-picture-error': /\/auth\/pictures\//,
  'tag-relations-error': /\/relations\/candidates$/,
  'admin-accounts-error': /\/auth\/users$/,
  'eve-partial': /\/threads\/4128\/(coverage|series)$/,
  'similarity-evidence-error': /similarity\/evidence$/,
  'similarity-reposts-error': /similarity\/daily$/,
};
export function failure(id, path, browser, p) {
  if (failures[id]?.test(path)) return 500;
  if (id === 'media-card-error' && browser && /media-stats|\/keywords/.test(path)) return 429;
  if (id === 'tag-history-error' && browser && /series|flow/.test(path)) return 500;
  if (id === 'admin-reports-error' && path.endsWith('/reports') && p.status === 'open') return 500;
  if (id === 'event-hour-missing' && path.endsWith('/events')) return 404;
  if (id === 'eve-evidence-error' && path.startsWith('/event-evidence/')) return 503;
}
export function variant(id, path, json) {
  if (id === 'event-hour-stale' && path.endsWith('/events')) return { ...json, stale: true };
  if (id === 'eve-headlines-empty') {
    if (path.endsWith('/coverage')) return { ...json, articles: 0, outlets: 0, byOutlet: [], camps: [] };
    if (path.endsWith('/threads/4128')) return { ...json, hours: json.hours.map((h) => ({ ...h, news: [] })) };
  }
  if (id === 'topic-story-empty' && path.endsWith('/stories')) return { ...json, total: 0, stories: [] };
  if (id === 'feature-story-pending' && path.endsWith('/stories')) return { ...json, articleId: null };
  if (id === 'article-no-body' && path.endsWith('/103767383/content'))
    return {
      ...json,
      article: { ...json.article, description: null, summary: null },
      content: { ...json.content, status: 'blocked', body: null, chars: 0 },
    };
  if (id === 'tag-picture-empty' && path.startsWith('/auth/pictures/'))
    return { ...json, uploadsLeft: 0, shownRank: null, myVote: null, candidates: [] };
  if (id === 'tag-relations-done' && path.endsWith('/candidates')) return { ...json, candidates: [] };
  if (id === 'ranking-unavailable' && path.endsWith('/ranking'))
    return { ...json, snapshot: { ...json.snapshot, available: false }, entries: [] };
  if (id === 'ranking-new-none' && path.endsWith('/keywords/new')) return { ...json, total: 0, keywords: [] };
  if (id === 'group-detail-empty' && path.endsWith('/ranking')) return { ...json, ranking: [] };
  if (id === 'media-outlet-none' && path.endsWith('/udn/content')) return { ...json, count: 0, articles: [], nextCursor: null };
  if (id === 'observe-empty' && path.endsWith('/site-observation'))
    return { ...json, traffic: null, search: null, vitals: null, content: [], pages: [], live: null };
  if (id === 'my-empty' && path.endsWith('/feed')) return { ...json, follows: [], articles: [], events: [] };
  if (id === 'my-settings-empty' && path.endsWith('/feed-token')) return { url: null, createdAt: null };
  if (id === 'my-settings-empty' && path.endsWith('/api-keys')) return { ...json, keys: [] };
  if (id === 'my-settings-empty' && path.endsWith('/reports')) return { reports: [] };
  if (id === 'admin-reports-empty' && path.endsWith('/reports')) return { reports: [], open: 0 };
  if (id === 'admin-media-unknown' && path.endsWith('/lookup')) return { ...json, candidates: [], article: null };
  if (id === 'api-status-degraded' && path === '/api/status')
    return {
      ...json,
      status: 'degraded',
      services: json.services.map((s) => (s.name === 'Nearline' ? { ...s, status: 'unavailable' } : s)),
    };
  return json;
}
export function eventEvidence(catalog, id) {
  const source = catalog.all.filter((a) => a.tags?.includes('黃仁勳'));
  const partial = id === 'eve-evidence-partial';
  const groups = ['輝達董事會與執行長交接', '國會聽證與晶片出口', '股價與供應鏈影響'].map((label, i) => {
    const articles = source.slice(i * 6, i * 6 + 6).map((a) => ({ ...a, outlet: a.mediaTitle }));
    const topic = {
      id: 'topic-' + i,
      title: label,
      hourAt: articles[0].publishedAt,
      source: 'https://example.com/topic/' + i,
      videos: [
        {
          title: label + '｜產業觀察與後續分析',
          channel: '示例新聞台',
          url: 'https://example.com/watch/' + i,
          publishedAt: articles[1].publishedAt,
        },
      ],
    };
    return {
      id: String(i),
      label,
      articles,
      matches: [{ topic, reasons: ['黃仁勳', '輝達'], uncertainties: [], articleIds: articles.map((a) => a.id) }],
    };
  });
  return {
    groups,
    unmatched: [],
    dates: ['2026-11-12', '2026-11-13'],
    truncated: false,
    status: partial ? 'partial' : 'ok',
    stale: partial,
  };
}
