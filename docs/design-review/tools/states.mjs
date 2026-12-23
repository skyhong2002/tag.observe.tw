// The product inventory owns IDs, role assignments, sizes and review selection.
import { readFileSync } from 'node:fs';
export const SIZES = {
  desktop: { width: 1440, height: 900, deviceScaleFactor: 1, maxHeight: 2400 },
  mobile: { width: 390, height: 844, deviceScaleFactor: 2, maxHeight: 1688, isMobile: true, hasTouch: true },
};

const inventory = readFileSync(new URL('../coverage.md', import.meta.url), 'utf8')
  .split('### 4.3')[1]
  .split('### 4.4')[0];
const click = (text) => ['click', 'button:has-text("' + text + '")'];
const card = 'main a[href^="/media/"][aria-label]:visible';
const method = 'summary:has-text("本頁的資料來源與計算方式")';
const actions = {
  'nav-open': [['click', 'button[aria-label="開啟導覽選單"]']],
  'search-suggest': [
    // Phones may keep the field behind the search button.
    ['open', 'button[aria-controls="header-search"]', null, 'mobile'],
    ['fill', '#header-search input', '黃仁勳'],
  ],
  'account-menu': [['click', 'button[aria-label^="帳號："]']],
  'media-card': [
    ['hover', card, null, 'desktop'],
    // On phones the outlet may be a printed name instead of an icon.
    ['tap', 'main a[href^="/media/"]:visible', null, 'mobile'],
  ],
  'touch-hint': [
    ['scroll', 'span[title^="這一天出現在"]:visible', 'center'],
    ['tap', 'span[title^="這一天出現在"]:visible'],
  ],
  'footer-method': [
    ['click', method],
    ['scroll', method],
  ],
  'install-dialog': [click('安裝 Web App')],
  'pwa-standalone': [['scroll', 'text=已安裝 Web App']],
  'event-hours-open': [click('各時段關鍵字')],
  'eve-evidence': [click('展開子事件'), ['scroll', '#evidence']],
  'tag-history-error': [click('更早')],
  'tag-follow-error': [click('已追蹤')],
  'tag-relations': [['click', 'summary:has-text("全部候選")']],
  'media-outlet-sidebar': [click('媒體資料、流量與媒體關係')],
  'media-traffic-admin': [['click', 'button[aria-label^="修正"][aria-label$="台灣占比"]:visible']],
  'similarity-full': [['click', 'button[aria-label="全螢幕"]']],
  'journalist-filters': [
    ['click', 'summary:has-text("進階篩選")'],
    ['click', 'label:has-text("詳細欄位")'],
  ],
  'article-report': [click('回報錯誤')],
  'article-report-error': [click('回報錯誤'), ['click', 'dialog[open] button[type=submit]']],
  'my-saved-edit': [click('修改註記')],
  'my-following-suggest': [['fill', 'input[placeholder^="搜尋標籤"]', '黃']],
  'my-reading-error': [click('開啟閱讀紀錄')],
  'my-settings-key': [['fill', 'input[placeholder^="用途"]', '研究筆記'], click('建立金鑰')],
  'admin-reports-error': [click('已採納')],
  'admin-media-refetch': [click('重抓這一篇')],
  'admin-tags': [click('政治人物')],
  'observe-opt-out': [click('關閉這個瀏覽器的統計')],
};

for (const [id, base] of Object.entries({
  'media-card-error': 'media-card',
  'account-menu-admin': 'account-menu',
  'eve-evidence-partial': 'eve-evidence',
  'eve-evidence-error': 'eve-evidence',
  'article-report-sent': 'article-report-error',
}))
  actions[id] = actions[base];

const serverCases = [
  'event-hour-stale',
  'event-hour-missing',
  'eve-partial',
  'topic-story-empty',
  'feature-story-pending',
  'ranking-unavailable',
  'article-no-body',
  'media-outlet-none',
  'observe-empty',
  'ranking-new-none',
  'group-detail-empty',
];
const resolvePath = (id, route) => {
  // The parallel notes on /topic/ wait for the same query, so Next never
  // streams its loading.tsx there. The child route streams that exact boundary.
  if (id === 'topic-loading') return '/topic/setn/';
  if (id.startsWith('gateway-')) return '/';
  if (id.startsWith('og-')) return id === 'og-eve' ? '/eve/4128/' : '/event/';
  if (id.startsWith('journalist-person')) return '/journalist/虛星舟/';
  if (id === 'similarity-evidence-none') return '/similarity/?view=evidence&node=udn&q=zzqxv#graph-browser';
  if (id === 'admin-tags-relations') return '/admin/tags/?view=relations&tag=黃仁勳';
  return route
    .split('`')[1]
    .replace('<快照前一天>', '2026-11-12')
    .replace('<快照中的議題關鍵字>', '黃仁勳')
    .replace('<media>', 'setn')
    .replace('<key>', 'desk:udn:編輯中心')
    .replace('<id>', id.startsWith('group') ? '1' : id.startsWith('feature') ? '900001' : '103767383')
    .replace('<文章網址>', encodeURIComponent('https://udn.com/news/story/7331/9874012'));
};
export const STATES = inventory
  .split('\n')
  .filter((line) => line.startsWith('| `'))
  .map((line) => {
    const [, raw, route, role, label, setup, , star] = line.split('|').map((s) => s.trim());
    const id = raw.slice(1, -1);
    const path = resolvePath(id, route);
    const session = id === 'my-expired' ? 'expired' : role === '管理員' ? 'admin' : role === '讀者' ? 'reader' : 'out';
    // This case also changes the thread used by eve-partial. Isolate its Next cache.
    const data =
      id === 'eve-headlines-empty'
        ? 'headlines-empty'
        : serverCases.includes(id)
          ? 'variants'
          : id.endsWith('-loading')
            ? 'loading'
            : setup.includes('data error') ||
                [
                  'topic-media-error',
                  'group-error',
                  'media-outlet-error',
                  'media-references-error',
                  'similarity-error',
                  'journalist-person-error',
                  'article-error',
                  'api-status-error',
                ].includes(id)
              ? 'error'
              : setup.includes('data empty')
                ? 'empty'
                : 'normal';
    const steps = actions[id] ?? (path.includes('#') ? [['scroll', '#' + path.split('#')[1]]] : []);
    const viewportOnly = Boolean(
      (steps.length && !['admin-tags', 'tag-relations', 'journalist-filters'].includes(id)) ||
        ['loading'].includes(data) ||
        ['home-signed-in', 'article-signed-in', 'gateway-down', 'gateway-limited', 'not-found', 'eve-error', 'ranking-error'].includes(id),
    );
    return {
      id,
      path,
      review: star === '★',
      session,
      data,
      actions: steps,
      viewportOnly,
      theme: id.endsWith('-dark') ? 'dark' : 'light',
      mobileOnly: label.includes('只有 mobile'),
      og: id.startsWith('og-'),
      history: ['my-reading-off', 'my-reading-error'].includes(id) ? 'off' : 'on',
      writes: ['my-reading-error', 'tag-follow-error'].includes(id) ? 'fail' : 'ok',
      warm: ['home-empty', 'home-recovery'].includes(id),
    };
  });
export const DATA_ORDER = ['normal', 'variants', 'headlines-empty', 'empty', 'error', 'loading'];
