import type { FastifyInstance } from 'fastify';
import { registerApiStatus, type StatusPageRenderer } from './api-status.ts';
import { MAX_LIMIT, MAX_SPAN_DAYS } from './articles.ts';

// OpenAPI 3.1 description of the public /api/v1 endpoints. It is the single
// source for GET /api/v1/openapi.json, the /api/v1 index, the /api/ docs page
// and docs/api.md (tools/gen-api-docs.ts); app/test/api-docs.spec.ts fails
// when a registered route is missing here, and tools/check-openapi.ts checks
// live responses against the schemas.

type Schema = Record<string, unknown>;
const d = (description?: string) => (description ? { description } : {});
const str = (description?: string, extra: Schema = {}): Schema => ({ type: 'string', ...d(description), ...extra });
const time = (description?: string) => str(description, { format: 'date-time' });
const int = (description?: string): Schema => ({ type: 'integer', ...d(description) });
const num = (description?: string): Schema => ({ type: 'number', ...d(description) });
const bool = (description?: string): Schema => ({ type: 'boolean', ...d(description) });
// A nullable $ref is inlined: `type: [<ref's type>, 'null']` has no other 3.1 spelling short of oneOf.
const nullable = (s: Schema): Schema => {
  const base = typeof s.$ref === 'string' ? schemas[s.$ref.split('/').pop() as string] : s;
  return { ...base, type: [base.type, 'null'] };
};
const arr = (items: Schema, description?: string): Schema => ({ type: 'array', items, ...d(description) });
const ref = (name: string, description?: string): Schema => ({ $ref: `#/components/schemas/${name}`, ...d(description) });
const map = (values: Schema, description?: string): Schema => ({ type: 'object', additionalProperties: values, ...d(description) });
/** Object whose listed properties are all required unless named in `optional`. */
const obj = (properties: Record<string, Schema>, description?: string, optional: string[] = []): Schema => ({
  type: 'object',
  ...d(description),
  properties,
  required: Object.keys(properties).filter((k) => !optional.includes(k)),
});

const camp = str('政治傾向分組：blue 藍營傾向、green 綠營傾向、other 其他（依管理員維護的媒體標籤，兩者都有時算藍營）', {
  enum: ['blue', 'green', 'other'],
});

// Shared by the hourly table and the day archive; `span` names the window.
const campBaseline = (span: string) =>
  obj(
    {
      outlets: obj({ blue: int(), green: int(), other: int() }, `事件窗口（${span}）內有發稿的媒體家數`),
      articles: obj({ blue: int(), green: int(), other: int() }, '同窗口內各陣營文章數'),
    },
    '各陣營的整體基準，用來判斷單一事件的藍綠比例是否異常；其他只計排行榜用的新聞媒體',
  );
const eventCoverage = (span: string) =>
  obj({
    outlets: arr(obj({ media: str(), camp: str('blue／green／other') }), `${span}寫過此事件主要標籤的媒體，依篇數排序`),
    articles: int('報導篇數'),
    latestPublishedAt: nullable(time('此次統計中命中任一主要標籤的最晚刊登時間。無報導時為 null，不代表事件有新進展')),
    camps: obj({ blue: int(), green: int(), other: int() }, '各陣營媒體家數'),
    share: nullable(obj({ blue: int(), green: int() }, '藍綠之間的家數百分比（不含其他）')),
    lean: nullable(num('藍綠家數比相對於 baseline 的 log2；0 為平常比例，正偏藍、負偏綠')),
    tilt: nullable(str('明顯偏向的陣營（|lean| ≥ 0.8，約 1.75 倍，且藍綠合計 ≥ 5 家）')),
    blindspot: arr(str(), '盲點：幾乎沒報導的陣營（該陣營 ≤ 1 家而另一陣營 ≥ 4 家）。blue 表示藍營讀者看不到這件事'),
  });

const firstCollectionSchema = obj({
  at: time('帶此標籤的現存文章紀錄最早收錄時間；不限分類、包含歷史匯入，不代表網路首次出現或精確取得標籤的時間'),
  firstPublishedAt: time('現存已收錄報導的最早刊登時間'),
  recent: bool('收錄時間與最早刊登時間都在快照以前 24 小時內；補收舊報導不標成新題'),
});

const tagArchiveSchema = obj(
  {
    firstAt: time('現存收錄中第一篇帶這個標籤的報導刊登時間（全部媒體、含歷史匯入；標籤字串完全相同才算）'),
    peakDay: nullable(
      str('全部歷史中帶這個標籤的報導最多的一天（台北日期 YYYY-MM-DD；同篇數取較早的一天，今天未過完也算）；尚未逐日計算為 null', {
        format: 'date',
      }),
    ),
    peakCount: nullable(int('那一天的報導篇數')),
    computedAt: nullable(time('最近一次逐日重算全部歷史的時間；之間每小時只補算最近兩天')),
  },
  '關鍵字的全部歷史；每小時背景工作逐步計算，尚未算到的標籤為 null',
);
const tagChartHistorySchema = obj(
  {
    firstHour: time('首次達到上榜門檻的小時（2026-09-28 起才有紀錄）'),
    maxHour: time('24 小時篇數最多的上榜小時'),
    maxCount: int('該小時往前 24 小時的篇數'),
  },
  '該分類每小時上榜紀錄（tag_stats，2026-09-28 起）',
);

const schemas: Record<string, Schema> = {
  RankingPoolEntry: obj({
    tag: str('原始完整 Unicode 標籤，不做別名猜測或子字串比對'),
    tagId: str('原標籤 UTF-8 SHA256'),
    rank: int('完整合格詞池內名次'),
    score: num('沿用各媒體 2×(1−0.5^篇數) 加總'),
    articleCount: int('不同文章數；同篇重複標籤只計一次'),
    mediaCount: int('不同媒體數'),
    media: map(int('該媒體不同文章數')),
  }),
  RankingPoolManifest: obj({
    snapshotId: str(),
    schemaVersion: str(),
    policyVersion: str(),
    available: bool(),
    incompleteReason: nullable(str()),
    window: obj({ since: time(), until: time(), basis: str('published_at'), timezone: str('UTC') }),
    category: str(),
    order: str('目前僅支援 score'),
    gate: str(),
    computedAt: time(),
    asOf: time('唯讀一致性資料快照開始時間'),
    expiresAt: time('24 小時後過期，讀取回409'),
    basis: ref('RankingBasis'),
    upstreamVocabularyId: nullable(str('此資料直接來自文章標籤，未依詞庫快照截斷')),
    noiseFilterVersion: str('noise/media-tag/qualification 原始碼指紋'),
    qualification: obj({ gate: str(), distinctArticles: bool(), minTwiceMedia: int(), minMedia: int(), minArticlesAtOneMedia: int() }),
    sourceCoverage: obj({
      kind: str(),
      collectionCoverageFrom: time(),
      sourceArticleCount: int(),
      firstPublishedAt: nullable(time()),
      lastPublishedAt: nullable(time()),
      candidateTotal: int(),
      elapsedMs: int(),
    }),
    pageChecksums: arr(str('gzip儲存頁檔SHA256，用於伺服器讀檔完整性檢查')),
    eligibleTotal: int(),
    truncated: bool('成功快照一定false；觸發安全上限回503/unavailable，不發布截斷快照'),
    defaultPageSize: int(),
    totalPages: int(),
    checksum: obj({
      algorithm: str('sha256'),
      serialization: str('canonical-entry-jsonl-v1'),
      value: str('完整詞池校驗碼，不是單頁校驗碼'),
    }),
  }),
  VocabularyTerm: obj({
    id: str('原始 UTF-8 標籤字串的 SHA-256，大小寫及字形不合併'),
    label: str('原標籤'),
    articleCount: int('快照時目前索引包含此詞的文章數'),
    recentArticleCount: int('截至 recentCountsAsOf，近180天的實際文章數'),
    recentArticleCounts: obj({ '30': int(), '90': int(), '180': int() }),
    recentCountsAsOf: time('本詞窗口計數截至時間；不以最後刊登日推估篇數，舊詞最多七天對帳延遲'),
    firstPublishedAt: time('這些現存文章最早刊登時間，不是詞彙建立時間'),
    lastPublishedAt: time('這些現存文章最晚刊登時間'),
    origin: str('混合原文關鍵字、編輯、規則補標', { const: 'article-tags-mixed' }),
    journalistAssigned: { type: 'null', description: '目前無逐詞記者指派證據' },
    noise: bool('tag 的 isTagNoise 判定；標記但不刪除詞條'),
    noiseReasons: arr(
      str(),
      'control-character（含 C0／DEL／C1 控制字元）、empty、category、english-function-word、section-label 或 bare-year',
    ),
    noEqual: bool('修剪前後空白後命中 no-equal-tags；不宜連結事件，並不等同顯示噪音'),
  }),
  VocabularyActive: obj({
    total: int(),
    pages: arr(str('活躍詞500詞分頁 checksum')),
    totalPages: int('500詞頁數'),
    largePages: arr(str('limit=5000時對應頁面checksum；頁數為此陣列長度')),
    fileBytes: int('活躍500詞分頁gzip實體位元組'),
    sha256: str('活躍詞逐筆 JSON 加 LF 的 SHA-256'),
    days: int(),
    minArticleCount: int('總篇數下限，現行為0'),
    minRecentArticleCount: int('days指定窗口的實際文章數下限，現行為30天3篇'),
    policy: str('recent-article-count'),
    minLength: int(),
    excludeNoise: bool(),
  }),
  VocabularyManifest: obj({
    schemaVersion: int(),
    id: str('不可變快照 UUID'),
    previousId: nullable(str('直接前一版本')),
    generatedAt: time(),
    source: str(),
    attribution: str(),
    coverage: str('全期間目前 article_tags 索引關聯，不包含已移出索引/封存資料', { const: 'all-current-indexed-article-tags' }),
    provenance: str(),
    identity: str(),
    total: int(),
    pageSize: int(),
    pages: arr(str('對應500詞分頁 JSON 陣列加 LF 的 SHA-256')),
    totalPages: int('500詞頁數'),
    largePages: arr(str('limit=5000時對應頁面checksum；頁數為此陣列長度')),
    sha256: str('所有依 UTF-8 排序詞條 JSON 各加 LF 串接後 SHA-256'),
    changeCount: int(),
    changePages: arr(str('變更分頁 checksum')),
    noisePolicyVersion: str('tag 噪音規則版本與 no-equal-tags 清單的 SHA-256；詞條判定固定於此快照'),
    active: ref('VocabularyActive'),
    sourceConsistency: str('唯讀水位線加重讀；舊文與刪除依 tag 範圍在七天內對帳，不是全表同一時刻的交易快照'),
    sourceAsOf: obj({
      pendingTags: int('尚待重算的詞群；正常輪次應為0'),
      newArticleWatermark: str(),
      observedAt: time(),
      bootstrapStartedAt: time(),
      lastFullReconcileAt: nullable(time()),
      reconciliationLagDays: int(),
      overlapArticleIds: int(),
      recentCountsReconciliationLagDays: int(),
    }),
    tiers: obj({
      excludeNoise: bool(),
      minLength: int(),
      measuredTerms: int(),
      missingRecentCounts: int(),
      articleCountAtLeast: map(int('排除noise及不足2字後，總篇數≥3/5/10/20的詞數')),
      recentArticleCountAtLeast: map(map(int('第一層30/90/180天，第二層篇數≥2/3/5'))),
      intersections: map(map(map(int('第一層天數、第二層近期篇數、第三層總篇數，取交集')))),
    }),
    statistics: obj({
      noise: int(),
      noEqual: int(),
      recent180: int(),
      articleCountAtLeast: map(int()),
      articleCountAndRecent: map(int()),
      eligibleAtThreshold: map(int()),
      fileBytes: int('完整／變更／活躍分頁 gzip 檔案合計位元組，不含 manifest'),
      fullFileBytes: int('完整分頁gzip大小'),
      activeFileBytes: int('活躍分頁gzip大小'),
      changeFileBytes: int('變更分頁gzip大小'),
    }),
  }),
  VocabularyPageSnapshot: obj({ id: str(), generatedAt: time(), total: int(), pageSize: int(), sha256: str() }),
  VocabularyDelta: obj({
    schemaVersion: int(),
    kind: str('只有 changes 分頁的增量世代', { const: 'delta' }),
    id: str(),
    previousId: str(),
    baseSnapshotId: str('最近的完整快照 id'),
    generatedAt: time(),
    source: str(),
    total: int(),
    pageSize: int(),
    changeCount: int(),
    changePages: arr(str('本世代分頁 checksum')),
    noisePolicyVersion: str(),
    sourceAsOf: map({}),
  }),
  Error: obj({ error: str('錯誤代碼或說明') }, '錯誤回應', []),
  WritingCounts: obj({
    articles: int('已分析篇數'),
    social: int('轉述社群貼文篇數'),
    roles: map(int(), '依發言者標籤；一篇可計入多個標籤，不可直接相加'),
    platforms: map(int(), '依平台'),
    titleTags: map(int(), '標題用詞：懸念、反應、攻擊'),
  }),
  MediaKey: str('媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media', { pattern: '^[a-z0-9_]+$' }),
  LiveSceneCounts: obj(
    {
      day: int('近 24 小時發布的文章數'),
      hour: int('近一小時收錄的文章數'),
      previous: int('再前一小時收錄的文章數'),
      hours: arr(int(), '近 12 小時每小時收錄的文章數，舊的在前，最後一格即 hour'),
    },
    '不重複的本站爬取文章數',
  ),
  LiveboardVideo: obj(
    {
      id: str('YouTube 影片 ID'),
      title: str(),
      url: str('YouTube 網址'),
      thumbnail: nullable(str()),
      channel: str('頻道名稱'),
      channelUrl: nullable(str('頻道的 YouTube 頁面')),
      publishedAt: time(),
      views: nullable(int('累計觀看數')),
      matched: arr(str(), '影片含有的事件主要標籤（day 與 live 為其所屬事件的）'),
      event: nullable(obj({ href: nullable(str('事件串頁面')), major: arr(str(), '主要標籤') }, 'day 與 live：所屬的前幾名事件')),
      live: obj(
        {
          viewers: int('此刻同時觀看數'),
          peak: nullable(int('今日最高同時觀看數')),
          startedAt: nullable(time('開播時間')),
          trend: arr(int(), '最近幾次取樣的同時觀看數，舊的在前'),
        },
        '直播才有',
      ),
    },
    undefined,
    ['event', 'live'],
  ),
  LiveSceneBrief: obj(
    {
      id: int(),
      media: ref('MediaKey'),
      mediaTitle: str(),
      title: str(),
      url: str(),
      image: nullable(str()),
      publishedAt: time(),
      tags: arr(str()),
      authors: arr(str()),
      attributions: arr(ref('Attribution')),
    },
    '報導本身：媒體、時間、署名、來源與引用、標籤',
  ),
  LiveSceneRow: obj(
    {
      key: str('topic:、thread: 或 group: 加上 id'),
      title: str('議題名稱；事件串為主要標籤'),
      href: str('本站頁面'),
      media: nullable(str('媒體代碼，媒體自己的議題才有')),
      mediaTitle: nullable(str()),
      news: arr(
        obj({
          id: nullable(int()),
          title: str(),
          media: ref('MediaKey'),
          image: nullable(str()),
          brief: ref('LiveSceneBrief', '報導本身，找不到時為 null'),
        }),
        '事件串的代表標題，用來選出主標題',
      ),
      keywords: arr(str(), '標籤群組近 24 小時報導最多的標籤'),
      latest: ref('LiveSceneBrief', '標籤群組或媒體議題最新的一篇報導，沒有時為 null'),
      major: arr(str(), '事件串的主要標籤'),
      counts: ref('LiveSceneCounts'),
    },
    '議題排行的一列',
    ['news', 'major', 'keywords', 'latest'],
  ),
  Headline: obj(
    {
      id: nullable(int('文章 id（舊資料可能為 null）')),
      media: ref('MediaKey'),
      title: str('標題'),
      url: str('原文網址'),
      image: nullable(str('代表圖網址')),
      camp: str('媒體陣營 blue／green／other（只在 /api/v1/events 回傳）'),
    },
    '事件代表新聞',
    ['id', 'camp'],
  ),
  Article: obj(
    {
      id: int('文章 id'),
      media: ref('MediaKey'),
      title: str('標題'),
      url: str('原文網址'),
      image: nullable(str('代表圖網址')),
      publishedAt: time('發布時間（UTC）'),
      tags: arr(str(), '文章標籤'),
    },
    '文章',
  ),
  RankingBasis: obj({
    id: str('固定媒體名單版本'),
    media: arr(ref('MediaKey')),
    coverageFrom: time('所有基準來源開始收錄後的第一個完整小時'),
    validFrom: time('收錄開始後滿 24 小時；更早的移動平均及分數為 null'),
  }),
  DiscoverySignals: obj({
    growth: nullable(num('升溫量＝爆發力－正規化分數；缺少任一步歷史時為 null')),
    early: bool('至少 2 家媒體各有 2 篇以上'),
    broad: bool('至少 3 家媒體、2 家各有 2 篇以上、1 家有 3 篇以上'),
    earlyJump: nullable(bool('24 小時前未達早期線索門檻、現在達標；無法確認歷史時為 null')),
    broadJump: nullable(bool('24 小時前未達多家跟進門檻、現在達標；無法確認歷史時為 null')),
  }),
  FirstCollection: firstCollectionSchema,
  TagArchive: tagArchiveSchema,
  TagChartHistory: tagChartHistorySchema,
  DraftEvidence: obj({
    articles: int('同一視窗與基準媒體中、帶此標籤且已收錄的文章數'),
    analyzed: int('截至快照時間已完成相似度比對的篇數'),
    similarArticles: int('具有同標籤、同視窗、同基準媒體高度相似配對的去重篇數'),
    groups: int('高度相似配對連通群數；不推定獨立稿源、轉載或抄襲'),
    threshold: num('內文相似度門檻，目前為 0.85'),
  }),
  RankingEntry: obj(
    {
      rank: int('依原始分數的名次'),
      position: int('在本次回應排序中的位置（從 1 起）'),
      tag: str('標籤'),
      score: num('原始分數：每篇文章 +1，同一媒體的第 2、3… 篇遞減為 0.5、0.25…'),
      count: int('過去 24 小時帶這個標籤的文章數'),
      media: map(int(), '各媒體的文章數'),
      normalized: num('原始分數 ÷ 固定基準媒體數 × 50'),
      burst: nullable(
        num(
          '爆發力：與同一基準 3/6/12/24/48 小時前分數比較的加權差；不在截斷舊榜上的詞以該榜最低保存分數為上限估算（只會低估），缺少快照或基準不相容為 null',
        ),
      ),
      history: map(nullable(num()), 'N 小時前的正規化分數（鍵為 3、6、12、24、48；沒有可比較資料，或只知道不超過截斷舊榜最低分時為 null）'),
      rank24h: nullable(int('24 小時前依原始分數的名次；沒有可比較快照、基準不同或當時不在榜上為 null')),
      new: bool('24 小時前的完整快照中沒有這個標籤'),
      signals: ref('DiscoverySignals'),
      firstCollection: nullable({
        ...firstCollectionSchema,
        description: 'signals=1 時回傳：近期首次見到的標籤收錄紀錄；已有舊報導或無法確認時為 null',
      }),
      drafts: ref('DraftEvidence', 'signals=1 時回傳：快照以前已完成的相似稿比對覆蓋'),
      archive: nullable({ ...tagArchiveSchema, description: 'archive=1 時回傳：首次出現與全部歷史的單日高峰；尚未計算為 null' }),
      charted: nullable({ ...tagChartHistorySchema, description: 'archive=1 時回傳：這個分類 2026-09-28 起的上榜紀錄；未曾上榜為 null' }),
      related: arr(
        obj({
          tag: str('一起出現的標籤'),
          count: int('視窗內同時帶兩個標籤的文章數'),
          share: num('佔這個標籤文章數的比例（0–1）'),
        }),
        'related=1 時回傳：同一視窗、同一基準媒體中最常與這個標籤同時出現的標籤，最多 5 個，依共同文章數排序',
      ),
      trend: arr(
        obj({
          t: time(),
          hourlyCount: nullable(int('該完整小時收錄篇數')),
          average24h: nullable(num('當小時及前 23 小時篇數總和 ÷ 24（篇／小時）；歷史不足為 null')),
          score: nullable(num('固定基準 24 小時分數')),
          count: nullable(int('固定基準 24 小時累計篇數')),
        }),
        'trend=1 時回傳 49 個等距小時點，涵蓋 48 小時變化',
      ),
      rankTrail: arr(
        obj({
          t: time('快照所屬小時（UTC）'),
          position: nullable(int('該小時依爆發力排序的名次；沒有快照、不在榜上或當時爆發力無法比較為 null')),
        }),
        'ranks=1 且 order=burst 時回傳：最近 24 個整點快照的爆發力名次，舊到新，最後一點即目前快照',
      ),
    },
    undefined,
    ['trend', 'related', 'rankTrail', 'firstCollection', 'drafts', 'archive', 'charted'],
  ),
  CoverageArticle: obj({
    id: int(),
    title: str(),
    url: str(),
    image: nullable(str()),
    publishedAt: time(),
    hits: int('這篇文章帶了幾個事件主要標籤'),
    description: nullable(str('媒體提供的摘要，最多 160 字；沒有或與標題重複時為 null')),
  }),
  TopicCheck: obj(
    {
      checkedAt: nullable(time('最近一次完成檢查時間')),
      lastSuccessAt: nullable(time('最近一次所有入口成功的時間')),
      status: str('ok、partial、failed、running 或 pending'),
      fetched: int('本次取得的去重專題數'),
      stale: bool('超過三小時未完整更新，或尚未成功'),
      sources: arr(ref('TopicSource'), '最近一次完成檢查的各入口結果'),
      error: str('整次檢查失敗時的錯誤訊息'),
    },
    undefined,
    ['error'],
  ),
  TopicSource: obj(
    {
      url: str('媒體官方的議題／專題列表入口'),
      kind: str('入口宣告的類型：topic 議題、feature 專題、auto 依新聞日期判定', { enum: ['topic', 'feature', 'auto'] }),
      items: int('本次取得的項目數'),
      pages: int('有分頁時實際讀到第幾頁'),
      error: str('入口失敗或部分項目失敗的原因'),
    },
    undefined,
    ['pages', 'error'],
  ),
  TopicCounts: obj({ topic: int('累計議題數'), feature: int('累計專題數') }, '該媒體累計追蹤到的議題與專題數'),
  TopicItem: obj({
    id: str('議題 id'),
    time: time('首次看到的時間'),
    backlog: bool('true 表示開始追蹤該入口時就已上架（或在列表第二頁之後），time 只是開始追蹤的時間'),
    title: str('議題名稱'),
    url: str('媒體的專題頁網址'),
    image: nullable(str()),
    kind: str('topic 議題（持續增加新聞）、feature 專題（一次性的新聞包）', { enum: ['topic', 'feature'] }),
    status: str('active；ended＝已停更（議題最新一則新聞超過 90 天）', { enum: ['active', 'ended'] }),
    sponsored: bool('媒體標示為廣告／品牌合作'),
    parentId: nullable(int('上層議題 id（子議題）；與 id 不同，為數字')),
    storyFirstAt: nullable(time('專題頁所列新聞中最早一則的日期')),
    storyLastAt: nullable(time('專題頁所列新聞中最新一則的日期')),
    updatedAt: nullable(
      time(
        '最後更新：有 storyLastAt 用 storyLastAt，否則非 backlog 用 time（首次看到）；backlog 又沒有報導日期者為 null（更新時間不明）。所有列表依此新到舊排序，null 在最後',
      ),
    ),
    storyCount: nullable(int('專題頁所列新聞數')),
    tags: arr(str(), '從議題名稱比對到的站內標籤（只看名稱，不需近期有報導；比對不到為空陣列）'),
  }),
  TopicTagCount: obj({
    tag: str(),
    media: int('有議題或專題帶這個標籤的媒體家數'),
    topic: int('帶這個標籤的議題數'),
    feature: int('帶這個標籤的專題數'),
  }),
  TopicCoverage: nullable(
    obj(
      {
        tags: arr(str(), '議題對應到的站內標籤'),
        basis: str('title＝從議題名稱比對到的標籤；page＝議題名稱比對不到時，該媒體專題頁所列自家文章共有的標籤'),
        count: int('過去 3 天同時帶有這些標籤的文章數'),
        capped: bool('count 達上限 500'),
        mediaCount: int(),
        latest: arr(obj({ id: int(), media: ref('MediaKey'), mediaTitle: str(), title: str(), url: str(), time: time() })),
      },
      '站內相關報導；比對不到站內標籤時為 null',
    ),
  ),
};

// Body comparison and retained article content are separate from headline search.
schemas.OutletIdentity = obj({ media: str(), name: str(), country: str(), countryCode: str() });
schemas.Attribution = obj({
  media: str(),
  name: str(),
  country: str(),
  countryCode: str(),
  evidence: str(),
  kind: str(undefined, { enum: ['explicit'] }),
});
schemas.PairRelationInfo = obj(
  {
    kind: str('分類優先序：明示来源、同署名、未辨識稿源', { enum: ['attributed', 'same-byline', 'unattributed'] }),
    sharedAuthors: arr(str(), '共同人名署名；不保證同一人'),
    aCitesB: bool(),
    bCitesA: bool(),
    aCreditRole: str('A 對 B 的來源標示角色', { enum: ['來源', '引用'] }),
    bCreditRole: str('B 對 A 的來源標示角色', { enum: ['來源', '引用'] }),
    commonSources: arr(obj({ media: str(), name: str() })),
    publication: str('標示刊登先後，與稿源無關；同一分鐘或時間未確認不計方向', { enum: ['same', 'a-earlier', 'b-earlier', 'unknown'] }),
  },
  undefined,
  ['aCreditRole', 'bCreditRole'],
);
schemas.SimilarityArticle = obj({
  id: int(),
  media: str(),
  mediaTitle: str(),
  country: str(),
  countryCode: str(),
  title: str(),
  url: str(),
  publishedAt: time(),
  authors: arr(str()),
  datePending: bool(),
  bodyLength: int(),
  attributions: arr(ref('Attribution')),
});
schemas.SimilarityPair = obj({
  id: str(),
  relation: ref('PairRelationInfo'),
  a: ref('SimilarityArticle'),
  b: ref('SimilarityArticle'),
  score: num('正規化內文五字片段的 Dice 相似度'),
  containment: num('共同片段占較短文章片段的比例'),
  sharedShingles: int(),
  kind: str(undefined, { enum: ['identical', 'high'] }),
  evidence: str('最多 100 字的連續相同片段'),
});
schemas.SimilarityCoverage = obj({
  media: str(),
  name: str(),
  total: int(),
  fetched: int(),
  usable: int(),
  indexed: int('可用內文中已由相似度索引比對的篇數'),
  withAuthors: int(),
  missing: int(),
  pending: int(),
  enabled: bool(),
  excludedFromStatistics: bool(),
});
const similarityPeriod = {
  hours: nullable(int('回溯小時；以日期區間查詢時為 null')),
  days: nullable(obj({ from: str('台北日期 YYYY-MM-DD'), to: str('台北日期 YYYY-MM-DD（含）') }, '日期區間；以小時查詢時為 null')),
  from: time('期間起點'),
  to: time('期間終點'),
};
schemas.Similarity = obj({
  generatedAt: time(),
  ...similarityPeriod,
  threshold: num(),
  method: str(),
  coverage: arr(ref('SimilarityCoverage')),
  index: obj(
    {
      available: int('期間內可用內文篇數（不含「內容」聯播來源）'),
      analyzed: int('期間內已比對、內文夠長可比對的篇數'),
      pending: int('等待下一次索引的可用內文篇數'),
      pairs: int('門檻以上、兩篇都在期間內的相似配對數'),
      groups: int('同題報導組數（相似配對的連通群組）'),
      citations: int('明示引用則數'),
      windowDays: int('每篇與前後幾天內的他家文章比對'),
    },
    '全量索引的涵蓋：沒有抽樣或篇數上限',
  ),
  nodes: arr(
    obj({
      id: str(),
      name: str(),
      country: str(),
      countryCode: str(),
      articles: int('期間內已比對篇數'),
      external: bool('只被引用、沒有收錄內文的媒體'),
      similar: int('有直接相似配對的文章數'),
      sameByline: int('同署名跨站、無明示來源的文章數'),
      attributed: int('彼此引用或有共同明示來源的文章數'),
      unattributed: int('未辨識稿源的文章數'),
      earliest: int('未辨識稿源配對中標示刊登較早的篇數；不含同署名或時間未確認'),
      later: int('未辨識稿源配對中標示刊登較晚的篇數；不含同署名或時間未確認'),
      outgoing: int('引用其他媒體的篇數'),
      incoming: int('被其他媒體引用的篇數'),
    }),
  ),
  edges: arr(
    obj(
      {
        source: str(),
        target: str(),
        kind: str(undefined, { enum: ['similarity', 'citation'] }),
        relation: str('視覺分類，同署名優先', { enum: ['attributed', 'same-byline', 'unattributed'] }),
        directed: bool('箭頭由 target 指向 source；未辨識稿源僅表示刊登先後'),
        count: int(),
        score: nullable(num()),
        sameByline: int(),
        attributed: int(),
        unattributed: int(),
      },
      'similarity 依視覺分類與方向彙整，count 為直接配對數；citation 的 source 為引用方、target 為明示來源，count 為引用篇數',
      ['relation', 'directed'],
    ),
  ),
});
schemas.StoryGroup = obj({
  id: str(),
  sourceId: nullable(int('展示代表文章 id；不是稿源')),
  articleIds: arr(int(), '同組文章，刊登時間先後排序'),
  tiedFirst: int('同時最早刊登的篇數'),
  pairCount: int('同組相似配對總數'),
  pairs: arr(ref('SimilarityPair'), '分數最高的最多 100 組'),
});
schemas.DiffSegment = arr(
  { oneOf: [int(), str()] },
  '[op, text]：op 0 為兩篇相同、-1 只在較早的 sourceId、1 只在本篇 articleId；寬窄字形與空白不算修改',
);
schemas.TextDiff = obj({
  identical: bool('正文除了站方固定字樣外一字未改'),
  hunks: arr(arr(ref('DiffSegment')), '修改處，依閱讀順序；每處前後附少量相同文字，其餘相同段落省略'),
  more: int('未列出的修改處數'),
  removed: int('只在較早文章的字數'),
  added: int('只在本篇的字數'),
});
schemas.SimilarityEvidence = obj({
  total: int('符合條件的證據總數'),
  page: int(),
  pageSize: int(),
  hiddenSources: int('scope 內媒體的直接比對對象在 scope 外的則數'),
  items: arr(
    obj(
      {
        kind: str(undefined, { enum: ['origin', 'citation'] }),
        key: str(),
        publishedAt: time(),
        articleId: int(),
        sourceId: int('origin：直接比對的另一篇文章 id；不是稿源'),
        groupId: str('origin：同題報導組 id'),
        directPair: nullable(ref('SimilarityPair')),
        diff: obj(
          {
            originalPassage: str('共同片段在 sourceId 文章中的原文，保留標點。限兩篇正文均在公開期內且仍符合比對結果時提供'),
            title: nullable(arr(ref('DiffSegment'), '完整標題，標出修改')),
            body: nullable(ref('TextDiff', '兩篇正文都在刊登後七天公開期內才有；否則或改寫太多無法對齊時為 null')),
          },
          'origin 且有 directPair：本篇相對 sourceId 的修改',
          ['originalPassage'],
        ),
        source: ref('Attribution'),
      },
      'origin 有 sourceId／groupId／directPair；citation 有 source',
      ['sourceId', 'groupId', 'directPair', 'diff', 'source'],
    ),
  ),
  articles: map(ref('SimilarityArticle'), '以 id 為鍵，本頁用到的文章'),
  groups: map(ref('StoryGroup'), '以 id 為鍵，本頁用到的同題報導組'),
});
schemas.SimilarityDaily = obj({
  from: str(),
  to: str(),
  threshold: num(),
  days: arr(str(), '台北日期'),
  totals: obj({
    articles: arr(int(), '每日已比對篇數'),
    pairs: arr(int(), '每日相似配對數（以較晚刊登者的日期計）'),
    identical: arr(int(), '其中內文相同'),
    citations: arr(int(), '每日明示引用則數'),
  }),
  media: arr(
    obj({
      media: str(),
      name: str(),
      articles: arr(int()),
      pairs: arr(int(), '一端為此媒體的配對數'),
      sameByline: arr(int(), '同署名跨站、無明示來源的文章數'),
      attributed: arr(int(), '已註明來源的文章數'),
      unattributed: arr(int(), '未辨識稿源的文章數'),
      copied: arr(
        int(),
        '較早刊登：此媒體先刊出、之後有他媒刊出相似內容的篇數（文章去重，以自身刊登日計；排除同署名、有明示來源、同一分鐘與未確認時間）',
      ),
      copying: arr(
        int(),
        '較晚刊登：此媒體刊出時已有他媒相似文章的篇數（文章去重，以自身刊登日計；排除同署名、有明示來源、同一分鐘與未確認時間）',
      ),
      citing: arr(int(), '此媒體引用他媒的則數'),
      cited: arr(int(), '他媒引用此媒體的則數'),
    }),
    '各陣列與 days 一一對應',
  ),
});
schemas.ArticleSimilarity = obj({
  articleId: int(),
  threshold: num(),
  indexedAt: nullable(time('索引比對時間；null 表示等待中')),
  chars: nullable(int('正規化內文長度；null 表示內文太短或不可比對')),
  windowDays: int(),
  matches: arr(
    obj({
      article: ref('SimilarityArticle'),
      relation: ref('PairRelationInfo'),
      score: num(),
      containment: num(),
      kind: str(undefined, { enum: ['identical', 'high'] }),
      evidence: str('最多 100 字的連續相同片段'),
    }),
    '相似度高者在前',
  ),
});
const relatedArticle = obj({
  id: int(),
  url: str('原站文章網址'),
  media: str(),
  mediaTitle: str(),
  title: str(),
  image: nullable(str()),
  publishedAt: time(),
  sharedTags: arr(str(), '共同標籤，較少見的在前'),
});
schemas.ArticleRelated = obj({
  articleId: int(),
  windowDays: int('只找刊登時間前後幾天內的報導'),
  tags: arr(obj({ tag: str(), articles: int('期間內用到此標籤的篇數'), media: int('期間內用到此標籤的媒體數') }), '本篇的關鍵字'),
  events: arr(
    obj({
      id: int('事件 thread id，網頁在 /eve/{id}/'),
      title: str('事件代表標題'),
      firstTime: time(),
      lastTime: time(),
      majorTags: arr(str(), '事件串的主要標籤，各頁都用這一組稱呼事件'),
      sharedTags: arr(str(), '其中本篇也有的標籤'),
    }),
    '主要標籤與本篇重疊的事件，最多 3 個',
  ),
  otherMedia: arr(relatedArticle, '其他媒體的相關報導，最多 8 篇、每家最多 2 篇'),
  sameMedia: arr(relatedArticle, '同一媒體的相關報導，最多 5 篇'),
});
schemas.JournalistOutlet = obj({ media: ref('MediaKey'), name: str('媒體名稱'), count: int('期間內署名篇數') });
schemas.JournalistSimilarity = obj({
  pairs: int('至少一端是此記者文章的相似配對數'),
  articles: int('有相似配對的自家文章數（去重）'),
  later: int('自家文章比對方晚至少一分鐘刊登的篇數（期間內文章去重，各欄可重疊）；不含同署名跨站或已註明來源'),
  earlier: int('自家文章比對方早至少一分鐘刊登的篇數（期間內文章去重，各欄可重疊）；不含同署名跨站或已註明來源'),
  sameAuthor: int('有同署名相近文章的篇數（期間內文章去重，不保證同一人）'),
  attributed: int('排除同署名後，有明示來源相似配對的篇數（期間內文章去重）'),
  identical: int('正規化內文完全相同的配對數'),
});
schemas.JournalistSummary = obj({
  name: str('署名整理出的人名或筆名'),
  articles: int('期間內署名文章數'),
  media: arr(ref('JournalistOutlet'), '刊登媒體，篇數多者在前'),
  withBody: int('有可比對正文的篇數'),
  cited: int('內文明示引用其他媒體的篇數'),
  latest: time('最近一篇刊登時間'),
  compared: int('相似度索引已比對的篇數'),
  firstSeen: int('已比對文章扣除明示引用、有較早相近版本及時間未確認的文章，依 ID 去重'),
  unmatched: int('已比對但未見達門檻相近文章的篇數；不代表原創'),
  similar: ref('JournalistSimilarity'),
});
schemas.JournalistPair = obj(
  {
    own: ref('SimilarityArticle'),
    other: ref('SimilarityArticle'),
    score: num('正規化內文五字片段的 Dice 相似度'),
    containment: num(),
    sharedShingles: int(),
    kind: str(undefined, { enum: ['identical', 'high'] }),
    evidence: str('最多 100 字的連續相同片段'),
    minutes: int('對方刊登時間減自家刊登時間（分鐘）；正值表示自家較早'),
    relation: str('later 自家較晚、earlier 自家較早、same 一分鐘內', { enum: ['later', 'earlier', 'same'] }),
    sameAuthor: bool('對方文章署同一名字'),
    attributed: bool('已有彼此引用或共同明示來源'),
    publicationUnknown: bool('標示刊登時間尚未確認'),
    ownCitesOther: bool('自家文章明示引用對方媒體'),
    otherCitesOwn: bool('對方文章明示引用自家媒體'),
    diff: obj(
      {
        earlier: str('較早的一篇；修改由它讀到較晚的一篇', { enum: ['own', 'other'] }),
        title: nullable(arr(ref('DiffSegment'), '較晚一篇的完整標題，標出修改')),
        body: nullable(ref('TextDiff', '兩篇正文都在刊登後七天公開期內才有')),
      },
      '只附在自家文章最新的 200 組配對',
    ),
  },
  undefined,
  ['attributed', 'publicationUnknown', 'diff'],
);
schemas.JournalistArticle = obj({
  id: int(),
  media: ref('MediaKey'),
  mediaTitle: str(),
  title: str(),
  url: str(),
  image: nullable(str()),
  publishedAt: time(),
  tags: arr(str()),
  bodyStatus: str(undefined, { enum: ['ok', 'short', 'missing', 'blocked', 'error', 'not_fetched', 'expired'] }),
  bodyChars: int('站內可讀的正文字元數；超過刊登後 7 天為 0'),
  byline: arr(str(), '站方原始署名欄位，未經整理'),
  coauthors: arr(str(), '同篇其他具名作者'),
  attributions: arr(ref('Attribution'), '內文明示引用的媒體'),
  matches: int('這篇與他站的相似配對數'),
  compared: bool('相似度索引是否已比對這篇'),
});
schemas.JournalistDetail = obj({
  name: str(),
  generatedAt: time(),
  hours: int(),
  threshold: num(),
  method: str(),
  stats: obj({
    articles: int(),
    withBody: int(),
    averageChars: nullable(int('可讀正文的平均字元數')),
    cited: int(),
    tags: arr(obj({ tag: str(), count: int() }), '最多 30 個常見標籤'),
    similar: ref('JournalistSimilarity'),
  }),
  media: arr(ref('JournalistOutlet')),
  articles: arr(ref('JournalistArticle'), '期間內署名文章，最新在前，最多 1000 篇'),
  pairs: arr(ref('JournalistPair'), '相似度高者在前'),
  index: obj({
    compared: int('已比對的自家文章數'),
    firstSeen: int('已比對文章扣除明示引用、有較早相近版本及時間未確認的文章，依 ID 去重'),
    unmatched: int('已比對但未見達門檻相近文章的篇數；不代表原創'),
    pending: int('有可用正文、等待索引的自家文章數'),
    windowDays: int('每篇與前後幾天內的他家文章比對'),
  }),
});
schemas.DiscoverySource = obj({
  media: str('文章發現來源代碼，非刊登媒體'),
  title: str('發現來源名稱'),
  url: str('實際發現文章的公開頁面網址'),
  discoveredAt: time('首次經此來源發現文章的時間，不取代刊登時間'),
});
schemas.ContentArticle = obj(
  {
    id: int(),
    media: str(),
    mediaTitle: str(),
    title: str(),
    url: str(),
    image: nullable(str()),
    publishedAt: time('排序用時間；若另有 publishedDate，刊期只有日精度，不代表確知時分'),
    publishedDate: str('經官方證據核實的日期；原站未公開發刊時分', { format: 'date' }),
    publishedDatePrecision: str(undefined, { enum: ['day'] }),
    tags: arr(str()),
    description: nullable(str()),
    summary: nullable(str('媒體提供的獨立摘要；無摘要時為 null，不從正文自動生成')),
    summarySource: nullable(
      str(
        '摘要依據：article:selector、jsonld:abstract、meta:summary、meta:description、meta:og:description、feed:description 或 feed:summary',
      ),
    ),
    authors: arr(str()),
    publisher: ref('OutletIdentity'),
    discoverySources: arr(ref('DiscoverySource')),
    collections: arr(
      obj(
        {
          id: str(),
          media: str(),
          title: str(),
          kind: str(undefined, { enum: ['topic', 'feature'] }),
          self: bool('此文章就是該專題頁本身'),
        },
        undefined,
        ['self'],
      ),
      '單篇內文回傳原站清單中實際收錄此文章的議題與專題，不限日期；self 為 true 的專題即此文章本身',
    ),
  },
  undefined,
  ['publishedDate', 'publishedDatePrecision', 'discoverySources', 'collections'],
);
schemas.CachedContent = obj({
  status: str(undefined, { enum: ['ok', 'short', 'missing', 'blocked', 'error', 'not_fetched', 'expired'] }),
  body: nullable(str('刊登 7 天內已抓取的文字；之後為 null。不保證原站目前仍存在')),
  chars: int(),
  source: nullable(str('擷取方式')),
  fetchedAt: nullable(time()),
  expiresAt: nullable(time('站內提供正文的期限：刊登後 7 天。之後 body 為 null、chars 為 0、status 為 expired。未取得正文時為 null')),
  attributions: arr(ref('Attribution')),
});

interface Param {
  name: string;
  in: 'query' | 'path';
  description: string;
  schema: Schema;
  required?: boolean;
  example?: unknown;
}
const q = (name: string, description: string, schema: Schema = str(), example?: unknown): Param => ({
  name,
  in: 'query',
  description,
  schema,
  ...(example !== undefined ? { example } : {}),
});
const p = (name: string, description: string, schema: Schema = str(), example?: unknown): Param => ({
  name,
  in: 'path',
  required: true,
  description,
  schema,
  ...(example !== undefined ? { example } : {}),
});
const intIn = (min: number, max: number, dflt: number): Schema => ({ type: 'integer', minimum: min, maximum: max, default: dflt });
const categoryParam = q('category', '排行分類，見 /api/v1/categories', { ...str(), default: 'all' }, 'news');
const threadId = p('id', '事件串 id（/api/v1/events 的 threadId）', { type: 'integer', minimum: 1 }, 365);

interface Endpoint {
  path: string;
  method?: 'GET' | 'POST';
  requestBody?: Schema;
  authorized?: boolean;
  status?: number;
  /** Not JSON: true = gzip, or the response's media type. */
  binary?: true | 'image/png' | 'image/webp' | 'image/svg+xml';
  tag: string;
  summary: string;
  description?: string;
  params?: Param[];
  response: Schema;
  errors?: Record<string, string>;
  /** Example request path (with query) for docs; defaults to `path`. */
  example?: string;
  cache?: string;
}

export const API_TAGS = [
  { name: 'vocabulary', description: '共用標籤詞彙快照' },
  { name: 'meta', description: 'API 本身' },
  { name: 'ranking', description: '標籤排行與分類' },
  { name: 'articles', description: '文章搜尋' },
  { name: 'journalists', description: '記者署名與跨媒體相似' },
  { name: 'tags', description: '單一標籤' },
  { name: 'events', description: '事件（同一件事，各家怎麼說）' },
  { name: 'topics', description: '各媒體的議題／專題' },
  { name: 'media', description: '媒體與爬蟲狀態' },
  { name: 'nearline', description: '封存索引與授權取回' },
  { name: 'writing', description: '寫法：轉述社群貼文與標題用詞' },
];

const observationPage = obj(
  {
    path: str('本站路徑（未編碼）'),
    kind: str('event／tag／topic／feature／article／journalist／media／page'),
    title: str(),
    threadTags: arr(str(), '事件頁的主要關鍵字'),
    views: int(),
  },
  undefined,
  ['threadTags'],
);

const creditEntity = obj({
  key: str('署名識別；部門依刊登媒體區分'),
  name: str(),
  kind: str('', { enum: ['person', 'desk', 'organization', 'unknown'] }),
  media: nullable(str('部門或待辨識署名的刊登媒體')),
  organization: nullable(str('已辨識機構的來源代碼')),
  roles: arr(str('原文明確標示的角色')),
});
const creditSummary = {
  allOf: [creditEntity, obj({ articles: int(), latest: time(), outlets: arr(obj({ media: str(), name: str(), count: int() })) })],
};
const bylineFilters = [
  q('hours', '最近幾小時', intIn(1, 720, 48)),
  q('page', '頁碼，從 0 起', intIn(0, 10000, 0)),
  q('media', '限制刊登媒體', str()),
];

export const ENDPOINTS: Endpoint[] = [
  {
    path: '/api/v1/vocabulary/snapshots/current',
    tag: 'vocabulary',
    summary: '目前完整索引詞彙快照',
    description:
      '由受控匯出命令產生，HTTP 請求不查詢全量文章或寫入。涵蓋全部現存文章索引的標籤，不限排名或時間窗；不是人工 canonical 詞典，也不保證記者指派。尚未設定或產生快照時不可用。',
    response: ref('VocabularyManifest'),
    errors: { '404': '尚無快照', '503': '匯出未設定或不可用' },
    cache: '60 秒',
  },
  {
    path: '/api/v1/vocabulary/snapshots/{id}',
    tag: 'vocabulary',
    summary: '讀取固定版本詞彙分頁',
    params: [
      p('id', 'current 回傳的快照 id', str(), '12345678-1234-4234-8234-123456789abc'),
      q('cursor', '上一頁 nextCursor；起始 0', str(), '0'),
      q('limit', '500或5000；預設500。跨頁必須固定limit；5000請核對largePages', int(), '5000'),
      q('compact', '1：省略重複的完整 manifest，只回 snapshot id/時間/總數/pageSize/sha256；預設回完整manifest', str(), '1'),
    ],
    response: obj({
      snapshot: { oneOf: [ref('VocabularyManifest'), ref('VocabularyPageSnapshot')] },
      entries: arr(ref('VocabularyTerm')),
      cursor: str(),
      nextCursor: nullable(str()),
      sha256: str('本頁 entries 的 JSON 陣列加 LF checksum'),
    }),
    description:
      '預設每頁500詞，可用limit=5000；5000頁核對largePages。接受Accept-Encoding:gzip。下載端須核對每頁與完整快照 checksum、筆數，再原子發布。不同快照的 cursor 不得混用。',
    errors: {
      '400': '快照 id 或 cursor 無效',
      '404': '快照不存在',
      '409': '完整分頁已超出3份保留範圍，請重讀current',
      '503': '匯出不可用/校驗失敗',
    },
    cache: '不可變，1 天',
  },
  {
    path: '/api/v1/vocabulary/snapshots/{id}/active',
    tag: 'vocabulary',
    summary: '固定版本的活躍比對子集',
    description:
      '完整詞庫不刪詞。此子集只選非 noise、至少兩字，且近30天實際文章數至少3篇；不套下游記憶體上限。完整分頁保留3份，活躍子集保留7份。',
    params: [
      p('id', '完整快照 id', str(), '12345678-1234-4234-8234-123456789abc'),
      q('cursor', '起始0；使用 nextCursor 續讀', str(), '0'),
      q('limit', '500或5000；預設500；大頁核對active.largePages', int(), '5000'),
      q('compact', '1：使用精簡快照資訊', str(), '1'),
    ],
    response: obj({
      snapshot: { oneOf: [ref('VocabularyManifest'), ref('VocabularyPageSnapshot')] },
      subset: { oneOf: [ref('VocabularyActive'), obj({ total: int(), sha256: str() })] },
      entries: arr(ref('VocabularyTerm')),
      cursor: str(),
      nextCursor: nullable(str()),
      sha256: str(),
    }),
    errors: { '400': 'id/cursor 無效', '404': '快照或活躍子集不存在', '503': '匯出不可用' },
    cache: '不可變，1 天',
  },
  {
    path: '/api/v1/vocabulary/changes',
    tag: 'vocabulary',
    summary: '跨世代的詞彙增量變更',
    params: [
      q('after', '已套用的完整快照或增量世代 id，必填', str(), '12345678-1234-4234-8234-123456789abc'),
      q('target', '目標世代；第一頁省略讀取最新增量，後續頁固定回傳 snapshot.id', str()),
      q('cursor', '上一頁 nextCursor', str(), '0'),
    ],
    response: obj({
      snapshot: { oneOf: [ref('VocabularyManifest'), ref('VocabularyDelta')] },
      entries: arr({
        oneOf: [
          obj({ action: str('', { const: 'upsert' }), term: ref('VocabularyTerm'), active: bool('發布時是否在主要活躍集') }),
          obj({ action: str('', { const: 'absent-from-index' }), id: str(), label: str(), active: bool('固定false') }),
        ],
      }),
      cursor: str(),
      nextCursor: nullable(str()),
      sha256: str(),
    }),
    description:
      '每十分鐘增量，依世代先後串接 changes；每頁最多500筆，世代交界可少於500筆。同詞可重複 upsert，為絕對統計值，按頁序冪等套用。snapshot 可為完整 manifest 或 kind=delta 的世代資訊，delta 沒有完整 pages。完整快照每天一次；保留最近三份完整快照及其間增量，過期鏈回409後重新下載 current。absent-from-index 不推論編輯刪除。',
    errors: { '400': '參數無效', '404': '目標快照不存在', '409': 'resnapshotRequired=true，需全量重同步', '503': '匯出不可用' },
    cache: '60 秒',
  },
  {
    path: '/api/status',
    tag: 'meta',
    summary: 'API 回應狀態與各端點用途',
    description:
      '瀏覽器以 HTML 顯示，程式以 JSON 讀取。API 表示本端點可回應，Nearline 表示封存服務可回應；不代表每個查詢或取回作業已成功。',
    response: obj({
      status: str(undefined, { enum: ['ok', 'degraded'] }),
      scope: str(),
      description: str(),
      services: arr(obj({ name: str(), status: str(undefined, { enum: ['ok', 'unavailable'] }), description: str() })),
      endpoints: arr(obj({ path: str(), method: str(), description: str() })),
    }),
    cache: '不快取',
  },
  {
    path: '/api/v1/nearline/archives',
    tag: 'nearline',
    summary: '查詢封存 metadata 索引',
    description:
      '按 table／generation／來源主鍵或 hash 定位封存資料；不支援逐篇日期、關鍵字、正文搜尋。取回時提交 entryId 與 indexRevision。',
    params: ['source', 'kind', 'generation', 'table', 'legacyId', 'articleId', 'objectHash', 'id', 'cursor']
      .map((name) => q(name, '封存查詢條件；ID／主鍵必須是十進位字串', str()))
      .concat([q('limit', '每頁筆數', intIn(1, 100, 50))]),
    response: obj({
      format: str(),
      indexRevision: str(),
      indexBuiltAt: time(),
      count: int(),
      entries: arr({ type: 'object', additionalProperties: true }),
      nextCursor: nullable(str()),
      sourceSnapshots: arr({ type: 'object', additionalProperties: true }),
    }),
    errors: { '400': '查詢條件無效', '503': '索引未配置或服務不可用' },
    cache: '不快取',
    example: '/api/v1/nearline/archives?table=tag_cna&kind=sql_data&limit=1',
  },
  {
    path: '/api/v1/nearline/status',
    tag: 'nearline',
    summary: '封存索引更新狀況',
    response: obj({ indexRevision: str(), indexBuiltAt: time(), refresh: nullable({ type: 'object', additionalProperties: true }) }),
    errors: { '503': '服務不可用' },
    cache: '不快取',
  },
  {
    path: '/api/v1/nearline/retrievals',
    method: 'POST',
    tag: 'nearline',
    summary: '排隊取回指定封存資料',
    authorized: true,
    status: 202,
    description:
      '需要 Bearer token。提交一個封存項目後，以作業 ID 查進度、讀取結果或下載檔案。結果保留 24 小時，不改變文章正文的公開期限。',
    requestBody: obj({ entryId: str(), indexRevision: str(), selector: obj({ legacyId: str('原始主鍵，十進位字串') }) }, undefined, [
      'selector',
    ]),
    response: { type: 'object', additionalProperties: true },
    errors: {
      '400': '格式錯誤',
      '401': '需要授權',
      '404': 'entry 不存在',
      '409': '索引版本改變或來源缺口',
      '413': '超過隔離還原預算',
      '429': 'queue 已滿',
      '503': '空間不足或服務不可用',
    },
    cache: '不快取',
  },
  {
    path: '/api/v1/nearline/retrievals/{id}',
    tag: 'nearline',
    summary: '取回作業進度',
    authorized: true,
    params: [p('id', '取回 job ID', str(), '0123456789abcdef0123456789abcdef')],
    response: { type: 'object', additionalProperties: true },
    errors: { '401': '需要授權', '404': '作業不存在' },
    cache: '不快取',
  },
  {
    path: '/api/v1/nearline/retrievals/{id}/results',
    tag: 'nearline',
    summary: '分頁讀取封存取回結果',
    authorized: true,
    params: [
      p('id', '取回 job ID', str(), '0123456789abcdef0123456789abcdef'),
      q('cursor', '前頁 nextCursor', str()),
      q('limit', '每頁筆數', intIn(1, 100, 50)),
    ],
    response: obj({
      jobId: str(),
      result: { type: 'object', additionalProperties: true },
      count: int(),
      entries: arr({ type: 'object', additionalProperties: true }),
      nextCursor: nullable(str()),
    }),
    errors: { '400': '分頁參數錯誤', '401': '需要授權', '409': '結果尚未完成', '410': '結果已過期' },
    cache: '不快取',
  },
  {
    path: '/api/v1/nearline/retrievals/{id}/files/{role}',
    tag: 'nearline',
    summary: '下載經驗證的封存 SQL 分包',
    authorized: true,
    binary: true,
    params: [
      p('id', '取回 job ID', str(), '0123456789abcdef0123456789abcdef'),
      p('role', 'schema、data 或 programs', str('檔案用途', { enum: ['schema', 'data', 'programs'] }), 'schema'),
    ],
    response: str('gzip SQL', { format: 'binary' }),
    errors: { '401': '需要授權', '404': '檔案不存在', '409': '校驗失敗', '410': '結果已過期' },
    cache: '不快取',
  },
  {
    path: '/api/v1/nearline/retrievals/{id}/retry',
    method: 'POST',
    tag: 'nearline',
    summary: '重試失敗的取回作業',
    authorized: true,
    status: 202,
    params: [p('id', '取回 job ID', str(), '0123456789abcdef0123456789abcdef')],
    requestBody: obj({}),
    response: { type: 'object', additionalProperties: true },
    errors: { '401': '需要授權', '409': '作業非失敗狀態或已達三次上限' },
    cache: '不快取',
  },
  {
    path: '/api/v1/reader-presence',
    tag: 'meta',
    summary: '本站最近 90 秒的線上讀者估計',
    description:
      '單一 gateway 記憶體內的短期連線估計，不是 GA4 人數，不持久保存或按 IP 分組；服務重啟會歸零。此公開 GET 只回傳總數，不回傳識別碼。',
    cache: 'no-store',
    response: obj({ activeReaders: int('最近 90 秒送過心跳且未離開的讀者數'), windowSeconds: int('統計時間窗，固定 90 秒') }),
  },
  {
    path: '/api/v1/bylines',
    tag: 'journalists',
    summary: '所有新聞署名：個人、團隊、機構與待辨識',
    description:
      '依公開署名自動分類。部門依刊登媒體區分；同名不保證同一人。原文角色不推定職業；共同署名各自計入，篇數不可相加。沿用個人署名移除名單。',
    params: [
      ...bylineFilters,
      q('kind', '署名類型', str('', { enum: ['person', 'desk', 'organization', 'unknown'] })),
      q('q', '搜尋署名名稱', str()),
      q(
        'sort',
        '對全部結果排序：articles 篇數、name 署名、outlet 刊登媒體。指定媒體時，明訂排序才依該媒體篇數排序；省略 sort 與 dir 時仍依總篇數排序',
        str('', { enum: ['articles', 'name', 'outlet'] }),
      ),
      q('dir', '排序方向；預設篇數 desc，其他 asc', str('', { enum: ['asc', 'desc'] })),
    ],
    response: obj({
      generatedAt: time(),
      hours: int(),
      page: int(),
      pageSize: int(),
      total: int(),
      credited: int('可辨識署名文章数'),
      counts: map(int()),
      outlets: arr(obj({ media: str(), name: str() })),
      bylines: arr(creditSummary),
    }),
    errors: { '400': '無效的篩選條件' },
    cache: '2 分鐘',
    example: '/api/v1/bylines?hours=48&kind=organization',
  },
  {
    path: '/api/v1/bylines/{key}',
    tag: 'journalists',
    summary: '單一署名的文章與原文角色',
    params: [p('key', '署名總覽回傳的 key，放進路徑時需 URL 編碼', str()), ...bylineFilters],
    response: obj({
      generatedAt: time(),
      hours: int(),
      page: int(),
      pageSize: int(),
      total: int(),
      byline: creditSummary,
      articles: arr(
        obj({
          id: int(),
          media: str(),
          mediaTitle: str(),
          title: str(),
          url: str(),
          image: nullable(str()),
          publishedAt: time(),
          tags: arr(str()),
          credits: arr(str('原文署名')),
          entities: arr(creditEntity),
          attributions: arr(ref('Attribution')),
        }),
      ),
    }),
    errors: { '400': '無效的署名或篩選條件', '404': '本期沒有這個署名' },
    cache: '2 分鐘',
    example: '/api/v1/bylines/organization%3Acna?hours=48',
  },

  {
    path: '/api/v1/site-observation',
    tag: 'meta',
    summary: '本站流量：GA4 與 Search Console 每日彙整',
    description:
      'worker 每小時自 GA4（台灣時間）與 Search Console（美國太平洋時間，含尚未定案的近日資料）讀取彙整數字，近幾天每次重抓覆蓋；live 為 GA Realtime 最近 30 分鐘，約每 2 分鐘更新，超過 15 分鐘未更新則為 null。只含 tag.observe.tw 的流量；不含搜尋字詞、站內搜尋內容或使用者識別資料。traffic／search 在尚無資料時為 null；traffic.daily 從開始追蹤日補零。content 為讀者造訪的內容頁（事件、標籤、議題、專題、文章、記者、媒體），pages 含首頁與索引頁。vitals 需 GA4 已登錄 metric_name／metric_rating 自訂維度，否則為 null。',
    params: [q('days', '期間（含今天）', { type: 'integer', enum: [7, 28, 90], default: 28 })],
    cache: '1 分鐘',
    errors: { '400': 'days 不是 7、28 或 90' },
    response: obj({
      updatedAt: nullable(time()),
      live: nullable(
        obj({
          fetchedAt: time(),
          activeUsers: int('最近 30 分鐘活躍使用者'),
          views: int('最近 30 分鐘瀏覽'),
          perMinute: arr(int(), '每分鐘瀏覽，30 筆，最舊在前'),
        }),
      ),
      days: int(),
      start: str('台北日期 YYYY-MM-DD'),
      end: str('今天（台北）'),
      trackingSince: nullable(str('GA4 第一筆資料的日期')),
      traffic: nullable(
        obj({
          daily: arr(obj({ date: str(), views: int(), sessions: int(), users: int('當日活躍使用者') })),
          views: int(),
          sessions: int(),
          channels: arr(obj({ name: str('GA4 預設管道群組'), value: int('工作階段') })),
          devices: arr(obj({ name: str('desktop／mobile／tablet'), value: int('工作階段') })),
          events: arr(obj({ name: str('open_original／select_content／rss_click／app_installed'), value: int() })),
        }),
      ),
      pages: arr(observationPage, '瀏覽最多的 20 頁'),
      content: arr(observationPage, '瀏覽最多的 10 個內容頁'),
      search: nullable(
        obj({
          daily: arr(obj({ date: str(), clicks: int(), impressions: int(), position: num('平均排名') })),
          clicks: int(),
          impressions: int(),
          position: nullable(num('以曝光加權的平均排名')),
          pages: arr(
            obj(
              { path: str(), kind: str(), title: str(), threadTags: arr(str(), '事件頁的主要關鍵字'), clicks: int(), impressions: int() },
              undefined,
              ['threadTags'],
            ),
            '搜尋點擊最多的 10 頁',
          ),
        }),
      ),
      vitals: nullable(arr(obj({ name: str('LCP／INP／CLS'), good: int(), needsImprovement: int(), poor: int() }), '各評級的樣本數')),
    }),
  },
  {
    path: '/api/v1/similarity',
    tag: 'articles',
    summary: '內文相似與明確引用關係',
    description:
      '讀取全量相似度索引：每篇可用內文都與前後 7 天內其他媒體的全部文章比對，配對永久保存，每 10 分鐘更新；排除「內容」聯播來源。index 揭露期間內的比對篇數與尚待比對篇數。相似連線只使用直接比對，依同署名、明示來源與刊登先後分開彙整；citation 由刊登媒體指向明確提及來源，並不保證最初作者。文章證據另由 /api/v1/similarity/evidence 分頁取得。',
    params: [
      q('hours', '回溯小時；與 from／to 擇一', intIn(1, 168, 48)),
      q('from', '起始台北日期 YYYY-MM-DD（與 to 一起使用，最多 31 天）', str()),
      q('to', '結束台北日期 YYYY-MM-DD（含）', str()),
      q('threshold', '最低 Dice 相似度', { type: 'number', minimum: 0.5, maximum: 1, default: 0.65 }),
    ],
    response: ref('Similarity'),
    errors: { '400': '參數無效' },
    cache: '小時查詢 1 分鐘；日期區間 10 分鐘',
  },
  {
    path: '/api/v1/similarity/evidence',
    tag: 'articles',
    summary: '相似與引用證據（分頁）',
    description:
      '與 /api/v1/similarity 相同期間與門檻的全部證據，最新在前，每頁 20 則。origin 為直接比對的相似文章配對，不推定稿源；citation 為明示引用。可依媒體、連線、方向與關鍵字（標題、媒體、署名、相同片段）篩選，也可限定相似度範圍、署名有無、刊登時間差與同一則新聞篇數，或依相似度排序。',
    params: [
      q('hours', '回溯小時；與 from／to 擇一', intIn(1, 168, 48)),
      q('from', '起始台北日期 YYYY-MM-DD（與 to 一起使用，最多 31 天）', str()),
      q('to', '結束台北日期 YYYY-MM-DD（含）', str()),
      q('threshold', '最低 Dice 相似度', { type: 'number', minimum: 0.5, maximum: 1, default: 0.65 }),
      q('mode', '關係類型', { type: 'string', enum: ['all', 'similarity', 'citation'], default: 'all' }),
      q('node', '只看與此媒體有關的證據', str()),
      q('edgeRelation', '相似連線視覺分類（同署名優先）', { type: 'string', enum: ['attributed', 'same-byline', 'unattributed'] }),
      q('edgeDirected', '該相似連線是否有箭頭', { type: 'string', enum: ['true', 'false'] }),
      q('edgeKind', '只看一條連線：類型（需同時給 source、target）', { type: 'string', enum: ['similarity', 'citation'] }),
      q('source', '連線起點媒體', str()),
      q('target', '連線終點媒體', str()),
      q('direction', '引用：outgoing 引用他媒、incoming 被引用；相似配對無方向，忽略此參數', {
        type: 'string',
        enum: ['all', 'outgoing', 'incoming'],
        default: 'all',
      }),
      q('scope', '逗號分隔的媒體；兩端都要在內', str()),
      q('focus', '逗號分隔的媒體；至少一端在內', str()),
      q('relation', '相似配對來源線索，指定時只回相似配對', str(undefined, { enum: ['attributed', 'same-byline', 'unattributed'] })),
      q('q', '關鍵字（最多 100 字元）', str()),
      q('minScore', '直接比對相似度下限（0–1）；指定時不列明示引用', { type: 'number', minimum: 0, maximum: 1 }),
      q('maxScore', '直接比對相似度上限（0–1）；指定時不列明示引用', { type: 'number', minimum: 0, maximum: 1 }),
      q('bylines', '署名：both 兩篇都有、missing 至少一篇沒有、none 都沒有；明示引用只看引用方', {
        type: 'string',
        enum: ['both', 'missing', 'none'],
      }),
      q('gap', '兩篇刊登時間差：same 1 分鐘內、hour 1 小時內、later 超過 1 小時；指定時不列明示引用', {
        type: 'string',
        enum: ['same', 'hour', 'later'],
      }),
      q('minGroup', '同一則新聞至少幾篇；指定時不列明示引用', { type: 'integer', minimum: 2, maximum: 1000 }),
      q('sort', '排序：latest 最新在前、score 相似度高到低', { type: 'string', enum: ['latest', 'score'], default: 'latest' }),
      q('page', '頁碼，從 0 開始', { type: 'integer', minimum: 0, default: 0 }),
    ],
    response: ref('SimilarityEvidence'),
    errors: { '400': '參數無效' },
    cache: '小時查詢 1 分鐘；日期區間 10 分鐘',
    example: '/api/v1/similarity/evidence?hours=48&node=cna&mode=similarity',
  },
  {
    path: '/api/v1/similarity/daily',
    tag: 'articles',
    summary: '每日相似配對與引用統計',
    description: '每日已比對篇數、相似配對、內文相同與明示引用，並分列各媒體。資料自 2026 年 9 月開始累積並永久保存。',
    params: [
      q('from', '起始台北日期 YYYY-MM-DD；預設 to 前 29 天', str()),
      q('to', '結束台北日期（含）；預設今天', str()),
      q('threshold', '最低 Dice 相似度', { type: 'number', minimum: 0.5, maximum: 1, default: 0.65 }),
    ],
    response: ref('SimilarityDaily'),
    errors: { '400': '參數無效（最多 366 天）' },
    cache: '含今天 5 分鐘；過去日期 1 小時',
  },
  {
    path: '/api/v1/articles/{id}/similarity',
    tag: 'articles',
    summary: '單篇文章的他站相似報導',
    description: '索引為這篇保存的全部相似配對：與前後 7 天內其他媒體文章比對的結果，刊登多久之後仍可查詢。',
    params: [
      p('id', '文章 id', { type: 'integer', minimum: 1 }, 1),
      q('threshold', '最低 Dice 相似度', { type: 'number', minimum: 0.5, maximum: 1, default: 0.65 }),
    ],
    response: ref('ArticleSimilarity'),
    errors: { '400': '參數無效', '404': '文章不存在' },
    cache: '5 分鐘',
  },
  {
    path: '/api/v1/journalists',
    tag: 'journalists',
    summary: '期間內具名記者一覽',
    description:
      '從文章署名整理出人名或筆名（排除媒體、部門、通訊社、職稱、電頭與責任編輯），列出各自的刊登媒體與篇數。相似統計取自同期間、同門檻的全量相似度索引；compared 為已比對篇數。同名不同人不會分開；較晚刊登只是閱讀線索，不是抄襲判定。',
    params: [
      q('hours', '回溯小時', intIn(1, 168, 48)),
      q('threshold', '最低 Dice 相似度', { type: 'number', minimum: 0.5, maximum: 1, default: 0.65 }),
      q('limit', '最多回傳人數（依篇數排序）', intIn(1, 3000, 500)),
    ],
    response: obj({
      generatedAt: time(),
      hours: int(),
      threshold: num(),
      method: str(),
      index: obj({
        analyzed: int('期間內已比對篇數'),
        pairs: int('期間內門檻以上的相似配對數'),
        windowDays: int(),
        from: time('期間起點'),
      }),
      totals: obj({ journalists: int('具名人數'), articles: int('有人名署名的文章數'), credited: int('有任何署名欄位的文章數') }),
      limit: int(),
      journalists: arr(ref('JournalistSummary')),
    }),
    errors: { '400': '參數無效' },
    cache: '2 分鐘',
    example: '/api/v1/journalists?hours=48&limit=50',
  },
  {
    path: '/api/v1/journalists/{name}',
    tag: 'journalists',
    summary: '單一記者的文章、刊登媒體與他站相似配對',
    description:
      '列出期間內署此名字的文章（以站方署名欄位比對，再以同一套人名整理規則確認）。相似配對來自全量相似度索引：每篇已比對的文章都與前後 7 天內其他媒體的全部文章比對，排除「內容」聯播來源。同署名的跨站版本另計為 sameAuthor。',
    params: [
      p('name', '人名或筆名（2–40 字）', str(), '彭巧蓁'),
      q('hours', '回溯小時', intIn(1, 720, 168)),
      q('threshold', '最低 Dice 相似度', { type: 'number', minimum: 0.5, maximum: 1, default: 0.65 }),
    ],
    response: ref('JournalistDetail'),
    errors: { '400': '參數無效', '404': '期間內沒有文章署此名字' },
    cache: '5 分鐘',
    example: '/api/v1/journalists/%E5%BD%AD%E5%B7%A7%E8%93%81?hours=168',
  },
  {
    path: '/api/v1/articles/{id}/related',
    tag: 'articles',
    summary: '延伸閱讀：同題的其他報導、關鍵字與事件',
    description:
      '刊登前後 3 天內與本篇共用標籤的報導，依標籤稀有度（IDF）與標題相近程度排序：共用 3 個以上標籤即列入；只共用 1–2 個時需標題也相近。標題幾乎相同的轉載只列一篇；內文相似的文章另見 /api/v1/articles/{id}/similarity，這裡不重複。事件依主要標籤重疊判斷，單一常見標籤（如選舉）不足以歸入。',
    params: [p('id', '文章 id', { type: 'integer', minimum: 1 }, 1)],
    response: ref('ArticleRelated'),
    errors: { '400': '文章 id 無效', '404': '文章不存在' },
    cache: '5 分鐘',
  },
  {
    path: '/api/v1/articles/{id}/content',
    tag: 'articles',
    summary: '單篇內文（刊登 7 天內）',
    params: [p('id', '文章 id', { type: 'integer', minimum: 1 }, 1)],
    response: obj({ article: ref('ContentArticle'), content: ref('CachedContent') }),
    errors: { '400': '文章 id 無效', '404': '文章不存在' },
    cache: '1 分鐘',
  },
  {
    path: '/api/v1/media/{media}/keywords',
    tag: 'media',
    summary: '媒體報導關鍵字',
    description:
      '統計期間內最新最多 2000 篇的標籤與標題關鍵詞，排除新聞分類與通用詞；每篇每詞計一次。標題詞彙沿用近 7 天跨媒體標籤字典。與文章列表分頁無關。每個詞另與同類別排行榜基準媒體（不含本站）同期的報導比例比較：至少 3 篇且比例達同類媒體 3 倍以上者標為 distinctive。同類比較每個期間快取 10 分鐘，尚未算好時 comparison 為 null。',
    params: [p('media', '媒體代碼', str(), 'rti'), q('hours', '回溯刊登小時', intIn(1, 168, 168))],
    response: obj({
      media: str(),
      hours: int(),
      from: time(),
      to: time(),
      sampledArticles: int('實際取樣文章數'),
      capped: bool('期間文章超過 2000 篇，僅取最新文章'),
      comparison: nullable(
        obj(
          {
            group: str('比較的排行榜基準類別，例如 news、3c；本站類別沒有基準時用 news'),
            articles: int('同類媒體的文章數'),
            media: int('同類媒體家數'),
          },
          '同類媒體基準；尚未算好時為 null',
        ),
      ),
      terms: arr(
        obj({
          label: str(),
          count: int('包含此詞的文章數'),
          share: num('包含此詞的文章占取樣文章的比例'),
          peerShare: nullable(num('同類媒體同期包含此詞的文章比例')),
          distinctive: bool('本站報導比例明顯高於同類媒體（至少 3 篇且達 3 倍）'),
        }),
      ),
    }),
    errors: { '400': '參數無效', '404': '媒體不存在' },
    cache: '2 分鐘',
  },
  {
    path: '/api/v1/media/{media}/content',
    tag: 'media',
    summary: '媒體內文庫列表',
    description:
      '以文章 id 遞減分頁；僅回傳內文狀態與長度，單篇內文另由 content API 取得。google_news 與 dongtaiwang 列出經該來源發現的文章；sourceKind 為 discovery、publisher 為 null，每篇文章仍歸屬原刊登媒體。discoverySources 記錄發現來源及網址。',
    params: [
      p('media', '媒體代碼', str(), 'cna'),
      q('limit', '每頁筆數', intIn(1, 100, 40)),
      q('cursor', '上一頁 nextCursor', str()),
      q('q', '標題、摘要或完整標籤關鍵字（最多 60 字元）', str()),
      q('hours', '僅列出近幾小時刊登的文章；省略則不限時間', { type: 'integer', minimum: 1, maximum: 168 }),
    ],
    response: obj({
      media: str(),
      title: str(),
      generatedAt: time('這份文章列表的產生時間'),
      sourceKind: str('discovery 為文章發現來源；publisher 為刊登媒體', { enum: ['discovery', 'publisher'] }),
      publisher: nullable(ref('OutletIdentity')),
      limit: int(),
      count: int(),
      nextCursor: nullable(str()),
      articles: arr({ allOf: [ref('ContentArticle'), obj({ bodyStatus: str(), bodyChars: int(), contentFetchedAt: nullable(time()) })] }),
    }),
    errors: { '400': '參數無效', '404': '媒體不存在' },
    cache: '1 分鐘',
  },
  {
    path: '/api/v1',
    tag: 'meta',
    summary: 'API 索引',
    description: '列出所有端點與文件位置。',
    response: obj({
      name: str(),
      version: str(),
      docs: str('人看的文件'),
      openapi: str('OpenAPI 3.1 規格'),
      endpoints: arr(obj({ method: str(), path: str(), summary: str(), example: str() })),
    }),
    cache: '1 小時',
  },
  {
    path: '/api/v1/openapi.json',
    tag: 'meta',
    summary: 'OpenAPI 3.1 規格',
    description: '可匯入 Swagger UI、Postman、openapi-generator 等工具。',
    response: { type: 'object' },
    cache: '1 小時',
  },
  {
    path: '/api/v1/categories',
    tag: 'ranking',
    summary: '排行分類',
    description:
      '排行與分析用的媒體群組，可用於 `category` 參數，含 blue／green 兩個政治傾向群組。只列至少有一家媒體的群組；`ranked` 為 false 的群組沒有固定排行名單，/api/v1/ranking 不會有快照。讀者看到的媒體標籤來自網站雷達，見 /api/v1/media-stats 的 labels。',
    response: arr(
      obj({
        key: str('分類代碼'),
        label: str('中文名稱'),
        media: int('分類內媒體數'),
        members: arr(str(), '分類內的媒體代碼'),
        ranked: bool('是否有標籤排行'),
      }),
    ),
  },
  {
    path: '/api/v1/ranking-pools',
    example: '/api/v1/ranking-pools?category=news&since=2026-10-13T16%3A00%3A00Z&until=2026-10-14T12%3A00%3A00Z&gate=early&order=score',
    tag: 'ranking',
    summary: '指定刊登時間窗的完整合格詞池快照',
    description:
      '嚴格半開 UTC [since,until)，最多7天且until不得在未來。沿用固定媒體基準、noise/媒體自名排除、跨媒體資格及分數公式；先依文章去重、資格篩選後才排名，沒有500詞截斷。唯讀一致性快照，依媒體時間索引分批；完整空池available=true，缺覆盖/來源失敗/安全上限回503 unavailable。相同條件重用10分鐘；每程序最多一個生成中、每分鐘2份新快照，超限429。私有持久gzip頁檔，24小時過期；512MiB初期容量上限回503，保留舊檔不自動刪除。',
    params: [
      q('category', '固定排行分類，預設news，見 /api/v1/categories', { ...str(), default: 'news' }, 'news'),
      { ...q('since', '含起點，嚴格UTC ISO8601', time(), '2026-10-13T16:00:00Z'), required: true },
      { ...q('until', '不含終點，兩站共用相同cutoff', time(), '2026-10-14T12:00:00Z'), required: true },
      q(
        'gate',
        'all／early 至少2家各2篇／broad 至少3家、2家各2篇、1家3篇',
        str('', { enum: ['all', 'early', 'broad'], default: 'early' }),
        'early',
      ),
      q('order', '目前score；burst/growth拒絕，不替換成24h結果', str('', { enum: ['score'], default: 'score' }), 'score'),
    ],
    response: ref('RankingPoolManifest'),
  },
  {
    path: '/api/v1/ranking-pools/{snapshotId}',
    tag: 'ranking',
    summary: '讀取不可變時間窗詞池的完整分頁',
    description:
      '所有頁綁同一snapshot/window/basis。cursor為opaque，跨快照409、錯誤400、過期409、不存在404。limit1..5000，gzip。checksum為依rank逐筆canonical JSON加\\n的UTF-8 SHA256；property順序tag,tagId,rank,score,articleCount,mediaCount,media，media keys按UTF-8字節排序，最後一筆仍有換行，空池校驗空字串。完整掃到nextCursor=null再驗總數與checksum。',
    params: [
      p('snapshotId', '快照SHA256 ID', str(), '0'.repeat(64)),
      q('cursor', '上一頁nextCursor', str()),
      q('limit', '每頁筆數', intIn(1, 5000, 500), 500),
    ],
    response: obj({
      ...(schemas.RankingPoolManifest.properties as Record<string, Schema>),
      offset: int(),
      limit: int(),
      entries: arr(ref('RankingPoolEntry')),
      nextCursor: nullable(str()),
    }),
  },
  {
    path: '/api/v1/ranking',
    tag: 'ranking',
    summary: '標籤排行（每 10 分鐘更新）',
    description:
      '過去 24 小時各媒體文章標籤的排行，每 10 分鐘重算一次、以整點小時存快照。`order=burst`（預設）依爆發力、`order=score` 依正規化分數、`order=growth` 只列升溫量大於零的詞並依升溫量排序。`gate=early`／`broad` 篩跨媒體門檻，先篩選再取 limit；growth 預設 early，其他預設 all。只涵蓋目前保存的排行候選詞。`signals=1` 加入近期首次收錄與相似稿比對證據；`at` 可取過去某個時間點的快照，證據不使用快照以後的收錄或比對結果。',
    params: [
      categoryParam,
      q(
        'order',
        '排序：burst 爆發力／score 分數／growth 升溫量',
        { ...str(), enum: ['burst', 'score', 'growth'], default: 'burst' },
        'growth',
      ),
      q(
        'gate',
        '跨媒體門檻：all 不限／early 至少 2 家各 2 篇／broad 至少 3 家、2 家各 2 篇、1 家 3 篇；growth 預設 early，其他預設 all',
        str('', { enum: ['all', 'early', 'broad'] }),
        'early',
      ),
      q('limit', '筆數', intIn(1, 500, 50), 20),
      q('at', '取這個時間（ISO 8601）以前最新的快照', time(), '2026-09-30T12:00:00+08:00'),
      q('trend', '1 表示附上每小時篇數與 24 小時移動平均；截至快照計算時間前的最後完整小時', str('', { enum: ['0', '1'] }), '1'),
      q('related', '1 表示附上每個標籤最常一起出現的標籤', str('', { enum: ['0', '1'] }), '1'),
      q('signals', '1 表示附上近期首次收錄與相似稿比對證據', str('', { enum: ['0', '1'] }), '1'),
      q(
        'ranks',
        '1 表示附上每個標籤最近 24 小時的爆發力名次（由每小時快照重算，只在 order=burst 時提供）',
        str('', { enum: ['0', '1'] }),
        '1',
      ),
      q('archive', '1 表示附上首次出現、全部歷史的單日高峰，以及這個分類的上榜紀錄', str('', { enum: ['0', '1'] }), '1'),
      q(
        'sort',
        'first 依首次出現、peak 依單日高峰日期，在全部符合條件的詞中排序後再取 limit；尚未算出的詞排最後。position 仍是依 order 的名次',
        str('', { enum: ['first', 'peak'] }),
      ),
      q('dir', 'sort 的方向，預設 desc（新的在前）', str('', { enum: ['asc', 'desc'] })),
    ],
    response: obj({
      snapshot: obj({
        id: int(),
        category: str(),
        hourStart: time('快照所屬小時（UTC）'),
        computedAt: time('計算時間'),
        weight: num('固定基準名單的媒體數'),
        basis: ref('RankingBasis'),
        available: bool('是否已滿足基準的 24 小時收錄範圍'),
        articleCount: nullable(int('視窗內基準媒體文章數；舊快照無法完整重建時為 null')),
        mediaCount: nullable(int('視窗內基準媒體中有發文的家數；舊快照為 null')),
        historyAvailable: arr(int(), '有歷史快照可比較的小時數'),
      }),
      order: str(undefined, { enum: ['burst', 'score', 'growth'] }),
      gate: str(undefined, { enum: ['all', 'early', 'broad'] }),
      matchedCount: int('目前保存的候選詞中符合排序與門檻條件的總數，尚未套用 limit'),
      unknownGrowthCount: int('符合媒體門檻、但升溫量因歷史不足而未知的候選詞數'),
      entries: arr(ref('RankingEntry')),
    }),
    errors: { '400': '`at` 格式錯誤、`limit` 不是 1 到 500 的整數，或 order／gate 不支援', '404': '未知分類，或該時間以前沒有快照' },
    example: '/api/v1/ranking?category=news&limit=20',
  },
  {
    path: '/api/v1/articles',
    tag: 'articles',
    summary: '文章搜尋',
    description: `依時間窗、關鍵字（標題、摘要或標籤）、媒體、分類、政治傾向、標籤篩選所有爬到的文章，新到舊排序。關鍵字只比對標題、摘要與標籤，不搜尋內文（站內正文只保留刊登後 7 天）。給 \`facets=1\` 會另外回傳整個查詢（不限本頁）依媒體與政治傾向的篇數。時間窗預設為過去 24 小時，最長 ${MAX_SPAN_DAYS} 天。還有下一頁時 \`nextCursor\` 不為 null，把它原樣放進 \`cursor\` 參數（其他參數不變）取下一頁。`,
    params: [
      q('q', '標題或摘要包含這段文字，或文章帶有完全相同的標籤（最多 60 字）', str(), '颱風'),
      q('credit', '原文署名包含這段文字，最多 120 字', str()),
      q('source', '明示引用的來源代碼，例如 cna、reuters', str()),
      q('section', '原站分類完整名稱（完全相符）', str()),
      q('media', '媒體代碼，逗號分隔（最多 50 個）', str(), 'cna,pts'),
      q('category', '排行分類（例如 news、blue、green），與 media 同時給則取交集', str(), 'green'),
      q('camp', '政治傾向：blue、green 或 other（不在藍綠名單的媒體）', str('', { enum: ['blue', 'green', 'other'] }), 'blue'),
      q('tag', '文章帶有這個標籤（完全相符）', str(), '賴清德'),
      q('since', '起始時間（含）：ISO 8601，或 YYYY-MM-DD 表示台北時間當天 0 點', str(), '2026-09-30'),
      q('until', '結束時間（不含），格式同 since；預設現在', str(), '2026-10-01'),
      q('hours', '沒給 since 時，從 until 往前幾小時', { type: 'number', exclusiveMinimum: 0, default: 24 }, 72),
      q('limit', '每頁筆數', intIn(1, MAX_LIMIT, 50), 20),
      q('cursor', '上一頁回應的 nextCursor', str()),
      q('facets', '1 表示回傳 facets（整個查詢的總數、各政治傾向與各媒體篇數）', str('', { enum: ['0', '1'] }), '1'),
      q('trend', '與 facets=1 合用，回傳各媒體逐時或逐日篇數', str('', { enum: ['0', '1'] }), '1'),
      q('settled', '1 表示略過刊登時間還沒確認的文章（datePending 為 true 的那些），facets 也一併略過', str('', { enum: ['0', '1'] }), '1'),
    ],
    response: obj(
      {
        query: obj({
          q: nullable(str()),
          credit: nullable(str()),
          source: nullable(str()),
          section: nullable(str()),
          media: nullable(arr(ref('MediaKey'))),
          category: nullable(str()),
          tag: nullable(str()),
          camp: nullable(camp),
          since: time(),
          until: time(),
          limit: int(),
        }),
        count: int('本頁筆數'),
        facets: obj(
          {
            total: int('整個查詢的篇數'),
            camps: obj({ blue: int(), green: int(), other: int() }, '各政治傾向篇數'),
            media: arr(obj({ media: ref('MediaKey'), count: int() }), '各媒體篇數，多到少'),
            trend: obj(
              {
                since: time('查詢起點（含）'),
                until: time('查詢終點（不含）'),
                unit: str('72 小時內逐時，較長逐日', { enum: ['hour', 'day'] }),
                outlets: arr(
                  obj({
                    media: ref('MediaKey'),
                    camp,
                    counts: arr(int(), '台北時間從起點所在的小時或日期開始，依序列出符合篇數，首尾只計查詢範圍內，沒有符合文章補零'),
                  }),
                ),
              },
              '只有 trend=1 時出現，涵蓋所有結果，不受分頁影響',
            ),
          },
          '只有 facets=1 時出現',
          ['trend'],
        ),
        nextCursor: nullable(str('下一頁的 cursor；沒有下一頁為 null')),
        articles: arr(
          obj({
            id: int(),
            media: ref('MediaKey'),
            mediaTitle: str('媒體名稱'),
            camp,
            title: str(),
            description: nullable(str('媒體提供的 description')),
            summary: nullable(str('媒體摘要；未取得時為 null')),
            summarySource: nullable(str('摘要取自原文摘要區、JSON-LD abstract、meta 或 feed；與 description 來源明確區分')),
            url: str(),
            image: nullable(str()),
            publishedAt: time('發布時間（UTC）'),
            datePending: bool('true 表示來源沒有提供發布時間、內文尚未抓取，publishedAt 暫為首次看到的時間'),
            section: nullable(str('媒體自己的分類／欄目')),
            tags: arr(str()),
          }),
        ),
      },
      undefined,
      ['facets'],
    ),
    errors: { '400': '參數錯誤（未知媒體、分類或政治傾向、時間格式、時間窗超過上限、cursor 無效）' },
    example: '/api/v1/articles?q=%E9%A2%B1%E9%A2%A8&hours=72&limit=20',
  },
  {
    path: '/api/v1/tags/suggest',
    tag: 'tags',
    summary: '輸入時的關鍵字建議',
    description:
      '詞庫是最近 14 天至少 2 篇文章帶到的標籤（每篇只算一次），排除泛用詞、欄目詞、數字日期與超過 16 字的長句；每 30 分鐘重算一次。包含查詢字串的標籤中，開頭相符優先，其次依文章數排序。',
    params: [q('q', '輸入的文字（最多 60 字）', str(), '台積'), q('limit', '筆數', intIn(1, 20, 8), 8)],
    response: obj({
      q: str(),
      days: int('詞庫涵蓋的天數'),
      tags: arr(obj({ tag: str(), articles: int('期間內帶到這個標籤的文章數') })),
    }),
    example: '/api/v1/tags/suggest?q=%E5%8F%B0%E7%A9%8D',
  },
  {
    path: '/api/v1/tags/{tag}/articles',
    tag: 'tags',
    summary: '帶有某標籤的最新文章',
    params: [
      p('tag', '標籤（URL 編碼）', str(), '賴清德'),
      q('hours', '往前幾小時', intIn(1, 336, 48), 24),
      q('limit', '筆數', intIn(1, 200, 60), 20),
    ],
    response: obj({
      tag: str(),
      hours: int(),
      articles: arr({ allOf: [ref('Article'), obj({ mediaTitle: str('媒體名稱') })] }),
    }),
    example: '/api/v1/tags/%E8%B3%B4%E6%B8%85%E5%BE%B7/articles?limit=20',
  },
  {
    path: '/api/v1/tags/{tag}/series',
    tag: 'tags',
    summary: '標籤每小時的分數與文章數',
    description:
      '每個完整小時一點。hourlyCount 從收錄文章按發布時間統計，average24h 為當小時及前 23 小時篇數總和 ÷ 24，無報導小時以 0 計，並讀取顯示範圍前 23 小時。整條曲線只使用 basis 的固定媒體，score/count 也從文章重算 24 小時加權分數／累計篇數。rank 是該小時排行快照中依原始分數的名次（同一分類）；該小時沒有快照或未進入儲存的榜單時為 null。coverageFrom 前的篇數、validFrom 前的平均與分數均為 null；收錄開始後的空小時以零計。歷史篇數反映目前資料庫收錄，可包含後來補抓的文章。',
    params: [
      p('tag', '標籤（URL 編碼）', str(), '賴清德'),
      categoryParam,
      q('hours', '每次往前幾小時', intIn(1, 336, 72), 168),
      q('until', '不含的時間右界，向下取整到完整小時；省略時為目前完整小時', time(), '2026-10-01T16:00:00Z'),
    ],
    response: obj({
      tag: str(),
      category: str(),
      hours: int(),
      basis: ref('RankingBasis'),
      from: time('包含的時間左界'),
      to: time('不含的時間右界；查更早時傳入 from 作為 until'),
      hasMore: bool('from 之前還有固定媒體基準的可比較期間'),
      points: arr(
        obj({
          t: time('完整小時起點（UTC）'),
          score: nullable(num('24 小時正規化分數')),
          count: nullable(int('固定基準 24 小時累計篇數，非單小時篇數')),
          rank: nullable(int('該小時快照中依原始分數的名次；沒有快照或未入榜為 null')),
          hourlyCount: nullable(int('該小時收錄篇數；收錄開始前為 null')),
          average24h: nullable(num('24 小時移動平均（篇／小時）；歷史不足為 null')),
        }),
      ),
    }),
    errors: { '400': '無效的 hours 或 until（含未來時間）', '404': '未知分類' },
    example: '/api/v1/tags/%E8%B3%B4%E6%B8%85%E5%BE%B7/series?hours=168',
  },
  {
    path: '/api/v1/tags/{tag}/flow',
    tag: 'tags',
    summary: '和這個標籤一起出現的關鍵字，逐小時',
    description:
      '標了這個標籤的報導（每次最多讀取最新 20000 篇），統計同一小時至少 2 篇共同帶到的其他標籤。每篇只算一次，排除泛用詞、欄目詞、數字日期與媒體自家名稱。span=day 將每小時篇數按台北日期相加；沒有報導的時段不列出。until 是不含的右界；下一段傳入這次的 from，hasMore 表示 from 之前仍有收錄報導。',
    params: [
      p('tag', '標籤（URL 編碼）', str(), '沈伯洋'),
      q('hours', '每次往前幾小時', intIn(1, 744, 336), 336),
      q('until', '不含的時間右界；省略時為目前小時的結束', time(), '2026-10-01T16:00:00Z'),
      q('span', '逐小時或按台北日期合併', str(undefined, { enum: ['hour', 'day'], default: 'hour' }), 'day'),
    ],
    response: obj({
      tag: str(),
      hours: int(),
      from: time(),
      to: time(),
      sampled: bool('報導超過上限、只讀了最新的 20000 篇'),
      span: str(undefined, { enum: ['hour', 'day'] }),
      hasMore: bool('from 之前仍有這個標籤的收錄報導'),
      points: arr(
        obj({
          t: time('小時起點（UTC）'),
          count: int('該小時標了這個標籤的報導篇數'),
          tags: arr(arr(str()), '[標籤, 同時帶到它的篇數]，多的在前'),
        }),
      ),
    }),
    errors: { '400': 'hours、until 或 span 格式錯誤' },
    example: '/api/v1/tags/%E6%B2%88%E4%BC%AF%E6%B4%8B/flow?hours=336',
  },
  {
    path: '/api/v1/tag-avatars',
    tag: 'tags',
    summary: '所有有素描頭像的人物標籤',
    description:
      '目前顯示素描頭像的人物標籤與頭像網址（同 /api/v1/tags/{tag}/person 的 avatar.url），首頁文字雲用來把雲裡的人物畫成頭像。沒有頭像、被管理員隱藏或只符合別名尚未確認的標籤不列出。',
    params: [
      q(
        'accent',
        '換成另一個強調色（6 位十六進位色碼，可加 #，例如 1d4ed8）：圖改成這個色相，深淺照舊、白色仍是白色；回應裡的圖片網址也會帶上這個參數。省略時是本站橘色',
        str('例如 1d4ed8'),
      ),
    ],
    response: obj({ avatars: map(str('頭像網址，帶版本參數'), '依標籤') }),
    cache: '5 分鐘',
  },
  {
    path: '/api/v1/tags/{tag}/person',
    tag: 'tags',
    summary: '標籤代表的人物與素描頭像',
    description:
      '標籤名稱若正好是 Wikidata 上某位人物的名稱或別名，回傳該人物（Wikidata ID、說明、國籍、職業、政黨、職位）與素描頭像。頭像由 Wikimedia Commons 的照片自動挑選、去背、轉成素描，管理員可改用其他候選或隱藏；avatar 附原照片的授權與作者，引用時須一併標示。不是人物或尚未比對的標籤，person 為 null。同名人物取 Wikipedia 條目最多的一位。',
    params: [
      p('tag', '標籤（URL 編碼）', str(), '賴清德'),
      q(
        'accent',
        '換成另一個強調色（6 位十六進位色碼，可加 #，例如 1d4ed8）：圖改成這個色相，深淺照舊、白色仍是白色；回應裡的圖片網址也會帶上這個參數。省略時是本站橘色',
        str('例如 1d4ed8'),
      ),
    ],
    response: obj({
      tag: str(),
      person: nullable(
        obj({
          wikidataId: str('Wikidata 項目 ID，例如 Q3847080'),
          label: nullable(str('Wikidata 上的名稱（台灣正體優先）')),
          description: nullable(str('Wikidata 說明')),
          facts: nullable(
            obj({
              citizenship: arr(str(), '國籍'),
              occupations: arr(str(), '職業'),
              parties: arr(str(), '政黨'),
              positions: arr(obj({ label: str('職位'), current: bool('沒有卸任日期') }), '擔任過的職位，現任在前'),
            }),
          ),
          avatar: nullable(
            obj(
              {
                url: str('素描頭像線條（透明 WebP，256×256；加 layer=fill 取人物剪影）'),
                file: str('Commons 原檔名'),
                pageUrl: str('Commons 檔案頁'),
                license: nullable(str('授權，例如 CC BY-SA 4.0、Public domain')),
                licenseUrl: nullable(str('授權條款網址')),
                artist: nullable(str('作者／來源')),
              },
              '沒有可用照片或管理員隱藏時為 null',
            ),
          ),
        }),
      ),
    }),
    errors: { '400': '標籤超過 60 字' },
    cache: '5 分鐘',
  },
  {
    path: '/api/v1/tags/{tag}/avatar',
    tag: 'tags',
    summary: '標籤人物的素描頭像圖檔',
    description:
      '256×256 的 WebP 素描頭像，只有透明度，拿來當 CSS mask：layer=ink 是線條，本站填網站橘色；layer=fill 是人物剪影，本站填白色墊在線條下面，所以淺色、深色頁面上人物都是白紙橘線，沒有外框。網址請用 person 回應裡的 avatar.url（帶版本參數，換圖時會變）。沒有頭像時回 404。',
    binary: 'image/webp',
    params: [
      p('tag', '標籤（URL 編碼）', str(), '賴清德'),
      q(
        'layer',
        'ink（線條）、fill（人物剪影）或 color（已上色：白色人物、橘色線條）',
        str('預設 ink', { enum: ['ink', 'fill', 'color'] }),
      ),
      q(
        'accent',
        '換成另一個強調色（6 位十六進位色碼，可加 #，例如 1d4ed8）：layer=color 的線條改用這個顏色（ink、fill 只有透明度，由使用端自己上色）。省略時是本站橘色',
        str('例如 1d4ed8'),
      ),
    ],
    response: str('WebP 圖檔', { format: 'binary' }),
    errors: { '404': '沒有頭像' },
    cache: '1 天',
  },
  {
    path: '/api/v1/tag-visuals',
    tag: 'tags',
    summary: '所有有小圖的非人物標籤',
    description:
      '目前公開的非人物標籤小圖，首頁文字雲用來把標籤畫成圖（人物頭像見 /api/v1/tag-avatars）。台灣縣市鄉鎮給它在台灣或所屬縣市裡的位置圖，其他地方給輪廓，國家給單色國旗，標誌給單色標誌，emoji 直接給字元。待確認、隱藏或沒有圖的標籤不列出。',
    params: [
      q(
        'accent',
        '換成另一個強調色（6 位十六進位色碼，可加 #，例如 1d4ed8）：圖改成這個色相，深淺照舊、白色仍是白色；回應裡的圖片網址也會帶上這個參數。省略時是本站橘色',
        str('例如 1d4ed8'),
      ),
    ],
    response: obj({
      visuals: map(
        obj(
          {
            kind: str('種類', { enum: ['place', 'flag', 'logo', 'emoji'] }),
            image: nullable(str('圖檔網址，帶版本參數；emoji 為 null')),
            emoji: nullable(str('kind 為 emoji 時的 emoji')),
            aspect: num('標誌與國旗的寬÷高，讓文字雲給長條形的圖較寬的位置；其他種類沒有這個欄位'),
          },
          undefined,
          ['aspect'],
        ),
        '依標籤',
      ),
    }),
    cache: '5 分鐘',
  },
  {
    path: '/api/v1/tags/{tag}/visual',
    tag: 'tags',
    summary: '非人物標籤的小圖',
    description:
      '人物以外的標籤配的圖（人物用 /api/v1/tags/{tag}/person 的素描頭像）。kind：place 是縣市、鄉鎮、國家的輪廓或城市的定位點（地圖資料：內政部國土測繪中心、Natural Earth），image 是輪廓，large 是它在台灣、所屬縣市或地球上的位置；flag 是國家的國旗（Wikidata P41，Commons），和標誌一樣轉成單色，國家的輪廓改列為第二張候選；logo 是 Wikidata 項目在 Wikimedia Commons 上的標誌，轉成網站橘色的單色（只保留原本的明暗），source 附原檔的授權與作者，管理員上傳的沒有 source；emoji 是完全就是這個東西的 emoji。地方與 AI 確認過的 Commons 標誌自動顯示；emoji 由 AI 挑選，管理員確認後才回傳。沒有圖、待確認或被隱藏時 visual 為 null。',
    params: [
      p('tag', '標籤（URL 編碼）', str(), '台北'),
      q(
        'accent',
        '換成另一個強調色（6 位十六進位色碼，可加 #，例如 1d4ed8）：圖改成這個色相，深淺照舊、白色仍是白色；回應裡的圖片網址也會帶上這個參數。省略時是本站橘色',
        str('例如 1d4ed8'),
      ),
    ],
    response: obj({
      tag: str(),
      visual: nullable(
        obj({
          kind: str('種類', { enum: ['place', 'flag', 'logo', 'emoji'] }),
          emoji: nullable(str('kind 為 emoji 時的 emoji')),
          label: nullable(str('地方的正式名稱或 Wikidata 名稱，例如 台北市')),
          wikidataId: nullable(str('Wikidata 項目 ID')),
          image: nullable(str('小圖網址（SVG；標誌為 WebP），帶版本參數')),
          large: nullable(str('地方：位置圖網址（SVG）')),
          source: nullable(
            obj(
              {
                pageUrl: str('Commons 檔案頁'),
                license: nullable(str('授權')),
                licenseUrl: nullable(str('授權條款網址')),
                artist: nullable(str('作者／來源')),
              },
              '標誌的原檔與授權',
            ),
          ),
        }),
      ),
    }),
    errors: { '400': '標籤超過 60 字' },
    cache: '5 分鐘',
  },
  {
    path: '/api/v1/tags/{tag}/visual-image',
    tag: 'tags',
    summary: '非人物標籤的小圖圖檔',
    description:
      '地方輪廓是 SVG，國旗與標誌是 WebP（標誌背景透明）。網址請用 visual 回應裡的 image／large（帶版本參數，換圖時會變）。沒有圖時回 404。',
    binary: 'image/svg+xml',
    params: [
      p('tag', '標籤（URL 編碼）', str(), '台北'),
      q('size', 'small（輪廓、國旗、標誌）或 large（地方的位置圖）', str('預設 small', { enum: ['small', 'large'] })),
      q(
        'accent',
        '換成另一個強調色（6 位十六進位色碼，可加 #，例如 1d4ed8）：圖改成這個色相，深淺照舊、白色仍是白色。省略時是本站橘色',
        str('例如 1d4ed8'),
      ),
    ],
    response: str('SVG 或 WebP 圖檔', { format: 'binary' }),
    errors: { '404': '沒有圖' },
    cache: '1 天',
  },
  {
    path: '/api/v1/tags/{tag}/relations',
    tag: 'tags',
    summary: '經審核的標籤語義關係與既有上位分類',
    description:
      'is-a 是有方向、可多重的上位分類；related 和 alias 是對稱關係，別名不會合併或改寫標籤 ID。只公開已核准的投稿，以及既有公開群組分類（含祖先）；不把共現統計當成語義關係。tagId 是原始 UTF-8 字串的 SHA-256，與完整詞庫一致；群組沿用 group:<既有ID>。投稿者與審核者的帳號、說明只在有權限的後台提供。舊分類沒有建立時間，createdAt 如實為 null。單頁最多200筆關係（合計既有分類、分類祖先與投稿關係），祖先深度最多8層；truncated 表示筆數、查詢界限或深度限制使結果未完整列出。',
    params: [p('tag', '標籤（URL 編碼）', str(), '柯文哲')],
    response: obj({
      tag: str(),
      tagId: str(),
      truncated: bool(),
      voting: nullable(int('在 /tag/{標籤}/relations/ 等讀者回答的候選數；暫時算不出來時為 null')),
      relations: arr(
        obj({
          id: str('穩定關係 ID'),
          type: str('關係型別', { enum: ['is-a', 'related', 'alias'] }),
          target: obj({ id: str(), label: str(), href: str('本站相對路徑') }),
          source: str('manual、rule 或 submission'),
          sourceDetail: str('既有分類保留原來源'),
          createdAt: nullable(time()),
          status: str('僅公開核准結果', { const: 'approved' }),
          inherited: bool('既有分類祖先'),
          depth: int('直接分類為1，祖先逐層遞增'),
        }),
      ),
    }),
    errors: { '400': '標籤格式不正確' },
    cache: '1 分鐘；帶 Cookie、Authorization、X-Service-Token 或 X-Api-Key 一律 private, no-store',
  },
  {
    path: '/api/v1/tags/{tag}/groups',
    tag: 'tags',
    summary: '標籤所屬的群組與主題大類',
    description:
      '一個標籤可以同時屬於多個群組，例如川普同時是「外國政治人物」與「國際」。群組沿用舊站的 28 個身分／類型群組與主題大類，管理員可以再新增、改名、刪除，並把群組放進另一個群組底下。來源 source：legacy 是舊站人工標記或 2016 年版別統計，admin 是管理員手動加入，person 依 Wikidata 的國籍、職業、現任職位與政黨判斷，wikidata 依 Wikidata 的項目類型，section 依各媒體把帶這個標籤的報導放在哪個版別（每家媒體一票），ai 是 AI 依近期標題提出、經管理員確認的建議；parent 表示標籤不直接在這個群組，而是在它的子群組裡。只回傳自動判斷或管理員確認的結果，待確認與已排除的不回傳。',
    params: [p('tag', '標籤（URL 編碼）', str(), '賴清德')],
    response: obj({
      tag: str(),
      groups: arr(
        obj({
          id: int('群組 ID；1–28 沿用舊站群組編號，101–110 是主題大類，之後新增的接著編'),
          label: str('名稱，例如 政治人物、2024 立委、政治、體育'),
          kind: str('group 是身分／類型群組，topic 是主題大類', { enum: ['group', 'topic'] }),
          parentId: nullable(int('上層群組 ID；最上層為 null')),
          source: str('判斷來源', { enum: ['legacy', 'admin', 'person', 'wikidata', 'section', 'ai', 'parent'] }),
        }),
      ),
    }),
    errors: { '400': '標籤超過 60 字' },
    cache: '5 分鐘',
  },
  {
    path: '/api/v1/tag-groups',
    tag: 'tags',
    summary: '標籤群組與主題大類一覽',
    description:
      '所有群組與主題大類（不含已刪除的），依管理員排的順序；用 parentId 組成樹狀。tags 是群組連同子群組裡的標籤數，只算自動判斷或管理員確認的。',
    response: obj({
      groups: arr(
        obj({
          id: int('群組 ID；1–28 沿用舊站群組編號，101–110 是主題大類，之後新增的接著編'),
          label: str('名稱，例如 政治人物、2024 立委、政治、體育'),
          kind: str('group 是身分／類型群組，topic 是主題大類', { enum: ['group', 'topic'] }),
          parentId: nullable(int('上層群組 ID；最上層為 null')),
          tags: int('標籤數（含子群組）'),
          curated: bool('依官方名單維護的任期名冊（立委、縣市長…），不開放讀者投票'),
        }),
      ),
    }),
    cache: '5 分鐘',
  },
  {
    path: '/api/v1/tag-groups/{id}',
    tag: 'tags',
    summary: '群組裡的標籤',
    description: '群組連同子群組裡的標籤，依標籤名稱排序，一次 1000 筆，用 offset 翻頁；同一個標籤在多個子群組時各列一筆。',
    params: [p('id', '群組 ID', int(), '24'), q('offset', '略過前幾筆', int('預設 0'))],
    response: obj({
      id: int(),
      label: str(),
      kind: str('', { enum: ['group', 'topic'] }),
      parents: arr(obj({ id: int(), label: str(), kind: str('', { enum: ['group', 'topic'] }) }), '上層群組，最近的在前'),
      children: arr(obj({ id: int(), label: str(), kind: str('', { enum: ['group', 'topic'] }) }), '直屬子群組'),
      offset: int(),
      next: nullable(int('下一頁的 offset；沒有下一頁為 null')),
      tags: arr(
        obj({ tag: str(), groupId: int('標籤所在的群組（本群組或子群組）'), source: str('判斷來源，見 /api/v1/tags/{tag}/groups') }),
      ),
    }),
    errors: { '404': '沒有這個群組' },
    cache: '5 分鐘',
  },
  {
    path: '/api/v1/tag-groups/overview',
    tag: 'tags',
    summary: '各群組最近報導最多的標籤',
    description:
      '每個群組與主題（含子群組）最近 days 天達到關鍵字排行第一道門檻（24 小時內至少兩家新聞媒體各標了兩篇以上）的標籤：前 5 名的報導篇數、上新聞的標籤數與篇數合計，各附再之前 days 天的篇數。結果在伺服器保留 10 分鐘。',
    params: [q('days', '期間天數：1、7 或 30', int('預設 7'))],
    response: obj({
      days: int('期間天數'),
      groups: arr(
        obj({
          id: int(),
          label: str(),
          kind: str('', { enum: ['group', 'topic'] }),
          parentId: nullable(int('上層群組 ID；最上層為 null')),
          tags: int('群組（含子群組）裡的標籤數'),
          active: int('其中這段期間上過新聞排行門檻的標籤數'),
          recent: int('這些標籤最近 days 天的報導篇數合計（同一篇標了兩個標籤算兩次）'),
          previous: int('再之前 days 天的篇數合計'),
          top: arr(obj({ tag: str(), recent: int('最近 days 天篇數'), previous: int('再之前 days 天篇數') }), '篇數最多的 5 個標籤'),
        }),
      ),
    }),
    example: '/api/v1/tag-groups/overview?days=7',
    cache: '5 分鐘',
  },
  {
    path: '/api/v1/tag-groups/{id}/ranking',
    tag: 'tags',
    summary: '群組標籤的報導量比較',
    description:
      '群組（含子群組）裡，最近 days 天達到關鍵字排行第一道門檻（24 小時內至少兩家新聞媒體各標了兩篇以上）的標籤，依這段期間標了它的報導篇數排序，最多 200 個，並附上再之前 days 天的篇數供比較。',
    params: [p('id', '群組 ID', int(), '1'), q('days', '期間天數：1、7 或 30', int('預設 7'))],
    response: obj({
      id: int(),
      label: str(),
      kind: str('', { enum: ['group', 'topic'] }),
      parents: arr(obj({ id: int(), label: str(), kind: str('', { enum: ['group', 'topic'] }) }), '上層群組，最近的在前'),
      children: arr(obj({ id: int(), label: str(), kind: str('', { enum: ['group', 'topic'] }) }), '直屬子群組'),
      subgroups: arr(obj({ id: int(), label: str(), kind: str('', { enum: ['group', 'topic'] }) }), '所有子群組（含更下層）'),
      days: int('期間天數'),
      tags: int('群組（含子群組）裡的標籤總數'),
      ranking: arr(
        obj({
          tag: str(),
          recent: int('最近 days 天的報導篇數'),
          previous: int('再之前 days 天的報導篇數'),
          groups: arr(int(), '標籤所在的子群組 ID；直接在本群組時不列'),
        }),
      ),
    }),
    errors: { '404': '沒有這個群組' },
    example: '/api/v1/tag-groups/1/ranking?days=7',
    cache: '5 分鐘',
  },
  {
    path: '/api/v1/tags/{tag}/status',
    tag: 'tags',
    summary: '標籤目前狀態',
    description:
      '關鍵字頁的摘要：這個標籤在新聞媒體排行榜上的名次、分數、爆發力、升溫量、媒體門檻、跳升與新上榜（不在榜上為 null）、近期首次收錄、相似稿比對覆蓋、最常一起出現的標籤、最近 72 小時事件串，以及長期統計的首次上榜與高峰。',
    params: [p('tag', '標籤（URL 編碼）', str(), '賴清德')],
    response: obj({
      tag: str(),
      ranking: nullable(
        obj({
          category: str('排行分類；目前固定為 news'),
          hourStart: time('快照所屬小時'),
          position: int('依爆發力的名次'),
          rank: int('依原始分數的名次'),
          normalized: num('正規化分數'),
          burst: nullable(num('爆發力')),
          count: int('過去 24 小時文章數'),
          mediaCount: int('報導的基準媒體家數'),
          basisMediaCount: int('基準媒體總數'),
          rank24h: nullable(int('24 小時前依分數的名次')),
          new: bool('24 小時前不在完整榜單上'),
          signals: ref('DiscoverySignals'),
        }),
      ),
      related: arr(
        obj({ tag: str(), count: int('共同文章數'), share: num('佔這個標籤文章數的比例（0–1）') }),
        '最多 8 個，依共同文章數排序',
      ),
      threads: arr(
        obj({
          id: int('事件串 id；頁面為 /eve/{id}/'),
          maxTag: nullable(str('事件串的代表標籤')),
          majorTags: arr(str()),
          firstTime: time(),
          lastTime: time(),
          hours: int('出現在事件榜的小時數'),
          maxScore: num('最高分'),
        }),
        '最近 72 小時內含這個標籤的 news 事件串，最多 6 個，最近活動的在前',
      ),
      history: nullable(
        obj(
          {
            level: int('2 或 3；優先回傳 3'),
            firstHour: time('首次上榜小時'),
            lastHour: time('最近上榜小時'),
            hoursCount: int('上榜小時數（2026-10-24 修正以前一律停在 1，之後才逐小時累計）'),
            maxHour: time('文章數最多的小時'),
            maxCount: int('該小時文章數'),
          },
          'news 分類的長期統計',
        ),
      ),
      archive: nullable(ref('TagArchive')),
      firstCollection: nullable(ref('FirstCollection')),
      drafts: nullable(ref('DraftEvidence')),
    }),
    example: '/api/v1/tags/%E8%B3%B4%E6%B8%85%E5%BE%B7/status',
  },
  {
    path: '/api/v1/tags/{tag}/stats',
    tag: 'tags',
    summary: '標籤長期統計',
    description:
      '這個標籤在各分類第一次／最後一次上榜的小時、上榜小時數與最高峰。level 2：至少 2 家媒體各提到 2 次以上；level 3：另需至少 3 家媒體、其中一家 3 次以上（news 分類的門檻，其他分類較寬）。',
    params: [p('tag', '標籤（URL 編碼）', str(), '賴清德')],
    response: obj({
      tag: str(),
      stats: arr(
        obj({
          category: str(),
          level: int(undefined),
          firstHour: time(),
          lastHour: time(),
          hoursCount: int('上榜小時數（2026-10-24 修正以前一律停在 1，之後才逐小時累計）'),
          maxHour: time('文章數最多的小時'),
          maxCount: int('該小時文章數'),
        }),
      ),
    }),
    example: '/api/v1/tags/%E8%B3%B4%E6%B8%85%E5%BE%B7/stats',
  },
  {
    path: '/api/v1/keywords/new',
    tag: 'tags',
    summary: '新出現的關鍵字',
    description:
      '第一篇帶這個關鍵字的報導在最近 days 天內刊登、且累計篇數達 min 的關鍵字。來源是全部收錄報導的標籤（含歷史匯入），字串完全相同才算同一個詞，噪音詞與單字詞不列。名單與篇數每小時從共用詞庫彙總更新一次，單日高峰由背景工作逐步計算，尚未算出時為 null。',
    params: [
      q('days', '首次出現在最近幾天內：7、30 或 90（預設 30）', str('', { enum: ['7', '30', '90'] }), '7'),
      q('min', '至少幾篇（3–1000，預設 3）', str(), '10'),
      q(
        'sort',
        '排序：first 首次出現（預設）、count 篇數、peak 單日高峰日期、last 最近出現',
        str('', { enum: ['first', 'count', 'peak', 'last'] }),
      ),
      q('dir', '方向，預設 desc', str('', { enum: ['asc', 'desc'] })),
      q('limit', '最多幾筆（1–1000，預設 100；media=1 時最多 500）', str()),
      q('media', '1 表示附上各媒體的篇數（本站收錄的所有媒體，不限排行榜基準）', str('', { enum: ['0', '1'] }), '1'),
    ],
    response: obj({
      days: int(),
      minArticles: int(),
      sort: str(),
      dir: str(),
      total: int('符合條件的關鍵字數'),
      keywords: arr(
        obj(
          {
            tag: str(),
            firstAt: time('第一篇報導刊登時間'),
            lastAt: nullable(time('最近一篇報導刊登時間')),
            articleCount: int('累計篇數'),
            peakDay: nullable(str('報導最多的一天（台北日期）', { format: 'date' })),
            peakCount: nullable(int('那一天的篇數')),
            media: map(int(), 'media=1 時回傳：各媒體帶這個關鍵字的篇數，多的在前'),
          },
          undefined,
          ['media'],
        ),
      ),
    }),
    example: '/api/v1/keywords/new?days=7&min=10&media=1',
  },
  {
    path: '/api/v1/events',
    tag: 'events',
    summary: '目前的事件排行（每小時）',
    description:
      '把同時爆發的標籤分群成「事件」，每小時 :04 與 :34 重算。`prev`／`next`／`dayHours` 可用於翻閱歷史小時（放進 `at`）。`stale` 為 true 表示最新快照超過 3 小時未更新。',
    params: [q('limit', '事件數', intIn(1, 30, 30), 10), q('at', '取這個時間（ISO 8601）以前最新的一小時', time(), '2026-09-30T12:00:00Z')],
    response: obj({
      hour: time('快照小時（UTC）'),
      builtAt: time(),
      stale: bool(),
      prev: nullable(time('上一個有快照的小時')),
      next: nullable(time('下一個有快照的小時；最新時為 null')),
      dayHours: arr(time(), '同一台北日內所有有快照的小時'),
      dayStats: arr(obj({ hour: time(), top: num('該小時第 1 名的爆發力'), count: int('該小時事件數') }), '同一台北日內每個快照小時的概況'),
      baseline: campBaseline('過去 24 小時'),
      events: arr(
        obj({
          rank: int(),
          score: num(),
          major: arr(str(), '主要標籤'),
          tags: arr(obj({ tag: str(), burst: num() }), '事件內所有標籤與爆發力'),
          news: arr(ref('Headline'), '代表新聞（最多 6 則），各附媒體陣營 camp'),
          relatedEventPk: nullable(str('= threadId 的字串形式（相容舊版）')),
          threadId: nullable(int('事件串 id，可查 /api/v1/events/threads/{id}')),
          threadTags: nullable(arr(str(), '事件串整段期間的主要標籤，各頁都用這一組稱呼事件；`major` 只看這個小時')),
          prevRank: nullable(int('前一個快照的名次（依事件串或主要標籤比對）；null 表示本小時新上榜')),
          hours: nullable(int('事件串到這個小時為止已出現的小時數')),
          rankTrail: nullable(arr(nullable(int()), '事件串在截至本小時的 24 個快照小時的名次（最舊在前）；不在榜上的小時為 null')),
          firstTime: nullable(time('事件串第一次上榜的小時')),
          coverage: eventCoverage('過去 24 小時'),
        }),
      ),
    }),
    errors: { '400': '`at` 格式錯誤', '404': '該時間以前沒有快照', '503': '尚無任何快照' },
    example: '/api/v1/events?limit=10',
  },
  {
    path: '/api/v1/events/threads/suggest',
    tag: 'events',
    summary: '輸入時的事件串建議',
    description:
      '最近 14 天的新聞事件串中，關鍵字包含查詢字串的：主要關鍵字（majorTags）相符的排前面，其次依最後出現時間（新的在前）、最高爆發力排序。事件串沒有標題，tags 即其主要關鍵字。名單每 10 分鐘更新一次。',
    params: [q('q', '輸入的文字（最多 60 字）', str(), '國慶'), q('limit', '筆數', intIn(1, 20, 8), 8)],
    response: obj({
      q: str(),
      days: int('涵蓋的天數'),
      threads: arr(obj({ id: int(), tags: arr(str(), '主要關鍵字'), lastTime: time('最後出現的小時') })),
    }),
    example: '/api/v1/events/threads/suggest?q=%E5%9C%8B%E6%85%B6',
  },
  {
    path: '/api/v1/events/threads',
    tag: 'events',
    summary: '某一天的所有事件串',
    description:
      '台北時間某一天內曾出現的事件串（最多 300 個），依當天的事件排序：同一件事的事件串合併（`foldedInto`／`folded`），依當天各小時爆發力加總（`storyWeight`）排名，合併進來的事件串緊接在主事件串之後。`days` 列出所有有資料的日期。藍綠報導（`coverage`、`baseline`）的窗口是到當天結束為止的 24 小時，也就是當天整天；今天則是到現在為止的 24 小時，與 /api/v1/events 相同。',
    params: [q('day', '台北日期 YYYY-MM-DD，預設今天', str(undefined, { pattern: '^\\d{4}-\\d{2}-\\d{2}$' }), '2026-09-30')],
    response: obj({
      day: str(),
      days: arr(str()),
      dayHours: arr(time(), '當天所有有快照的小時'),
      dayStats: arr(obj({ hour: time(), top: num('該小時第 1 名的爆發力'), count: int('該小時事件數') }), '當天每個快照小時的概況'),
      baseline: campBaseline('當天'),
      threads: arr(
        obj({
          id: int(),
          firstTime: time(),
          lastTime: time(),
          hours: int('出現的小時數'),
          majorTags: arr(str()),
          maxTag: nullable(str('分數最高的標籤')),
          maxScore: num(),
          bestRank: nullable(int('當天的最佳名次')),
          rankTrail: nullable(arr(nullable(int()), '到 trailEnd 為止 24 個快照小時的名次（最舊在前）；不在榜上的小時為 null')),
          trailEnd: nullable(time('名次走勢的最後一小時：事件串當天最後在榜的小時')),
          coverage: eventCoverage('當天'),
          dayRank: nullable(int('這件事在當天的名次；合併進來的事件串與主事件串相同')),
          dayWeight: num('這條事件串當天各上榜小時爆發力的加總'),
          storyWeight: num('這件事（主事件串加上合併進來的）當天的爆發力加總，dayRank 依此排序'),
          hoursOnDay: int('當天上榜的小時數'),
          dayTrail: nullable(arr(nullable(int()), '當天 00 時到 23 時各小時的名次；不在榜上的小時為 null')),
          foldedInto: nullable(int('若是同一件事被另開的事件串，主事件串的 id')),
          folded: arr(int(), '合併進這條主事件串的其他事件串 id'),
          news: arr(ref('Headline'), '當天最佳名次那一小時的代表新聞（最多 6 則；當天沒有則取整段期間），各附媒體陣營 camp'),
        }),
      ),
    }),
    errors: { '400': '日期格式錯誤' },
    example: '/api/v1/events/threads?day=2026-09-30',
  },
  {
    path: '/api/v1/events/threads/period',
    tag: 'events',
    summary: '過去 1、3、7 或 31 天的主要事件串',
    description:
      '依事件串在期間內每小時分數的總和排序，在榜越久、越前面的越重；同一則新聞被拆成不同事件串時（主要標籤過半重疊或第一個標籤相同）只留較重的一個。藍綠報導（`coverage`、`baseline`）的窗口是整段期間。',
    params: [q('days', '期間天數：1、3、7 或 31，預設 1', int(), '7'), q('limit', '回傳幾個事件串，1 到 12，預設 6', int(), '6')],
    response: obj({
      days: int(),
      from: time(),
      to: time(),
      baseline: campBaseline('期間內'),
      threads: arr(
        obj({
          id: int(),
          firstTime: time(),
          lastTime: time(),
          majorTags: arr(str()),
          maxTag: nullable(str('分數最高的標籤')),
          weight: num('期間內每小時分數的總和'),
          hours: int('期間內在榜的小時數'),
          bestRank: int('期間內的最佳名次'),
          coverage: eventCoverage('期間內'),
          news: arr(ref('Headline'), '期間內最佳名次那一小時的代表新聞（最多 6 則），各附媒體陣營 camp'),
        }),
      ),
    }),
    errors: { '400': '`days` 不是 1、3、7 或 31' },
    example: '/api/v1/events/threads/period?days=7',
  },
  {
    path: '/api/v1/events/threads/{id}',
    tag: 'events',
    summary: '單一事件串',
    description: '事件串的整體資訊與逐小時紀錄（最近 336 小時，即 14 天，新到舊）。`thread.history` 的鍵是台北時間 `YYYY-MM-DD HH:00:00`。',
    params: [threadId],
    response: obj({
      thread: obj(
        {
          id: int(),
          category: str(),
          firstTime: time(),
          lastTime: time(),
          hours: int(),
          allTags: arr(str()),
          majorTags: arr(str()),
          maxTag: nullable(str()),
          maxScore: num(),
          history: map(map(num()), '台北時間小時 → 標籤 → 分數'),
          combinedFrom: arr(int(), '併入本串的事件串'),
          combinedTo: arr(int(), '本串併入的事件串'),
          hoursTotal: nullable(int()),
          equalFirstTime: nullable(time()),
          equalLastTime: nullable(time()),
        },
        undefined,
      ),
      related: arr(int(), '相關事件串 id'),
      hours: arr(
        obj({
          hourStart: time(),
          rank: int(),
          score: num(),
          major: arr(str()),
          tags: arr({ type: 'array', prefixItems: [str(), num()] }, '[標籤, 爆發力]'),
          news: arr(ref('Headline')),
        }),
      ),
    }),
    errors: { '400': 'id 格式錯誤', '404': '找不到' },
    example: '/api/v1/events/threads/365',
  },
  {
    path: '/api/v1/events/threads/{id}/series',
    tag: 'events',
    summary: '事件串的每小時趨勢',
    description:
      '事件主要標籤（最多 6 個）以固定媒體基準重算每小時分數，歷史不足為 null；藍／綠／其他報導數則涵蓋所有媒體。前後各多 12 小時，只畫已完成小時。',
    params: [threadId],
    response: obj({
      threadId: int(),
      basis: ref('RankingBasis'),
      tags: arr(str()),
      from: time(),
      to: time(),
      points: arr(
        obj({
          t: time(),
          blue: int('藍營傾向媒體文章數'),
          green: int('綠營傾向媒體文章數'),
          other: int('其他媒體文章數'),
          tags: nullable(map(obj({ score: nullable(num()), rank: nullable(int('固定為 null')) }))),
        }),
      ),
    }),
    errors: { '400': 'id 格式錯誤', '404': '找不到' },
    example: '/api/v1/events/threads/365/series',
  },
  {
    path: '/api/v1/events/threads/{id}/coverage',
    tag: 'events',
    summary: '同一事件的各家標題對照',
    description:
      '帶有事件主要標籤的文章（最近 14 天，每個台北日最多 400 篇），依媒體與藍／綠／其他分組。`blindspot` 列出「對方陣營有報、這一方完全沒報」的陣營。',
    params: [threadId],
    response: obj({
      threadId: int(),
      majorTags: arr(str()),
      from: time(),
      to: time(),
      articles: int('文章總數'),
      outlets: int('媒體數'),
      camps: arr(obj({ camp, label: str(), outlets: int(), articles: int() })),
      blindspot: arr(camp),
      byOutlet: arr(obj({ media: ref('MediaKey'), title: str(), icon: nullable(str()), camp, articles: arr(ref('CoverageArticle')) })),
    }),
    errors: { '400': 'id 格式錯誤', '404': '找不到' },
    example: '/api/v1/events/threads/365/coverage',
  },
  {
    path: '/api/v1/topics/{id}/stories',
    tag: 'topics',
    summary: '議題／專題實際收錄的新聞索引',
    description:
      '累計原站議題／專題頁實際列出的文章，不限報導日期。依報導日期由新到舊排列，未知日期在後。已收錄文章提供本站 id；未收錄的提供原文 url。舊資料尚未還原的連結為 null。此清單不使用名稱或文章標籤推測成員，也不修改原文標籤。分頁或動態載入的文章可能尚未完整取得。',
    params: [{ name: 'id', in: 'path', required: true, description: '議題／專題 ID', schema: int() }],
    response: obj({
      id: str(),
      media: ref('MediaKey'),
      mediaTitle: str(),
      title: str(),
      kind: str(undefined, { enum: ['topic', 'feature', 'article'] }),
      url: str(),
      image: nullable(str()),
      articleId: nullable(int('專題頁本身的文章 ID；透過文章 content API 取得內文與圖片')),
      checkedAt: nullable(time()),
      total: int(),
      stories: arr(
        obj({
          key: str(),
          title: str(),
          url: nullable(str()),
          id: nullable(int()),
          date: nullable(time()),
          description: nullable(str()),
          image: nullable(str()),
          tags: arr(str()),
          authors: arr(str()),
        }),
      ),
    }),
    errors: { '400': 'id 格式錯誤', '404': '找不到' },
    example: '/api/v1/topics/1/stories',
  },
  {
    path: '/api/v1/topics',
    tag: 'topics',
    summary: '各媒體的議題／專題',
    description:
      '`kind=topic`（預設）為議題：持續增加新聞的集合；`kind=feature` 為專題：一次性的新聞包（長文、微網站或一次發完的系列）。媒體入口有宣告者依宣告，其餘依專題頁所列新聞的日期判定。不給 `media`：跨媒體合併的議題流（`feed`，依最後更新新到舊，附站內相關報導 `coverage`，不含已停更與更新時間不明者；開始追蹤前已上架的議題有新報導也會列入）與各媒體最近更新的議題（`media`）。給 `media`：只回該媒體最近更新的議題（同樣附 `coverage`），子議題列在上層議題的 `children`。給 `tag` 或 `q`（且不給 `media`）：依 kind，回所有媒體帶這個標籤／名稱含這段文字的同類型上層項目（含已停更，不附 coverage），依媒體分組：符合數多的媒體在前，同一媒體依最後更新新到舊、更新時間不明者在後。不給 `media` 時都附 `tags`：指定 kind 的未停更上層項目名稱中最常見的站內標籤（依媒體家數，前 40 個）。所有列表依最後更新（`updatedAt`）排序：議題頁上最新一則報導的時間；沒有報導日期的用本站首次發現時間（backlog 則為不明，排最後）。每小時 :50 檢查官方入口，`check` 顯示各媒體檢查狀態；部分入口失敗時保留成功結果與既有資料。',
    params: [
      q('kind', 'topic 議題（預設）或 feature 專題', str(undefined, { enum: ['topic', 'feature'] }), 'feature'),
      q('media', '只取這家媒體（須為有追蹤議題的媒體）', ref('MediaKey'), 'pts'),
      q('limit', '筆數：有 media 時預設 20、最多 200；否則為 feed 筆數，預設 60、最多 120', { type: 'integer', minimum: 1 }, 20),
      q('per', '沒給 media 時，每家媒體附幾則最近議題', intIn(1, 10, 4), 2),
      q('tag', '只取指定 kind 中名稱對應到這個站內標籤的項目（跨媒體）', str(), '核電'),
      q('q', '只取指定 kind 中名稱含這段文字的項目（不分大小寫，最多 50 字；跨媒體）', str(), '選舉'),
    ],
    response: {
      oneOf: [
        obj(
          {
            kind: str(undefined, { enum: ['topic', 'feature'] }),
            media: arr(
              obj({
                media: ref('MediaKey'),
                title: str(),
                icon: nullable(str()),
                link: str('媒體議題列表頁'),
                check: ref('TopicCheck'),
                count: int('該媒體累計追蹤到的 kind 類項目數'),
                counts: ref('TopicCounts'),
                latest: nullable(ref('TopicItem')),
                recent: arr(ref('TopicItem')),
              }),
            ),
            feed: arr({
              allOf: [
                ref('TopicItem'),
                obj({
                  media: ref('MediaKey'),
                  mediaTitle: str(),
                  icon: nullable(str()),
                  mediaImage: nullable(str()),
                  coverage: ref('TopicCoverage'),
                }),
              ],
            }),
            tags: arr(ref('TopicTagCount'), '指定 kind 最常見的標籤'),
          },
          '不給 media',
        ),
        obj(
          {
            kind: str(undefined, { enum: ['topic', 'feature'] }),
            tag: nullable(str()),
            q: nullable(str()),
            total: int('符合的項目數'),
            mediaCount: int('符合的媒體家數'),
            counts: obj({ topic: int('符合的議題數'), feature: int('符合的專題數') }),
            topics: arr(
              {
                allOf: [ref('TopicItem'), obj({ media: ref('MediaKey'), mediaTitle: str(), icon: nullable(str()) })],
              },
              '依媒體分組；limit 預設 300、最多 500',
            ),
            tags: arr(ref('TopicTagCount'), '指定 kind 最常見的標籤'),
          },
          '給 tag 或 q（不給 media）',
        ),
        obj(
          {
            media: ref('MediaKey'),
            kind: str(undefined, { enum: ['topic', 'feature'] }),
            title: str(),
            link: str(),
            mediaImage: nullable(str()),
            check: ref('TopicCheck'),
            count: int('該媒體累計追蹤到的 kind 類項目數'),
            counts: ref('TopicCounts'),
            topics: arr({
              allOf: [
                ref('TopicItem'),
                obj({ coverage: ref('TopicCoverage'), children: arr(ref('TopicItem'), '子議題（不分 kind，不附 coverage）') }),
              ],
            }),
          },
          '給 media',
        ),
      ],
    },
    errors: { '400': 'kind 不是 topic 或 feature', '404': '該媒體沒有追蹤議題' },
    example: '/api/v1/topics?limit=20',
  },
  {
    path: '/api/v1/media',
    tag: 'media',
    summary: '所有媒體代碼與名稱',
    response: map(
      obj({
        title: nullable(str('媒體名稱')),
        icon: nullable(str('本站圖示為 192×192 PNG。後端取圖見 /api/v1/media/{media}/identity')),
        camp,
      }),
      '媒體代碼 → 名稱、圖示與政治傾向分組',
    ),
  },
  {
    path: '/api/v1/media/{media}/identity',
    tag: 'media',
    summary: '媒體識別資料與圖片版本',
    description: '不含立場分類。圖示缺少或無法驗證時顯示 shortName。跨站呈現與下載圖卡須自行確認權利。',
    params: [p('media', '媒體代碼', ref('MediaKey'), 'udn')],
    response: obj({
      media: ref('MediaKey'),
      name: str('媒體名稱'),
      shortName: str('未收錄簡稱時沿用名稱'),
      wordmark: nullable(str('獨立文字標誌網址，目前均為 null')),
      icon: nullable(
        obj(
          {
            url: str('含版本的本站相對路徑'),
            revision: str('PNG 的 SHA-256 前 12 碼'),
            format: str('image/png'),
            width: int('192 px'),
            height: int('192 px'),
            dark: str('深色底建議使用原色、反相或淡描邊', { enum: ['original', 'invert', 'outline'] }),
            source: str('來源網址'),
            fetchedAt: str('來源擷取日期'),
          },
          '未收錄時為 null',
        ),
      ),
      rights: str('識別用途與權利限制'),
    }),
    errors: { '404': '未知媒體' },
    example: '/api/v1/media/udn/identity',
  },
  {
    path: '/api/v1/media/{media}/icon',
    tag: 'media',
    summary: '後端取得媒體識別圖',
    description:
      '沿用 API 限流。只接受 HTTP 200、image/png 且版本相符的圖檔。版本失效時用 Cache-Control: no-cache 重新驗證識別資料一次。仍失敗或遇驗證頁時請改用簡稱。',
    params: [p('media', '媒體代碼', ref('MediaKey'), 'udn'), q('v', '識別資料的 revision', str())],
    binary: 'image/png',
    response: str('192×192 PNG', { format: 'binary' }),
    errors: { '404': '未知媒體、缺圖或版本不符', '503': '圖檔暫時無法提供' },
    example: '/api/v1/media/udn/icon',
  },
  {
    path: '/api/v1/media/{media}',
    tag: 'media',
    summary: '單一媒體最近的文章與熱門標籤',
    params: [p('media', '媒體代碼', ref('MediaKey'), 'cna'), q('hours', '往前幾小時', intIn(1, 168, 24), 24)],
    response: obj({
      media: ref('MediaKey'),
      title: str(),
      icon: nullable(str()),
      hours: int(),
      articleCount: int('期間內文章數（最多計 200）'),
      topTags: arr(obj({ tag: str(), count: int() }), '最多 50 個'),
      articles: arr(
        obj({ id: int(), title: str(), url: str(), image: nullable(str()), publishedAt: time(), tags: arr(str()) }),
        '最新 60 篇',
      ),
    }),
    errors: { '404': '未知媒體' },
    example: '/api/v1/media/cna',
  },
  {
    path: '/api/v1/media-traffic-comparison',
    tag: 'media',
    summary: '本站爬蟲跨月收錄量',
    description:
      '依台北時間發布月份統計本站自行抓取（source=own）的文章，排除發布日期待定與未來文章，不限正文狀態。包含新聞來源清單與媒體目錄的所有來源，供介面對照原始 Similarweb 月份資料；本端點不提供流量數字。月份升冪排列，從參考表最舊月份延續至當月；連續區間最多保留近 24 個月，另保留較早的原表月份。當月只統計截至 generatedAt 的資料。早於首次收錄月份的正數是補收舊文章，並非完整歷史月；零筆也不代表當時沒有發稿。發現來源透過關聯統計原媒體文章，不改變文章歸屬，跨來源加總時應排除 discovery 避免重複計算。',
    response: obj({
      generatedAt: time('統計產生時間；所有月份均為此時間點的已收錄資料'),
      collectionStartedAt: nullable(time('本站自行抓取文章的最早收錄時間；不含 legacy 匯入，沒有紀錄時為 null')),
      months: arr(str('台北發布月份，格式 YYYYMM', { pattern: '^\\d{4}(?:0[1-9]|1[0-2])$' }), '可用比較月份，升冪排列'),
      media: arr(
        obj({
          media: ref('MediaKey'),
          sourceKind: str('publisher 為原刊登媒體；discovery 為文章發現來源', { enum: ['publisher', 'discovery'] }),
          firstAcquiredAt: nullable(time('刊登媒體為首次自行抓取時間，發現來源為首次發現時間；不受月份範圍限制，從未收錄為 null')),
          monthly: arr(
            obj({
              month: str('對應 months 的台北發布月份', { pattern: '^\\d{4}(?:0[1-9]|1[0-2])$' }),
              articles: { ...int('目前資料庫中該來源、該發布月的文章數；0 表示零筆已收錄文章，不保證歷史收錄完整'), minimum: 0 },
            }),
            '每個可用月份皆有一筆；無文章時回傳 0，不以 null 取代已知筆數',
          ),
        }),
      ),
    }),
    cache: '5 分鐘',
  },
  {
    path: '/api/v1/media-stats',
    tag: 'media',
    summary: '各媒體收錄量與爬蟲狀態',
    description:
      '列出已登錄媒體，包含未啟用抓取與僅作為引用來源者，排除重複代碼。發現來源的個別列依文章關聯計量；全站文章總數僅計原刊登媒體，避免重複計算。today 為台北時間今天 0 點起。status：ok 正常、stale 太久沒有新文章、failing 近 3 小時爬取全部失敗、disabled 未啟用定期抓取（含停用）。',
    response: obj({
      generatedAt: time(),
      todayStart: time(),
      summaryWindow: obj({
        since: time(),
        until: time(),
        hours: int('摘要統計窗口，168 小時'),
        basis: str('以出版時間界定窗口，published_at'),
      }),
      totals: obj({
        today: int(),
        last24h: int(),
        publishingMedia24h: int(),
        pendingDate: int(),
        activeSources: int(),
        disabledSources: int(),
        taggedShare24h: num('24 小時內有標籤的文章比例（0–1）'),
        statusCounts: map(int()),
      }),
      media: arr(
        obj({
          media: ref('MediaKey'),
          title: str(),
          icon: nullable(str()),
          sourceKind: str('discovery 為文章發現來源，篇數透過關聯計算；publisher 為刊登媒體，全站文章總數不重複計入發現來源', {
            enum: ['discovery', 'publisher'],
          }),
          category: nullable(str('排行與報導關鍵字比較用的分析群組代碼（例如 news、3c），不是媒體標籤')),
          categoryLabel: nullable(str('分析群組名稱')),
          labels: arr(
            obj({ key: str('標籤名稱，也是 /media/?tag= 的值'), label: str() }),
            '媒體標籤，來自網站雷達（媒體各網域目前顯示的標籤聯集，不含政治傾向）；藍綠傾向另見 camp',
          ),
          tagDomains: arr(str(), '標籤所依據的網域；到 https://site.observe.tw/site/<網域>/#tags 投票或管理'),
          camp,
          schedule: str('爬取頻率；hourly 或 every N min；未啟用時為 off'),
          crawlSchedule: obj({
            intervalMinutes: nullable(num('實際逐媒體最小巡查間隔（分鐘）')),
            reason: str('調整依據'),
            reviewedAt: time('排程評估時間'),
            nextEligibleAt: nullable(time('最早可巡查時間；不是佇列保證開始時間')),
            lastStartedAt: nullable(time()),
            running: bool(),
          }),
          crawlHealth: obj({
            runs24h: int('近24小時已完成巡查與內文抓取次數'),
            failures24h: int('含部分失敗的有錯誤執行次數'),
            lastFailureAt: nullable(time()),
          }),
          country: str('媒體營運／在地發行版本的國家或地區，不是報導發生地'),
          countryCode: str('國家或地區代碼；INT 跨國、ZZ 待確認'),
          scope: nullable(
            obj({
              scope: str('本站實際收錄版本主要服務的讀者範圍', {
                enum: ['tw', 'tw-foreign', 'intl-zh', 'cn', 'hkmo', 'sgmy', 'overseas-zh', 'zh-special', 'foreign'],
              }),
              scopeLabel: str(),
              language: str('收錄版本的文字', { enum: ['zh-Hant', 'zh-Hans', 'en', 'ja'] }),
              languageLabel: str(),
              coverage: nullable(str('實際收錄範圍與歷史差異，例如只收某個頻道或版本')),
            }),
          ),
          crawler: obj({
            methods: arr(str('依實際設定呈現 RSS、Sitemap、JSON API、HTML 或文章發現流程')),
            transport: nullable(str('HTTP、curl 或瀏覽器工具')),
            body: str('正文或標題摘要收錄方式'),
            lastVerifiedMethod: nullable(str('最近匹配目前入口的成功驗證方式')),
            links: arr(obj({ label: str(), url: str('GitHub 設定或解析程式連結') })),
          }),
          summary: nullable(
            obj(
              {
                total: int('窗口內已出版且日期已確認的本站文章數；不含議題／專題包裝頁'),
                withSummary: int('目前存有非空 summary 的文章數；不表示全部欄位已人工驗證'),
                sources: arr(str('實際取得的 summarySource；unknown 表示來源未記錄')),
                exampleId: nullable(int('有摘要的站內文章範例，優先選原文導言；不是最新文章保證')),
              },
              '文章發現入口為 null，摘要需查看原刊登媒體',
            ),
          ),
          today: int(),
          last24h: int(),
          last7d: int(),
          collectingSince: nullable(time()),
          totalCollected: int(
            '本站爬蟲歷來儲存的紀錄筆數（source=own，含專題頁、待確認日期紀錄，不含歷史匯入）；探索平台計已連結文章的發現紀錄',
          ),
          pendingDate: int('尚未確定發布時間的文章數'),
          taggedShare24h: nullable(num()),
          lastArticle: nullable(time()),
          lastCrawlOk: nullable(time()),
          status: str(undefined, { enum: ['ok', 'stale', 'failing', 'disabled'] }),
          topics: nullable(
            obj(
              {
                media: str('議題爬蟲使用的媒體代碼（報導者為 twreporter）'),
                sources: arr(ref('TopicSource'), '最近一次完成檢查的各入口結果'),
                checkedAt: nullable(time('最近一次完成檢查時間')),
                lastSuccessAt: nullable(time('最近一次所有入口成功的時間')),
                status: str('ok、partial、failed、running 或 pending'),
                counts: ref('TopicCounts'),
                rulesUrl: str('GitHub 上該媒體議題爬蟲規則的位置'),
              },
              '議題／專題爬蟲；沒有追蹤議題的媒體為 null',
            ),
          ),
        }),
      ),
    }),
  },
  {
    path: '/api/v1/media-radar',
    tag: 'media',
    summary: 'Cloudflare Radar 全球網域排名與級距',
    description:
      '讀取 worker 透過官方 Radar API 取得的最新 POPULAR 網域排名。前 100 名有精確名次，其他可能只提供排名級距；不能換算為造訪量或 page views。未設定 Token 時為 unconfigured，失敗保留最後成功資料。GET 不呼叫上游。',
    response: obj({
      version: int('資料格式版本'),
      source: str('抓取來源', { enum: ['cloudflare-radar'] }),
      scope: str('排名範圍', { enum: ['global'] }),
      checkedAt: nullable(time('最近一次批次檢查時間')),
      status: str('批次狀態', { enum: ['unconfigured', 'pending', 'ok', 'partial', 'blocked', 'failed'] }),
      error: nullable(str('最近一次錯誤摘要，不含 Token 或上游回應內容')),
      domains: arr(
        obj({
          domain: str('網域'),
          fetchedAt: time('該網域最近成功抓取時間'),
          dateStart: time('API 回傳資料期間開始'),
          dateEnd: time('API 回傳資料期間結束'),
          rank: nullable(int('精確名次（只接受前 100 名），無名次時為 null')),
          bucket: nullable(int('排名級距上界，例如 2000 表示前 2000 名，非第 2000 名')),
          bucketLowerBound: nullable(int('排名級距下界，例如 200000 表示未入前 200000 名；有此值時 bucket 為 null，舊快照可能省略此欄')),
          history: arr(
            obj({
              fetchedAt: time('該期最近一次抓到的時間'),
              dateStart: time(),
              dateEnd: time('資料期間結束；每期一筆'),
              rank: nullable(int()),
              bucket: nullable(int()),
              bucketLowerBound: nullable(int()),
            }),
            '本站保存的歷次排名，舊到新；資料庫不可用時為空陣列',
          ),
        }),
      ),
    }),
    cache: '1 分鐘',
  },
  {
    path: '/api/v1/media-traffic-live',
    tag: 'media',
    summary: 'Similarweb 自動抓取流量狀態',
    description:
      'Similarweb 外掛的 EstimatedMonthlyVisits 是所列網域的整站月造訪估計，包含該網域下的非新聞流量，沒有路徑或頻道明細可供拆分。批次成功不保證每站都有最新月份。被拒絕或失敗時保留最後成功的網域快照，status 可為 blocked、failed 或 partial。缺值不補 0。',
    response: obj({
      version: int('資料格式版本'),
      source: str('抓取來源', { enum: ['similarweb-extension'] }),
      checkedAt: nullable(time('最近一次批次檢查時間')),
      status: str('批次狀態', { enum: ['pending', 'ok', 'partial', 'blocked', 'failed'] }),
      error: nullable(str('最近一次錯誤摘要')),
      domains: arr(
        obj(
          {
            domain: str('網域'),
            fetchedAt: time('該網域最近成功抓取時間'),
            monthly: arr(
              obj(
                {
                  month: str('月份 YYYYMM'),
                  visits: num('Similarweb EstimatedMonthlyVisits 估算造訪量'),
                  source: str('只在數值來自 GeneHong 試算表時出現（Similarweb 以百萬計、四捨五入），本站開始抓取前的月份', {
                    enum: ['genehong'],
                  }),
                },
                undefined,
                ['source'],
              ),
              '本站保存的所有月份，舊到新；Similarweb 每次只回最近三個月，較早月份來自本站紀錄',
            ),
            profiles: map(
              obj({
                month: str('月份 YYYYMM'),
                countries: arr(
                  obj({ code: str('國家代碼 ISO 3166-1 alpha-2'), share: num('占造訪量比例 0–1') }),
                  '前五大來源國家，由大到小',
                ),
                channels: map(
                  num(),
                  '導流來源占比 0–1：Direct、SearchOrganic、SearchPaid、SocialOrganic、SocialPaid、Referrals、Mail、DisplayAds、GenAi、Affiliate',
                ),
                bounceRate: nullable(num('跳出率 0–1')),
                pagesPerVisit: nullable(num('每次造訪瀏覽頁數')),
                timeOnSite: nullable(num('平均造訪時間（秒）')),
                globalRank: nullable(int('全球排名')),
                countryRank: nullable(obj({ code: str(), rank: int() }, '主要國家排名')),
                categoryRank: nullable(obj({ category: str(), rank: int() }, '類別排名')),
              }),
              '依月份（YYYYMM）保存的國家來源、導流來源、互動與排名；每次只取得最近一期，較早月份隨排程累積，最多 12 個月；舊資料列可能沒有此欄',
            ),
          },
          undefined,
          ['profiles'],
        ),
      ),
      failedAt: map(time(), '網域最近一次抓取成功但 Similarweb 沒有資料或資料無效的時間；成功後移除，一天後重試'),
    }),
    cache: '1 分鐘',
  },
  {
    path: '/api/v1/media-taiwan-shares',
    tag: 'media',
    summary: '台灣占比的人工修正',
    description:
      '管理員在 /media/traffic/ 修正的台灣造訪占比，依媒體代碼列出。Similarweb 的台灣占比是整個網域的估算，全球共用網域（如 msn.com）或小網站會失準；有修正時本站一律以修正值取代 Similarweb 的數字（所有月份），台灣造訪估算 = 月造訪量 × 占比。沒有修正的媒體不列出。',
    response: obj({
      shares: map(
        obj({
          share: num('台灣占造訪量比例，0–1（到 0.0001）'),
          note: str('修正理由'),
          updatedAt: time('最近一次修改時間'),
        }),
        '依媒體代碼',
      ),
    }),
    cache: '1 分鐘',
  },
  {
    path: '/api/v1/media-output',
    tag: 'media',
    summary: '各媒體在流量網域上的發稿量',
    description:
      '「每篇分攤造訪」的分母。worker 每 6 小時讀各媒體流量網域的 Google News sitemap，依 news:publication_date 記下台北時間前一天的發稿篇數（同一天讀到多次取較大值，保留 21 天），並統計本站近 7 天收錄的文章有多少位在該網域或其子網域。兩者都只會少算：sitemap 最多 1,000 筆、兩天，本站收錄可能不全。GET 不呼叫上游。',
    response: obj({
      version: int('資料格式版本'),
      checkedAt: nullable(time('最近一次批次檢查時間')),
      status: str('批次狀態', { enum: ['pending', 'ok', 'partial', 'failed'] }),
      error: nullable(str('最近一次錯誤摘要')),
      media: arr(
        obj({
          media: str('媒體代碼'),
          host: str('流量量測的網域（Similarweb 以此網域及其子網域計）'),
          sitemaps: arr(str(), '上次成功讀到的 news sitemap；空陣列表示沒有可用的 news sitemap'),
          days: map(int('該日發稿篇數'), '台北日期 YYYY-MM-DD → 發稿篇數，只含已結束的日子'),
          capped: bool('sitemap 達 1,000 筆上限，篇數可能偏少'),
          articles7d: int('本站近 7 天收錄篇數'),
          onHost7d: int('其中網址位在 host 或其子網域的篇數'),
          checkedAt: time('該媒體最近一次檢查時間'),
        }),
      ),
    }),
    cache: '5 分鐘',
  },
  {
    path: '/api/v1/liveboard',
    tag: 'articles',
    summary: '即時看板輪詢：新文章、相似報導組與發稿量',
    description:
      '給 /liveboard/ 這類常駐畫面輪詢。不帶參數時回最近 3 小時內收錄的 40 篇本站爬取文章與最近的相似報導組；之後把回應的 cursor 原樣帶回，只取新收錄的文章（依收錄順序，不是發布時間，晚抓到的也不會漏）與新算出的相似報導組。相似報導組是 3 小時內算出的正文相似配對連起來的一群文章，最早發布者為 lead，其餘依是否直接相似、相似度排序。stats 為依發布時間的各陣營發稿量。',
    params: [
      q('after', '上次回應的 cursor.after（文章 id）', { type: 'integer', minimum: 0 }, 23198458),
      q('pairsAfter', '上次回應的 cursor.pairsAfter', time()),
      q('readAfter', '上次回應的 cursor.readAfter', time()),
    ],
    errors: { '400': 'after、pairsAfter 或 readAfter 格式錯誤' },
    cache: '15 秒（相似報導組與 stats 每分鐘更新）',
    response: obj({
      generatedAt: time(),
      cursor: obj({ after: nullable(int()), pairsAfter: nullable(time()), readAfter: nullable(time()) }, '下次輪詢原樣帶回'),
      articles: arr(
        obj({
          id: int(),
          media: ref('MediaKey'),
          mediaTitle: str(),
          camp,
          title: str(),
          url: str(),
          image: nullable(str()),
          publishedAt: time(),
          datePending: bool('發布時間仍只是首次看到的時間'),
          tags: arr(str(), '前 8 個標籤'),
          authors: arr(str(), '原始作者署名（包含具名作者與機構）'),
          attributions: arr(ref('Attribution'), '原文明示的內容提供者或引用媒體及證據'),
          text: nullable(str('內文開頭（新文章 600 字、相似報導組的 lead 與前 3 篇同組文章 1500 字），沒有內文時為摘要')),
        }),
        '新收錄文章，新的在前，最多 40 篇',
      ),
      stories: arr(
        obj({
          key: str('lead 文章 id'),
          computedAt: time('組內最新配對的計算時間'),
          lead: obj({}, '最早發布的文章，欄位同 articles'),
          followers: arr(
            obj({
              article: obj({}, '欄位同 articles'),
              score: num('Dice 相似度（0.5–1）'),
              containment: num(),
              kind: str(undefined, { enum: ['identical', 'high'] }),
              evidence: str('共同段落摘錄'),
              relation: ref('PairRelationInfo'),
              direct: bool('false 表示只與組內其他文章相似，不能展示為與 lead 相似'),
              gapMinutes: int('比 lead 晚幾分鐘發布'),
            }),
          ),
          more: int('未列出的同組文章數'),
        }),
        '新算出的相似報導組，最多 12 組',
      ),
      activity: obj(
        {
          crawls: arr(
            obj({
              media: ref('MediaKey'),
              mediaTitle: str(),
              stage: str('index 來源巡查、article 抓取內文、topic 議題'),
              at: time('結束時間，執行中為開始時間'),
              running: bool(),
              inserted: int('新增文章數'),
              failed: bool(),
            }),
            '近 10 分鐘的爬取，新的在前，最多 40 筆',
          ),
          running: arr(obj({ job: str(), since: time() }), '執行中的排程工作'),
          upcoming: arr(obj({ job: str(), label: str(), at: time() }), '接下來的 8 個排程工作'),
        },
        '爬蟲與排程工作動態；每 15 秒更新',
      ),
      topics: arr(
        obj({
          id: int(),
          media: ref('MediaKey'),
          mediaTitle: str(),
          title: str(),
          url: str(),
          image: nullable(str()),
          kind: str('topic 議題、feature 專題', { enum: ['topic', 'feature'] }),
          isNew: bool('24 小時內新出現；否則為新增了報導'),
          at: time('新出現或新增報導的時間'),
          storyCount: nullable(int()),
          stories: arr(
            obj({
              title: str(),
              url: nullable(str()),
              date: nullable(time()),
              article: nullable(obj({}, '對應的已收錄文章，欄位同 articles，text 為內文前 160 字')),
            }),
            '頁面上最新的 4 則報導',
          ),
        }),
        '6 小時內新增報導或 24 小時內新出現的議題／專題，每家媒體最多 2 個，最多 12 個',
      ),
      reading: arr(
        obj({}, '欄位同 articles，text 為內文前 700 字'),
        '6 小時內發布、最近取得內文的 20 篇中，晚於 readAfter 取得的；最新取得的在前，每分鐘更新',
      ),
      stats: obj({
        last60m: arr(obj({ t: time(), blue: int(), green: int(), other: int() }), '近 60 分鐘每 5 分鐘'),
        hourly24: arr(obj({ t: time(), blue: int(), green: int(), other: int() }), '近 24 小時逐時'),
        total24h: int(),
        activeMedia1h: int('近 1 小時有發稿的媒體數'),
      }),
      visitors: nullable(
        obj(
          { activeUsers: int(), views: int(), perMinute: arr(int(), '近 30 分鐘每分鐘瀏覽數，舊的在前') },
          '本站 GA 即時資料；即時工作停擺時為 null',
        ),
      ),
    }),
  },
  {
    path: '/api/v1/liveboard/scenes',
    tag: 'events',
    summary: '即時看板的事件與議題鏡頭',
    description:
      '給精簡版 /liveboard/ 的事件鏡頭與議題排行。events 是最新一小時事件快照的前 10 名，附上一份快照的名次與分數，以及帶有該事件兩個主要標籤的文章（近一小時收錄的在前，再接近 24 小時內稍早的）。boards 是近 24 小時有文章的議題排行（依近 24 小時發布的文章數，最多各 10 個）：media 為各媒體自己的議題／專題頁（每家最多 2 個；成員是頁面上列出的文章；專題頁每幾小時才重讀一次，近一小時的數字會晚到），threads 為近 24 小時出現過的跨媒體事件串，categories 與 groups 為標籤群組（分類，以及人物、政黨等群組，含子群組的標籤）。counts.day 依發布時間（近 24 小時，而不是從午夜算起，免得剛過午夜時全是 0）；hour 與 previous 依收錄時間，是到現在為止的一小時與再前一小時，因為許多文章發布後才收錄，依發布時間算的最近一小時永遠不完整。',
    cache: '60 秒',
    response: obj({
      generatedAt: time(),
      windows: obj({ day: time('近 24 小時的起點'), hour: time('近一小時的起點'), previous: time('再前一小時的起點') }),
      eventHour: nullable(time('事件快照的小時')),
      events: arr(
        obj({
          rank: int(),
          prevRank: nullable(int('上一份快照的名次，null 表示新上榜')),
          score: num(),
          prevScore: nullable(num('上一份快照的分數')),
          major: arr(str(), '主要標籤'),
          tags: arr(obj({ tag: str(), burst: num('爆發力') }), '事件聚集的關鍵字，強的在前，最多 14 個'),
          news: arr(
            obj({
              id: nullable(int()),
              title: str(),
              media: ref('MediaKey'),
              image: nullable(str()),
              brief: nullable(ref('LiveSceneBrief')),
              copies: arr(obj({ media: ref('MediaKey'), mediaTitle: str() }), '刊出同一篇的其他媒體'),
              source: nullable(
                obj(
                  { id: int(), media: ref('MediaKey'), mediaTitle: str(), title: str(), publishedAt: time() },
                  '比這篇早 15 分鐘以上刊出同一篇的媒體，可能的來源',
                ),
              ),
            }),
            '事件的代表標題（最多 6 則），用來選出主標題與封面；brief 是報導本身',
          ),
          href: nullable(str('事件串頁')),
          counts: ref('LiveSceneCounts'),
          newest: nullable(time('最新一篇報導的收錄時間')),
          hours: nullable(int('事件串累計上榜小時數')),
          rankTrail: nullable(arr(nullable(int()), '最近 24 份快照的名次，舊的在前，null 為不在榜上')),
          coverage: obj({}, '24 小時內報導的媒體與陣營，同 /api/v1/events 的 coverage'),
          articles: arr(
            obj({
              id: int(),
              media: ref('MediaKey'),
              mediaTitle: str(),
              title: str(),
              url: str(),
              image: nullable(str()),
              publishedAt: time(),
              recent: bool('近一小時收錄；false 為 24 小時內稍早'),
              tags: arr(str(), '前 8 個標籤'),
              authors: arr(str(), '原始作者署名（包含具名作者與機構）'),
              attributions: arr(ref('Attribution'), '原文明示的內容提供者或引用媒體及證據'),
              copies: arr(obj({ media: ref('MediaKey'), mediaTitle: str() }), '刊出同一篇（正文相似或標題幾乎相同）的其他媒體'),
            }),
            '近一小時收錄的文章，再接 24 小時內稍早的，各依發布時間新的在前；同一篇的轉載併在最早的一篇下，每家媒體先列兩篇，最多 8 篇',
          ),
        }),
        '最多 10 個',
      ),
      boards: obj({
        media: arr(ref('LiveSceneRow'), '各媒體的議題／專題'),
        threads: arr(ref('LiveSceneRow'), '跨媒體事件串'),
        categories: arr(ref('LiveSceneRow'), '標籤群組：分類'),
        groups: arr(ref('LiveSceneRow'), '標籤群組：人物、政黨等'),
      }),
    }),
  },
  {
    path: '/api/v1/liveboard/videos',
    tag: 'events',
    summary: '即時看板的 YouTube 影片鏡頭',
    description:
      '給精簡版 /liveboard/ 的影片鏡頭，影片資料來自有影儀表板（youtube.observe.tw）的公開 API，本站只決定歸屬。events 是 /api/v1/liveboard/scenes 前 6 名事件，各附最多 8 支近 24 小時發布、標題或說明逐字含有該事件兩個主要標籤（主要標籤少於兩個時全部）的影片，含標籤多的在前，再依觀看數。day 是近 24 小時發布、觀看數最多的影片；live 是此刻觀看人數最多的直播；兩者若含某個前幾名事件的主要標籤，event 會指出該事件。同一節目由不同頻道上傳只留一支，每個頻道先各取一支、最多兩支。觀看數（views）是有影最後看到的累計數，不是期間增量；觀看人數（live.viewers）是直播當下的同時觀看數；兩者都不與文章數混算。有影暫時無法回應時沿用上一份清單，partial 表示仍有清單缺漏。',
    cache: '60 秒',
    response: obj({
      generatedAt: time(),
      source: str('影片資料來源'),
      window: obj({ since: time(), until: time() }, '影片發布時間的範圍（近 24 小時）'),
      partial: bool('有清單取不到，也沒有上一份可沿用'),
      events: arr(
        obj({ href: nullable(str('事件串頁面')), major: arr(str(), '主要標籤'), videos: arr(ref('LiveboardVideo')) }),
        '前 6 名事件與其影片',
      ),
      day: arr(ref('LiveboardVideo'), '近 24 小時發布、觀看數最多的影片，最多 8 支'),
      live: arr(ref('LiveboardVideo'), '此刻觀看人數最多的直播，最多 8 場'),
    }),
  },
  {
    path: '/api/v1/writing',
    tag: 'writing',
    summary: '寫法總覽：轉述社群貼文與標題用詞',
    description:
      '分母是已分析的文章（取得內文者）。轉述社群貼文：內文前 250 字寫明某人在臉書、Threads、X、節目等發文；發言者標籤依該句的頭銜詞，或這個名字在其他報導最常搭配的頭銜，管理員可設定多個角色或背景標籤；各標籤統計可重疊，文章總數不重複計算。轉載站不列入媒體表與總數。規則版本見 version。',
    params: [q('days', '最近幾天（台北日期）', intIn(7, 90, 30))],
    example: '/api/v1/writing?days=30',
    response: obj({
      generatedAt: time(),
      version: str('規則版本'),
      days: int(),
      from: str('起始日（含）'),
      totals: ref('WritingCounts'),
      daily: arr({ allOf: [obj({ day: str() }), ref('WritingCounts')] }, '逐日'),
      media: arr({ allOf: [obj({ media: ref('MediaKey'), name: str() }), ref('WritingCounts')] }, `分析篇數 ≥ 100 的媒體，依轉述比例排序`),
      posters: arr(
        obj({
          name: str(),
          role: str('相容舊版的第一個標籤'),
          roles: arr(str(), '全部發言者標籤'),
          articles: int(),
          outlets: int('幾家媒體轉述'),
        }),
        '最常被轉述的發言者（不含網友民眾），最多 40 人',
      ),
    }),
    cache: '5 分鐘',
  },
  {
    path: '/api/v1/writing/articles',
    tag: 'writing',
    summary: '寫法：符合條件的文章',
    description: '沒有 tag 時只列轉述社群貼文的文章；指定 tag 時列標題含該類用詞的文章。新的在前，用 next 傳給 before 取下一頁。',
    params: [
      q(
        'role',
        '發言者標籤',
        str(undefined, {
          enum: ['公職政治', '前任公職', '評論名嘴', '專家企業', '醫療健康', '氣象', '藝人網紅', '機構', '網友民眾', '未知'],
        }),
      ),
      q(
        'platform',
        '平台',
        str(undefined, { enum: ['Facebook', 'Threads', 'Instagram', 'X', 'YouTube', '節目直播', 'PTT', 'Dcard', '社群'] }),
      ),
      q('tag', '標題用詞', str(undefined, { enum: ['懸念', '反應', '攻擊'] })),
      q('media', '刊登媒體', str()),
      q('poster', '發言者名字', str()),
      q('days', '最近幾天', intIn(1, 90, 30)),
      q('limit', '筆數', intIn(1, 100, 30)),
      q('before', '只列 id 小於此值的文章', { type: 'integer', minimum: 1 }),
    ],
    example: '/api/v1/writing/articles?role=醫療健康&limit=5',
    response: obj({
      articles: arr(
        obj({
          id: int(),
          media: ref('MediaKey'),
          name: str(),
          title: str(),
          url: str(),
          publishedAt: time(),
          platform: nullable(str()),
          poster: nullable(str()),
          role: nullable(str('相容舊版的第一個標籤')),
          roles: arr(str(), '全部發言者標籤'),
          evidence: nullable(str('判斷依據：內文中點名發言者的句子')),
          titleTags: arr(str()),
        }),
      ),
      next: nullable(int('下一頁的 before')),
    }),
    cache: '2 分鐘',
  },
  {
    path: '/api/v1/media/{media}/writing',
    tag: 'writing',
    summary: '單一媒體的寫法統計與逐日趨勢',
    params: [p('media', '媒體代碼', ref('MediaKey'), 'chinatimes'), q('days', '最近幾天', intIn(7, 365, 90))],
    response: obj({
      media: ref('MediaKey'),
      name: str(),
      version: str(),
      days: int(),
      from: str(),
      excludedFromStatistics: bool('轉載站，不列入跨媒體統計'),
      totals: ref('WritingCounts'),
      daily: arr(obj({ day: str(), articles: int(), social: int() })),
    }),
    cache: '5 分鐘',
  },
  {
    path: '/api/v1/articles/{id}/writing',
    tag: 'writing',
    summary: '單篇文章的寫法標記',
    params: [p('id', '文章 id', { type: 'integer', minimum: 1 }, 50878324)],
    response: obj({
      articleId: int(),
      version: str(),
      analyzedAt: time(),
      social: nullable(
        obj({
          platform: str(),
          poster: nullable(str()),
          role: nullable(str('相容舊版的第一個標籤')),
          roles: arr(str(), '全部發言者標籤'),
          roleSource: nullable(str('clause：句中頭銜；people：名字對照表；null：判斷不出')),
          evidence: nullable(str()),
        }),
      ),
      titleTags: arr(str()),
    }),
    errors: { '400': '文章 id 無效', '404': '尚未分析（沒有內文或還沒輪到）' },
    cache: '5 分鐘',
  },
];

const PUBLIC_ORIGIN = 'https://tag.observe.tw';

export const API_INTRO = {
  title: '新文易數 API',
  version: '1',
  summary: '公開取用台灣新聞媒體的標籤排行、事件分群、各家標題對照與議題追蹤資料；封存取回作業另需授權。',
  rules: [
    '基底網址 `https://tag.observe.tw`。查詢使用 `GET`（也接受 `HEAD`）；標記為 `POST` 的端點用於提交作業。預設回傳 UTF-8 JSON，檔案下載依端點提供檔案。',
    'API 狀態頁：`/api/status`。瀏覽器以 HTML 顯示；以 `Accept: application/json` 取得 JSON。只顯示 API 回應狀態與端點用途。',
    '公開查詢不需要 API 金鑰；標記授權的封存作業需 Bearer token。每個 IP 每分鐘可查詢一般 API 60 次，標籤圖片（`avatar`、`visual-image`）另共用 150 次額度。超過回 `429`；回應帶 `x-ratelimit-limit`、`x-ratelimit-remaining`、`x-ratelimit-reset` 標頭。需要更多額度時，登入後在 `/my/settings/` 建立個人 API 金鑰（每人最多 3 把），請求帶 `x-api-key: tag_…` 標頭即改用該金鑰自己的額度：每分鐘 1000 次；無效或已撤銷的金鑰視同沒帶。',
    '允許跨網域（CORS `Access-Control-Allow-Origin: *`），瀏覽器前端可直接呼叫。',
    '時間一律是 UTC 的 ISO 8601（例如 `2026-09-30T21:00:00.000Z`）；「一天」指台北時間（UTC+8）的日曆日。',
    '回應帶 `cache-control`，資料本身每 10 分鐘（排行）到每小時（事件、議題）更新，請勿以高於此的頻率輪詢。',
    '錯誤回 `{"error": "..."}`，搭配 HTTP 狀態碼：`400` 參數錯誤、`404` 找不到、`405` 非 GET、`429` 太頻繁、`5xx` 伺服器問題。',
    '路徑參數（標籤、媒體代碼）請 URL 編碼，例如 `/api/v1/tags/%E8%B3%B4%E6%B8%85%E5%BE%B7/articles`。路徑結尾不要加 `/`。',
    '`v1` 內只做向後相容的變更（新增欄位、新增端點）；移除或改名會先在本文件公告。',
    '標題、圖片與內文著作權屬原媒體；本 API 提供標題、連結、統計及刊登 7 天內的擷取文字。使用資料請註明「資料來源：新文易數 tag.observe.tw」。',
    '舊站 tag.analysis.tw 的 `/api/*.php` 在本站回 `410`，JSON 內 `replacement` 指向對應的 v1 端點。',
    '不寫程式也能追：RSS `/feeds/events.xml`（新事件）與 `/feeds/tag/<標籤>.xml`（某標籤的最新報導，標籤需 URL 編碼）；全站網址清單在 `/sitemap.xml`。',
  ],
  quickstart: [
    {
      label: '命令列（curl + jq）',
      lang: 'sh',
      code: [
        '# 新聞媒體目前爆發力最高的 10 個標籤',
        `curl -s '${PUBLIC_ORIGIN}/api/v1/ranking?category=news&limit=10' | jq '.entries[] | {tag, burst, count}'`,
        '',
        '# 過去三天標題含「颱風」的文章；有下一頁時把 nextCursor 放進 cursor',
        `curl -s '${PUBLIC_ORIGIN}/api/v1/articles?q=%E9%A2%B1%E9%A2%A8&hours=72&limit=50' | jq -r '.nextCursor'`,
        `curl -s '${PUBLIC_ORIGIN}/api/v1/articles?q=%E9%A2%B1%E9%A2%A8&hours=72&limit=50&cursor=<nextCursor>'`,
        '',
        '# 現在排第一的事件，藍綠各家怎麼報',
        `id=$(curl -s '${PUBLIC_ORIGIN}/api/v1/events?limit=1' | jq '.events[0].threadId')`,
        `curl -s "${PUBLIC_ORIGIN}/api/v1/events/threads/$id/coverage" | jq '.camps, .blindspot'`,
      ].join('\n'),
    },
    {
      label: 'JavaScript（瀏覽器或 Node 18+）',
      lang: 'js',
      code: [
        `const res = await fetch('${PUBLIC_ORIGIN}/api/v1/ranking?category=news&limit=10');`,
        'const { snapshot, entries } = await res.json();',
        'for (const e of entries) console.log(e.position, e.tag, e.burst.toFixed(1));',
      ].join('\n'),
    },
    {
      label: 'Python',
      lang: 'python',
      code: [
        'import requests',
        '',
        `r = requests.get("${PUBLIC_ORIGIN}/api/v1/articles", params={"q": "颱風", "hours": 72})`,
        'for a in r.json()["articles"]:',
        '    print(a["publishedAt"], a["mediaTitle"], a["title"])',
      ].join('\n'),
    },
  ],
};

export function buildOpenApi() {
  const paths: Record<string, unknown> = {};
  for (const e of ENDPOINTS) {
    const errors = Object.fromEntries(
      Object.entries(e.errors ?? {}).map(([code, description]) => [
        code,
        { description, content: { 'application/json': { schema: ref('Error') } } },
      ]),
    );
    paths[e.path] = {
      [(e.method ?? 'GET').toLowerCase()]: {
        operationId: operationId(e.path) + (e.method === 'POST' ? 'Post' : ''),
        tags: [e.tag],
        summary: e.summary,
        ...(e.description ? { description: e.description } : {}),
        parameters: e.params ?? [],
        ...(e.authorized ? { security: [{ nearlineBearer: [] }] } : {}),
        ...(e.requestBody ? { requestBody: { required: true, content: { 'application/json': { schema: e.requestBody } } } } : {}),
        responses: {
          [String(e.status ?? 200)]: {
            description: 'OK',
            content: { [e.binary === true ? 'application/gzip' : (e.binary ?? 'application/json')]: { schema: e.response } },
          },
          ...errors,
          '429': { description: '請求太頻繁', content: { 'application/json': { schema: ref('Error') } } },
        },
      },
    };
  }
  return {
    openapi: '3.1.0',
    info: {
      title: API_INTRO.title,
      version: API_INTRO.version,
      summary: API_INTRO.summary,
      description: API_INTRO.rules.map((r) => `- ${r}`).join('\n'),
      contact: { name: '新文易數', url: `${PUBLIC_ORIGIN}/api/` },
      'x-quickstart': API_INTRO.quickstart,
    },
    servers: [{ url: PUBLIC_ORIGIN }],
    externalDocs: { description: 'API 文件', url: `${PUBLIC_ORIGIN}/api/` },
    tags: API_TAGS,
    paths,
    components: {
      schemas,
      securitySchemes: { nearlineBearer: { type: 'http', scheme: 'bearer', description: '管理端 nearline token；不放進網址或公開頁面' } },
    },
  };
}

export const operationId = (path: string) =>
  path
    .replace(/^\/api\/v1\/?/, '')
    .split(/[/.-]/)
    .filter(Boolean)
    .map((s, i) => {
      const w = s.replace(/[{}]/g, '');
      const cap = s.startsWith('{') ? `By${w[0].toUpperCase()}${w.slice(1)}` : w[0].toUpperCase() + w.slice(1);
      return i === 0 && !s.startsWith('{') ? w : cap;
    })
    .join('') || 'index';

/** Fills path parameters with their examples: /api/v1/tags/{tag}/stats → /api/v1/tags/%E8…/stats */
export const examplePath = (e: Endpoint) =>
  e.example ??
  e.path.replace(/\{(\w+)\}/g, (_, name) => encodeURIComponent(String(e.params?.find((x) => x.name === name)?.example ?? name)));

export function registerApiMeta(app: FastifyInstance, renderStatusPage?: StatusPageRenderer) {
  const spec = JSON.stringify(buildOpenApi());
  const index = {
    name: API_INTRO.title,
    version: API_INTRO.version,
    docs: `${PUBLIC_ORIGIN}/api/`,
    openapi: `${PUBLIC_ORIGIN}/api/v1/openapi.json`,
    endpoints: ENDPOINTS.map((e) => ({ method: e.method ?? 'GET', path: e.path, summary: e.summary, example: examplePath(e) })),
  };
  registerApiStatus(app, ENDPOINTS, undefined, renderStatusPage);
  for (const url of ['/api/v1', '/api/v1/'])
    app.get(url, async (_request, reply) => {
      reply.header('cache-control', 'public, max-age=3600');
      return index;
    });
  app.get('/api/v1/openapi.json', async (_request, reply) => {
    reply.header('cache-control', 'public, max-age=3600').type('application/json; charset=utf-8');
    return spec;
  });
}
