# 新文易數 API

公開取用台灣新聞媒體的標籤排行、事件分群、各家標題對照與議題追蹤資料；封存取回作業另需授權。

本文件由 `tools/gen-api-docs.ts` 依 `app/src/v1/openapi.ts` 產生，請勿手改。網站上的版本：<https://tag.observe.tw/api/>；機器可讀規格：<https://tag.observe.tw/api/v1/openapi.json>；端點索引：<https://tag.observe.tw/api/v1>。

## 使用規則

- 基底網址 `https://tag.observe.tw`。查詢使用 `GET`（也接受 `HEAD`）；標記為 `POST` 的端點用於提交作業。預設回傳 UTF-8 JSON，檔案下載依端點提供檔案。
- API 狀態頁：`/api/status`。瀏覽器以 HTML 顯示；以 `Accept: application/json` 取得 JSON。只顯示 API 回應狀態與端點用途。
- 公開查詢不需要 API 金鑰；標記授權的封存作業需 Bearer token。每個 IP 每分鐘可查詢一般 API 60 次，標籤圖片（`avatar`、`visual-image`）另共用 150 次額度。超過回 `429`；回應帶 `x-ratelimit-limit`、`x-ratelimit-remaining`、`x-ratelimit-reset` 標頭。需要更多額度時，登入後在 `/my/settings/` 建立個人 API 金鑰（每人最多 3 把），請求帶 `x-api-key: tag_…` 標頭即改用該金鑰自己的額度：每分鐘 1000 次；無效或已撤銷的金鑰視同沒帶。
- 允許跨網域（CORS `Access-Control-Allow-Origin: *`），瀏覽器前端可直接呼叫。
- 時間一律是 UTC 的 ISO 8601（例如 `2026-09-30T21:00:00.000Z`）；「一天」指台北時間（UTC+8）的日曆日。
- 回應帶 `cache-control`，資料本身每 10 分鐘（排行）到每小時（事件、議題）更新，請勿以高於此的頻率輪詢。
- 錯誤回 `{"error": "..."}`，搭配 HTTP 狀態碼：`400` 參數錯誤、`404` 找不到、`405` 非 GET、`429` 太頻繁、`5xx` 伺服器問題。
- 路徑參數（標籤、媒體代碼）請 URL 編碼，例如 `/api/v1/tags/%E8%B3%B4%E6%B8%85%E5%BE%B7/articles`。路徑結尾不要加 `/`。
- `v1` 內只做向後相容的變更（新增欄位、新增端點）；移除或改名會先在本文件公告。
- 標題、圖片與內文著作權屬原媒體；本 API 提供標題、連結、統計及刊登 7 天內的擷取文字。使用資料請註明「資料來源：新文易數 tag.observe.tw」。
- 舊站 tag.analysis.tw 的 `/api/*.php` 在本站回 `410`，JSON 內 `replacement` 指向對應的 v1 端點。
- 不寫程式也能追：RSS `/feeds/events.xml`（新事件）與 `/feeds/tag/<標籤>.xml`（某標籤的最新報導，標籤需 URL 編碼）；全站網址清單在 `/sitemap.xml`。

## 快速開始

命令列（curl + jq）：

```sh
# 新聞媒體目前爆發力最高的 10 個標籤
curl -s 'https://tag.observe.tw/api/v1/ranking?category=news&limit=10' | jq '.entries[] | {tag, burst, count}'

# 過去三天標題含「颱風」的文章；有下一頁時把 nextCursor 放進 cursor
curl -s 'https://tag.observe.tw/api/v1/articles?q=%E9%A2%B1%E9%A2%A8&hours=72&limit=50' | jq -r '.nextCursor'
curl -s 'https://tag.observe.tw/api/v1/articles?q=%E9%A2%B1%E9%A2%A8&hours=72&limit=50&cursor=<nextCursor>'

# 現在排第一的事件，藍綠各家怎麼報
id=$(curl -s 'https://tag.observe.tw/api/v1/events?limit=1' | jq '.events[0].threadId')
curl -s "https://tag.observe.tw/api/v1/events/threads/$id/coverage" | jq '.camps, .blindspot'
```

JavaScript（瀏覽器或 Node 18+）：

```js
const res = await fetch('https://tag.observe.tw/api/v1/ranking?category=news&limit=10');
const { snapshot, entries } = await res.json();
for (const e of entries) console.log(e.position, e.tag, e.burst.toFixed(1));
```

Python：

```python
import requests

r = requests.get("https://tag.observe.tw/api/v1/articles", params={"q": "颱風", "hours": 72})
for a in r.json()["articles"]:
    print(a["publishedAt"], a["mediaTitle"], a["title"])
```

## 端點一覽

| 端點 | 說明 |
| --- | --- |
| [`GET /api/v1/vocabulary/snapshots/current`](#api-v1-vocabulary-snapshots-current) | 目前完整索引詞彙快照 |
| [`GET /api/v1/vocabulary/snapshots/{id}`](#api-v1-vocabulary-snapshots-id) | 讀取固定版本詞彙分頁 |
| [`GET /api/v1/vocabulary/snapshots/{id}/active`](#api-v1-vocabulary-snapshots-id-active) | 固定版本的活躍比對子集 |
| [`GET /api/v1/vocabulary/changes`](#api-v1-vocabulary-changes) | 跨世代的詞彙增量變更 |
| [`GET /api/status`](#-api-status) | API 回應狀態與各端點用途 |
| [`GET /api/v1/nearline/archives`](#api-v1-nearline-archives) | 查詢封存 metadata 索引 |
| [`GET /api/v1/nearline/status`](#api-v1-nearline-status) | 封存索引更新狀況 |
| [`POST /api/v1/nearline/retrievals`](#api-v1-nearline-retrievals) | 排隊取回指定封存資料 |
| [`GET /api/v1/nearline/retrievals/{id}`](#api-v1-nearline-retrievals-id) | 取回作業進度 |
| [`GET /api/v1/nearline/retrievals/{id}/results`](#api-v1-nearline-retrievals-id-results) | 分頁讀取封存取回結果 |
| [`GET /api/v1/nearline/retrievals/{id}/files/{role}`](#api-v1-nearline-retrievals-id-files-role) | 下載經驗證的封存 SQL 分包 |
| [`POST /api/v1/nearline/retrievals/{id}/retry`](#api-v1-nearline-retrievals-id-retry) | 重試失敗的取回作業 |
| [`GET /api/v1/reader-presence`](#api-v1-reader-presence) | 本站最近 90 秒的線上讀者估計 |
| [`GET /api/v1/bylines`](#api-v1-bylines) | 所有新聞署名：個人、團隊、機構與待辨識 |
| [`GET /api/v1/bylines/{key}`](#api-v1-bylines-key) | 單一署名的文章與原文角色 |
| [`GET /api/v1/site-observation`](#api-v1-site-observation) | 本站流量：GA4 與 Search Console 每日彙整 |
| [`GET /api/v1/similarity`](#api-v1-similarity) | 內文相似與明確引用關係 |
| [`GET /api/v1/similarity/evidence`](#api-v1-similarity-evidence) | 相似與引用證據（分頁） |
| [`GET /api/v1/similarity/daily`](#api-v1-similarity-daily) | 每日相似配對與引用統計 |
| [`GET /api/v1/articles/{id}/similarity`](#api-v1-articles-id-similarity) | 單篇文章的他站相似報導 |
| [`GET /api/v1/journalists`](#api-v1-journalists) | 期間內具名記者一覽 |
| [`GET /api/v1/journalists/{name}`](#api-v1-journalists-name) | 單一記者的文章、刊登媒體與他站相似配對 |
| [`GET /api/v1/articles/{id}/related`](#api-v1-articles-id-related) | 延伸閱讀：同題的其他報導、關鍵字與事件 |
| [`GET /api/v1/articles/{id}/content`](#api-v1-articles-id-content) | 單篇內文（刊登 7 天內） |
| [`GET /api/v1/media/{media}/keywords`](#api-v1-media-media-keywords) | 媒體報導關鍵字 |
| [`GET /api/v1/media/{media}/content`](#api-v1-media-media-content) | 媒體內文庫列表 |
| [`GET /api/v1`](#api-v1) | API 索引 |
| [`GET /api/v1/openapi.json`](#api-v1-openapi-json) | OpenAPI 3.1 規格 |
| [`GET /api/v1/categories`](#api-v1-categories) | 排行分類 |
| [`GET /api/v1/ranking-pools`](#api-v1-ranking-pools) | 指定刊登時間窗的完整合格詞池快照 |
| [`GET /api/v1/ranking-pools/{snapshotId}`](#api-v1-ranking-pools-snapshotId) | 讀取不可變時間窗詞池的完整分頁 |
| [`GET /api/v1/ranking`](#api-v1-ranking) | 標籤排行（每 10 分鐘更新） |
| [`GET /api/v1/articles`](#api-v1-articles) | 文章搜尋 |
| [`GET /api/v1/tags/suggest`](#api-v1-tags-suggest) | 輸入時的關鍵字建議 |
| [`GET /api/v1/tags/{tag}/articles`](#api-v1-tags-tag-articles) | 帶有某標籤的最新文章 |
| [`GET /api/v1/tags/{tag}/series`](#api-v1-tags-tag-series) | 標籤每小時的分數與文章數 |
| [`GET /api/v1/tags/{tag}/flow`](#api-v1-tags-tag-flow) | 和這個標籤一起出現的關鍵字，逐小時 |
| [`GET /api/v1/tag-avatars`](#api-v1-tag-avatars) | 所有有素描頭像的人物標籤 |
| [`GET /api/v1/tags/{tag}/person`](#api-v1-tags-tag-person) | 標籤代表的人物與素描頭像 |
| [`GET /api/v1/tags/{tag}/avatar`](#api-v1-tags-tag-avatar) | 標籤人物的素描頭像圖檔 |
| [`GET /api/v1/tag-visuals`](#api-v1-tag-visuals) | 所有有小圖的非人物標籤 |
| [`GET /api/v1/tags/{tag}/visual`](#api-v1-tags-tag-visual) | 非人物標籤的小圖 |
| [`GET /api/v1/tags/{tag}/visual-image`](#api-v1-tags-tag-visual-image) | 非人物標籤的小圖圖檔 |
| [`GET /api/v1/tags/{tag}/relations`](#api-v1-tags-tag-relations) | 經審核的標籤語義關係與既有上位分類 |
| [`GET /api/v1/tags/{tag}/groups`](#api-v1-tags-tag-groups) | 標籤所屬的群組與主題大類 |
| [`GET /api/v1/tag-groups`](#api-v1-tag-groups) | 標籤群組與主題大類一覽 |
| [`GET /api/v1/tag-groups/{id}`](#api-v1-tag-groups-id) | 群組裡的標籤 |
| [`GET /api/v1/tag-groups/overview`](#api-v1-tag-groups-overview) | 各群組最近報導最多的標籤 |
| [`GET /api/v1/tag-groups/{id}/ranking`](#api-v1-tag-groups-id-ranking) | 群組標籤的報導量比較 |
| [`GET /api/v1/tags/{tag}/status`](#api-v1-tags-tag-status) | 標籤目前狀態 |
| [`GET /api/v1/tags/{tag}/stats`](#api-v1-tags-tag-stats) | 標籤長期統計 |
| [`GET /api/v1/keywords/new`](#api-v1-keywords-new) | 新出現的關鍵字 |
| [`GET /api/v1/events`](#api-v1-events) | 目前的事件排行（每小時） |
| [`GET /api/v1/events/threads/suggest`](#api-v1-events-threads-suggest) | 輸入時的事件串建議 |
| [`GET /api/v1/events/threads`](#api-v1-events-threads) | 某一天的所有事件串 |
| [`GET /api/v1/events/threads/period`](#api-v1-events-threads-period) | 過去 1、3、7 或 31 天的主要事件串 |
| [`GET /api/v1/events/threads/{id}`](#api-v1-events-threads-id) | 單一事件串 |
| [`GET /api/v1/events/threads/{id}/series`](#api-v1-events-threads-id-series) | 事件串的每小時趨勢 |
| [`GET /api/v1/events/threads/{id}/coverage`](#api-v1-events-threads-id-coverage) | 同一事件的各家標題對照 |
| [`GET /api/v1/topics/{id}/stories`](#api-v1-topics-id-stories) | 議題／專題實際收錄的新聞索引 |
| [`GET /api/v1/topics`](#api-v1-topics) | 各媒體的議題／專題 |
| [`GET /api/v1/media`](#api-v1-media) | 所有媒體代碼與名稱 |
| [`GET /api/v1/media/{media}/identity`](#api-v1-media-media-identity) | 媒體識別資料與圖片版本 |
| [`GET /api/v1/media/{media}/icon`](#api-v1-media-media-icon) | 後端取得媒體識別圖 |
| [`GET /api/v1/media/{media}`](#api-v1-media-media) | 單一媒體最近的文章與熱門標籤 |
| [`GET /api/v1/media-traffic-comparison`](#api-v1-media-traffic-comparison) | 本站爬蟲跨月收錄量 |
| [`GET /api/v1/media-stats`](#api-v1-media-stats) | 各媒體收錄量與爬蟲狀態 |
| [`GET /api/v1/media-radar`](#api-v1-media-radar) | Cloudflare Radar 全球網域排名與級距 |
| [`GET /api/v1/media-traffic-live`](#api-v1-media-traffic-live) | Similarweb 自動抓取流量狀態 |
| [`GET /api/v1/media-taiwan-shares`](#api-v1-media-taiwan-shares) | 台灣占比的人工修正 |
| [`GET /api/v1/media-output`](#api-v1-media-output) | 各媒體在流量網域上的發稿量 |
| [`GET /api/v1/liveboard`](#api-v1-liveboard) | 即時看板輪詢：新文章、相似報導組與發稿量 |
| [`GET /api/v1/liveboard/scenes`](#api-v1-liveboard-scenes) | 即時看板的事件與議題鏡頭 |
| [`GET /api/v1/liveboard/videos`](#api-v1-liveboard-videos) | 即時看板的 YouTube 影片鏡頭 |
| [`GET /api/v1/writing`](#api-v1-writing) | 寫法總覽：轉述社群貼文與標題用詞 |
| [`GET /api/v1/writing/articles`](#api-v1-writing-articles) | 寫法：符合條件的文章 |
| [`GET /api/v1/media/{media}/writing`](#api-v1-media-media-writing) | 單一媒體的寫法統計與逐日趨勢 |
| [`GET /api/v1/articles/{id}/writing`](#api-v1-articles-id-writing) | 單篇文章的寫法標記 |

## 共用標籤詞彙快照

<a id="api-v1-vocabulary-snapshots-current"></a>

### `GET /api/v1/vocabulary/snapshots/current`

**目前完整索引詞彙快照**

由受控匯出命令產生，HTTP 請求不查詢全量文章或寫入。涵蓋全部現存文章索引的標籤，不限排名或時間窗；不是人工 canonical 詞典，也不保證記者指派。尚未設定或產生快照時不可用。

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/vocabulary/snapshots/current'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `schemaVersion` | integer |  |
| `id` | string | 不可變快照 UUID |
| `previousId` | string \| null | 直接前一版本 |
| `generatedAt` | string (ISO 時間) |  |
| `source` | string |  |
| `attribution` | string |  |
| `coverage` | string | 全期間目前 article_tags 索引關聯，不包含已移出索引/封存資料 |
| `provenance` | string |  |
| `identity` | string |  |
| `total` | integer |  |
| `pageSize` | integer |  |
| `pages` | string[] |  |
| `totalPages` | integer | 500詞頁數 |
| `largePages` | string[] |  |
| `sha256` | string | 所有依 UTF-8 排序詞條 JSON 各加 LF 串接後 SHA-256 |
| `changeCount` | integer |  |
| `changePages` | string[] |  |
| `noisePolicyVersion` | string | tag 噪音規則版本與 no-equal-tags 清單的 SHA-256；詞條判定固定於此快照 |
| `active` | object |  |
| `active.total` | integer |  |
| `active.pages` | string[] |  |
| `active.totalPages` | integer | 500詞頁數 |
| `active.largePages` | string[] |  |
| `active.fileBytes` | integer | 活躍500詞分頁gzip實體位元組 |
| `active.sha256` | string | 活躍詞逐筆 JSON 加 LF 的 SHA-256 |
| `active.days` | integer |  |
| `active.minArticleCount` | integer | 總篇數下限，現行為0 |
| `active.minRecentArticleCount` | integer | days指定窗口的實際文章數下限，現行為30天3篇 |
| `active.policy` | string | recent-article-count |
| `active.minLength` | integer |  |
| `active.excludeNoise` | boolean |  |
| `sourceConsistency` | string | 唯讀水位線加重讀；舊文與刪除依 tag 範圍在七天內對帳，不是全表同一時刻的交易快照 |
| `sourceAsOf` | object |  |
| `sourceAsOf.pendingTags` | integer | 尚待重算的詞群；正常輪次應為0 |
| `sourceAsOf.newArticleWatermark` | string |  |
| `sourceAsOf.observedAt` | string (ISO 時間) |  |
| `sourceAsOf.bootstrapStartedAt` | string (ISO 時間) |  |
| `sourceAsOf.lastFullReconcileAt` | string (ISO 時間) \| null |  |
| `sourceAsOf.reconciliationLagDays` | integer |  |
| `sourceAsOf.overlapArticleIds` | integer |  |
| `sourceAsOf.recentCountsReconciliationLagDays` | integer |  |
| `tiers` | object |  |
| `tiers.excludeNoise` | boolean |  |
| `tiers.minLength` | integer |  |
| `tiers.measuredTerms` | integer |  |
| `tiers.missingRecentCounts` | integer |  |
| `tiers.articleCountAtLeast` | {鍵: integer} |  |
| `tiers.recentArticleCountAtLeast` | {鍵: {鍵: integer}} |  |
| `tiers.intersections` | {鍵: {鍵: {鍵: integer}}} |  |
| `statistics` | object |  |
| `statistics.noise` | integer |  |
| `statistics.noEqual` | integer |  |
| `statistics.recent180` | integer |  |
| `statistics.articleCountAtLeast` | {鍵: integer} |  |
| `statistics.articleCountAndRecent` | {鍵: integer} |  |
| `statistics.eligibleAtThreshold` | {鍵: integer} |  |
| `statistics.fileBytes` | integer | 完整／變更／活躍分頁 gzip 檔案合計位元組，不含 manifest |
| `statistics.fullFileBytes` | integer | 完整分頁gzip大小 |
| `statistics.activeFileBytes` | integer | 活躍分頁gzip大小 |
| `statistics.changeFileBytes` | integer | 變更分頁gzip大小 |

錯誤：`404` 尚無快照；`503` 匯出未設定或不可用。

快取：60 秒。

<a id="api-v1-vocabulary-snapshots-id"></a>

### `GET /api/v1/vocabulary/snapshots/{id}`

**讀取固定版本詞彙分頁**

預設每頁500詞，可用limit=5000；5000頁核對largePages。接受Accept-Encoding:gzip。下載端須核對每頁與完整快照 checksum、筆數，再原子發布。不同快照的 cursor 不得混用。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `id` | 路徑 | string | current 回傳的快照 id，例：`12345678-1234-4234-8234-123456789abc` |
| `cursor` | query | string | 上一頁 nextCursor；起始 0，例：`0` |
| `limit` | query | integer | 500或5000；預設500。跨頁必須固定limit；5000請核對largePages，例：`5000` |
| `compact` | query | string | 1：省略重複的完整 manifest，只回 snapshot id/時間/總數/pageSize/sha256；預設回完整manifest，例：`1` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/vocabulary/snapshots/12345678-1234-4234-8234-123456789abc'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `snapshot` | object |  |
| `entries` | object[] |  |
| `entries[].id` | string | 原始 UTF-8 標籤字串的 SHA-256，大小寫及字形不合併 |
| `entries[].label` | string | 原標籤 |
| `entries[].articleCount` | integer | 快照時目前索引包含此詞的文章數 |
| `entries[].recentArticleCount` | integer | 截至 recentCountsAsOf，近180天的實際文章數 |
| `entries[].recentArticleCounts` | object |  |
| `entries[].recentArticleCounts.30` | integer |  |
| `entries[].recentArticleCounts.90` | integer |  |
| `entries[].recentArticleCounts.180` | integer |  |
| `entries[].recentCountsAsOf` | string (ISO 時間) | 本詞窗口計數截至時間；不以最後刊登日推估篇數，舊詞最多七天對帳延遲 |
| `entries[].firstPublishedAt` | string (ISO 時間) | 這些現存文章最早刊登時間，不是詞彙建立時間 |
| `entries[].lastPublishedAt` | string (ISO 時間) | 這些現存文章最晚刊登時間 |
| `entries[].origin` | string | 混合原文關鍵字、編輯、規則補標 |
| `entries[].journalistAssigned` |  \| null | 目前無逐詞記者指派證據 |
| `entries[].noise` | boolean | tag 的 isTagNoise 判定；標記但不刪除詞條 |
| `entries[].noiseReasons` | string[] | control-character（含 C0／DEL／C1 控制字元）、empty、category、english-function-word、section-label 或 bare-year |
| `entries[].noEqual` | boolean | 修剪前後空白後命中 no-equal-tags；不宜連結事件，並不等同顯示噪音 |
| `cursor` | string |  |
| `nextCursor` | string \| null |  |
| `sha256` | string | 本頁 entries 的 JSON 陣列加 LF checksum |

錯誤：`400` 快照 id 或 cursor 無效；`404` 快照不存在；`409` 完整分頁已超出3份保留範圍，請重讀current；`503` 匯出不可用/校驗失敗。

快取：不可變，1 天。

<a id="api-v1-vocabulary-snapshots-id-active"></a>

### `GET /api/v1/vocabulary/snapshots/{id}/active`

**固定版本的活躍比對子集**

完整詞庫不刪詞。此子集只選非 noise、至少兩字，且近30天實際文章數至少3篇；不套下游記憶體上限。完整分頁保留3份，活躍子集保留7份。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `id` | 路徑 | string | 完整快照 id，例：`12345678-1234-4234-8234-123456789abc` |
| `cursor` | query | string | 起始0；使用 nextCursor 續讀，例：`0` |
| `limit` | query | integer | 500或5000；預設500；大頁核對active.largePages，例：`5000` |
| `compact` | query | string | 1：使用精簡快照資訊，例：`1` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/vocabulary/snapshots/12345678-1234-4234-8234-123456789abc/active'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `snapshot` | object |  |
| `subset` | object |  |
| `entries` | object[] |  |
| `entries[].id` | string | 原始 UTF-8 標籤字串的 SHA-256，大小寫及字形不合併 |
| `entries[].label` | string | 原標籤 |
| `entries[].articleCount` | integer | 快照時目前索引包含此詞的文章數 |
| `entries[].recentArticleCount` | integer | 截至 recentCountsAsOf，近180天的實際文章數 |
| `entries[].recentArticleCounts` | object |  |
| `entries[].recentArticleCounts.30` | integer |  |
| `entries[].recentArticleCounts.90` | integer |  |
| `entries[].recentArticleCounts.180` | integer |  |
| `entries[].recentCountsAsOf` | string (ISO 時間) | 本詞窗口計數截至時間；不以最後刊登日推估篇數，舊詞最多七天對帳延遲 |
| `entries[].firstPublishedAt` | string (ISO 時間) | 這些現存文章最早刊登時間，不是詞彙建立時間 |
| `entries[].lastPublishedAt` | string (ISO 時間) | 這些現存文章最晚刊登時間 |
| `entries[].origin` | string | 混合原文關鍵字、編輯、規則補標 |
| `entries[].journalistAssigned` |  \| null | 目前無逐詞記者指派證據 |
| `entries[].noise` | boolean | tag 的 isTagNoise 判定；標記但不刪除詞條 |
| `entries[].noiseReasons` | string[] | control-character（含 C0／DEL／C1 控制字元）、empty、category、english-function-word、section-label 或 bare-year |
| `entries[].noEqual` | boolean | 修剪前後空白後命中 no-equal-tags；不宜連結事件，並不等同顯示噪音 |
| `cursor` | string |  |
| `nextCursor` | string \| null |  |
| `sha256` | string |  |

錯誤：`400` id/cursor 無效；`404` 快照或活躍子集不存在；`503` 匯出不可用。

快取：不可變，1 天。

<a id="api-v1-vocabulary-changes"></a>

### `GET /api/v1/vocabulary/changes`

**跨世代的詞彙增量變更**

每十分鐘增量，依世代先後串接 changes；每頁最多500筆，世代交界可少於500筆。同詞可重複 upsert，為絕對統計值，按頁序冪等套用。snapshot 可為完整 manifest 或 kind=delta 的世代資訊，delta 沒有完整 pages。完整快照每天一次；保留最近三份完整快照及其間增量，過期鏈回409後重新下載 current。absent-from-index 不推論編輯刪除。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `after` | query | string | 已套用的完整快照或增量世代 id，必填，例：`12345678-1234-4234-8234-123456789abc` |
| `target` | query | string | 目標世代；第一頁省略讀取最新增量，後續頁固定回傳 snapshot.id |
| `cursor` | query | string | 上一頁 nextCursor，例：`0` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/vocabulary/changes'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `snapshot` | object |  |
| `entries` | object[] |  |
| `cursor` | string |  |
| `nextCursor` | string \| null |  |
| `sha256` | string |  |

錯誤：`400` 參數無效；`404` 目標快照不存在；`409` resnapshotRequired=true，需全量重同步；`503` 匯出不可用。

快取：60 秒。

## API 本身

<a id="-api-status"></a>

### `GET /api/status`

**API 回應狀態與各端點用途**

瀏覽器以 HTML 顯示，程式以 JSON 讀取。API 表示本端點可回應，Nearline 表示封存服務可回應；不代表每個查詢或取回作業已成功。

範例：

```sh
curl -s 'https://tag.observe.tw/api/status'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `status` | "ok" \| "degraded" |  |
| `scope` | string |  |
| `description` | string |  |
| `services` | object[] |  |
| `services[].name` | string |  |
| `services[].status` | "ok" \| "unavailable" |  |
| `services[].description` | string |  |
| `endpoints` | object[] |  |
| `endpoints[].path` | string |  |
| `endpoints[].method` | string |  |
| `endpoints[].description` | string |  |

快取：不快取。

<a id="api-v1-reader-presence"></a>

### `GET /api/v1/reader-presence`

**本站最近 90 秒的線上讀者估計**

單一 gateway 記憶體內的短期連線估計，不是 GA4 人數，不持久保存或按 IP 分組；服務重啟會歸零。此公開 GET 只回傳總數，不回傳識別碼。

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/reader-presence'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `activeReaders` | integer | 最近 90 秒送過心跳且未離開的讀者數 |
| `windowSeconds` | integer | 統計時間窗，固定 90 秒 |

快取：no-store。

<a id="api-v1-site-observation"></a>

### `GET /api/v1/site-observation`

**本站流量：GA4 與 Search Console 每日彙整**

worker 每小時自 GA4（台灣時間）與 Search Console（美國太平洋時間，含尚未定案的近日資料）讀取彙整數字，近幾天每次重抓覆蓋；live 為 GA Realtime 最近 30 分鐘，約每 2 分鐘更新，超過 15 分鐘未更新則為 null。只含 tag.observe.tw 的流量；不含搜尋字詞、站內搜尋內容或使用者識別資料。traffic／search 在尚無資料時為 null；traffic.daily 從開始追蹤日補零。content 為讀者造訪的內容頁（事件、標籤、議題、專題、文章、記者、媒體），pages 含首頁與索引頁。vitals 需 GA4 已登錄 metric_name／metric_rating 自訂維度，否則為 null。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `days` | query | 7 \| 28 \| 90 | 期間（含今天），預設 `28` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/site-observation'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `updatedAt` | string (ISO 時間) \| null |  |
| `live` | object \| null |  |
| `live.fetchedAt` | string (ISO 時間) |  |
| `live.activeUsers` | integer | 最近 30 分鐘活躍使用者 |
| `live.views` | integer | 最近 30 分鐘瀏覽 |
| `live.perMinute` | integer[] | 每分鐘瀏覽，30 筆，最舊在前 |
| `days` | integer |  |
| `start` | string | 台北日期 YYYY-MM-DD |
| `end` | string | 今天（台北） |
| `trackingSince` | string \| null | GA4 第一筆資料的日期 |
| `traffic` | object \| null |  |
| `traffic.daily` | object[] |  |
| `traffic.daily[].date` | string |  |
| `traffic.daily[].views` | integer |  |
| `traffic.daily[].sessions` | integer |  |
| `traffic.daily[].users` | integer | 當日活躍使用者 |
| `traffic.views` | integer |  |
| `traffic.sessions` | integer |  |
| `traffic.channels` | object[] |  |
| `traffic.channels[].name` | string | GA4 預設管道群組 |
| `traffic.channels[].value` | integer | 工作階段 |
| `traffic.devices` | object[] |  |
| `traffic.devices[].name` | string | desktop／mobile／tablet |
| `traffic.devices[].value` | integer | 工作階段 |
| `traffic.events` | object[] |  |
| `traffic.events[].name` | string | open_original／select_content／rss_click／app_installed |
| `traffic.events[].value` | integer |  |
| `pages` | object[] | 瀏覽最多的 20 頁 |
| `pages[].path` | string | 本站路徑（未編碼） |
| `pages[].kind` | string | event／tag／topic／feature／article／journalist／media／page |
| `pages[].title` | string |  |
| `pages[].threadTags` | string[] | 事件頁的主要關鍵字 |
| `pages[].views` | integer |  |
| `content` | object[] | 瀏覽最多的 10 個內容頁 |
| `content[].path` | string | 本站路徑（未編碼） |
| `content[].kind` | string | event／tag／topic／feature／article／journalist／media／page |
| `content[].title` | string |  |
| `content[].threadTags` | string[] | 事件頁的主要關鍵字 |
| `content[].views` | integer |  |
| `search` | object \| null |  |
| `search.daily` | object[] |  |
| `search.daily[].date` | string |  |
| `search.daily[].clicks` | integer |  |
| `search.daily[].impressions` | integer |  |
| `search.daily[].position` | number | 平均排名 |
| `search.clicks` | integer |  |
| `search.impressions` | integer |  |
| `search.position` | number \| null | 以曝光加權的平均排名 |
| `search.pages` | object[] | 搜尋點擊最多的 10 頁 |
| `search.pages[].path` | string |  |
| `search.pages[].kind` | string |  |
| `search.pages[].title` | string |  |
| `search.pages[].threadTags` | string[] | 事件頁的主要關鍵字 |
| `search.pages[].clicks` | integer |  |
| `search.pages[].impressions` | integer |  |
| `vitals` | object[] \| null | 各評級的樣本數 |
| `vitals[].name` | string | LCP／INP／CLS |
| `vitals[].good` | integer |  |
| `vitals[].needsImprovement` | integer |  |
| `vitals[].poor` | integer |  |

錯誤：`400` days 不是 7、28 或 90。

快取：1 分鐘。

<a id="api-v1"></a>

### `GET /api/v1`

**API 索引**

列出所有端點與文件位置。

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `name` | string |  |
| `version` | string |  |
| `docs` | string | 人看的文件 |
| `openapi` | string | OpenAPI 3.1 規格 |
| `endpoints` | object[] |  |
| `endpoints[].method` | string |  |
| `endpoints[].path` | string |  |
| `endpoints[].summary` | string |  |
| `endpoints[].example` | string |  |

快取：1 小時。

<a id="api-v1-openapi-json"></a>

### `GET /api/v1/openapi.json`

**OpenAPI 3.1 規格**

可匯入 Swagger UI、Postman、openapi-generator 等工具。

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/openapi.json'
```

快取：1 小時。

## 標籤排行與分類

<a id="api-v1-categories"></a>

### `GET /api/v1/categories`

**排行分類**

排行與分析用的媒體群組，可用於 `category` 參數，含 blue／green 兩個政治傾向群組。只列至少有一家媒體的群組；`ranked` 為 false 的群組沒有固定排行名單，/api/v1/ranking 不會有快照。讀者看到的媒體標籤來自網站雷達，見 /api/v1/media-stats 的 labels。

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/categories'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `[].key` | string | 分類代碼 |
| `[].label` | string | 中文名稱 |
| `[].media` | integer | 分類內媒體數 |
| `[].members` | string[] | 分類內的媒體代碼 |
| `[].ranked` | boolean | 是否有標籤排行 |

<a id="api-v1-ranking-pools"></a>

### `GET /api/v1/ranking-pools`

**指定刊登時間窗的完整合格詞池快照**

嚴格半開 UTC [since,until)，最多7天且until不得在未來。沿用固定媒體基準、noise/媒體自名排除、跨媒體資格及分數公式；先依文章去重、資格篩選後才排名，沒有500詞截斷。唯讀一致性快照，依媒體時間索引分批；完整空池available=true，缺覆盖/來源失敗/安全上限回503 unavailable。相同條件重用10分鐘；每程序最多一個生成中、每分鐘2份新快照，超限429。私有持久gzip頁檔，24小時過期；512MiB初期容量上限回503，保留舊檔不自動刪除。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `category` | query | string | 固定排行分類，預設news，見 /api/v1/categories，預設 `news`，例：`news` |
| `since` | query | string (ISO 時間) | 含起點，嚴格UTC ISO8601，例：`2026-10-13T16:00:00Z` |
| `until` | query | string (ISO 時間) | 不含終點，兩站共用相同cutoff，例：`2026-10-14T12:00:00Z` |
| `gate` | query | "all" \| "early" \| "broad" | all／early 至少2家各2篇／broad 至少3家、2家各2篇、1家3篇，預設 `early`，例：`early` |
| `order` | query | "score" | 目前score；burst/growth拒絕，不替換成24h結果，預設 `score`，例：`score` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/ranking-pools?category=news&since=2026-10-13T16%3A00%3A00Z&until=2026-10-14T12%3A00%3A00Z&gate=early&order=score'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `snapshotId` | string |  |
| `schemaVersion` | string |  |
| `policyVersion` | string |  |
| `available` | boolean |  |
| `incompleteReason` | string \| null |  |
| `window` | object |  |
| `window.since` | string (ISO 時間) |  |
| `window.until` | string (ISO 時間) |  |
| `window.basis` | string | published_at |
| `window.timezone` | string | UTC |
| `category` | string |  |
| `order` | string | 目前僅支援 score |
| `gate` | string |  |
| `computedAt` | string (ISO 時間) |  |
| `asOf` | string (ISO 時間) | 唯讀一致性資料快照開始時間 |
| `expiresAt` | string (ISO 時間) | 24 小時後過期，讀取回409 |
| `basis` | object |  |
| `basis.id` | string | 固定媒體名單版本 |
| `basis.media` | string[] |  |
| `basis.coverageFrom` | string (ISO 時間) | 所有基準來源開始收錄後的第一個完整小時 |
| `basis.validFrom` | string (ISO 時間) | 收錄開始後滿 24 小時；更早的移動平均及分數為 null |
| `upstreamVocabularyId` | string \| null | 此資料直接來自文章標籤，未依詞庫快照截斷 |
| `noiseFilterVersion` | string | noise/media-tag/qualification 原始碼指紋 |
| `qualification` | object |  |
| `qualification.gate` | string |  |
| `qualification.distinctArticles` | boolean |  |
| `qualification.minTwiceMedia` | integer |  |
| `qualification.minMedia` | integer |  |
| `qualification.minArticlesAtOneMedia` | integer |  |
| `sourceCoverage` | object |  |
| `sourceCoverage.kind` | string |  |
| `sourceCoverage.collectionCoverageFrom` | string (ISO 時間) |  |
| `sourceCoverage.sourceArticleCount` | integer |  |
| `sourceCoverage.firstPublishedAt` | string (ISO 時間) \| null |  |
| `sourceCoverage.lastPublishedAt` | string (ISO 時間) \| null |  |
| `sourceCoverage.candidateTotal` | integer |  |
| `sourceCoverage.elapsedMs` | integer |  |
| `pageChecksums` | string[] |  |
| `eligibleTotal` | integer |  |
| `truncated` | boolean | 成功快照一定false；觸發安全上限回503/unavailable，不發布截斷快照 |
| `defaultPageSize` | integer |  |
| `totalPages` | integer |  |
| `checksum` | object |  |
| `checksum.algorithm` | string | sha256 |
| `checksum.serialization` | string | canonical-entry-jsonl-v1 |
| `checksum.value` | string | 完整詞池校驗碼，不是單頁校驗碼 |

<a id="api-v1-ranking-pools-snapshotId"></a>

### `GET /api/v1/ranking-pools/{snapshotId}`

**讀取不可變時間窗詞池的完整分頁**

所有頁綁同一snapshot/window/basis。cursor為opaque，跨快照409、錯誤400、過期409、不存在404。limit1..5000，gzip。checksum為依rank逐筆canonical JSON加\n的UTF-8 SHA256；property順序tag,tagId,rank,score,articleCount,mediaCount,media，media keys按UTF-8字節排序，最後一筆仍有換行，空池校驗空字串。完整掃到nextCursor=null再驗總數與checksum。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `snapshotId` | 路徑 | string | 快照SHA256 ID，例：`0000000000000000000000000000000000000000000000000000000000000000` |
| `cursor` | query | string | 上一頁nextCursor |
| `limit` | query | integer | 每頁筆數，1–5000，預設 `500`，例：`500` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/ranking-pools/0000000000000000000000000000000000000000000000000000000000000000'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `snapshotId` | string |  |
| `schemaVersion` | string |  |
| `policyVersion` | string |  |
| `available` | boolean |  |
| `incompleteReason` | string \| null |  |
| `window` | object |  |
| `window.since` | string (ISO 時間) |  |
| `window.until` | string (ISO 時間) |  |
| `window.basis` | string | published_at |
| `window.timezone` | string | UTC |
| `category` | string |  |
| `order` | string | 目前僅支援 score |
| `gate` | string |  |
| `computedAt` | string (ISO 時間) |  |
| `asOf` | string (ISO 時間) | 唯讀一致性資料快照開始時間 |
| `expiresAt` | string (ISO 時間) | 24 小時後過期，讀取回409 |
| `basis` | object |  |
| `basis.id` | string | 固定媒體名單版本 |
| `basis.media` | string[] |  |
| `basis.coverageFrom` | string (ISO 時間) | 所有基準來源開始收錄後的第一個完整小時 |
| `basis.validFrom` | string (ISO 時間) | 收錄開始後滿 24 小時；更早的移動平均及分數為 null |
| `upstreamVocabularyId` | string \| null | 此資料直接來自文章標籤，未依詞庫快照截斷 |
| `noiseFilterVersion` | string | noise/media-tag/qualification 原始碼指紋 |
| `qualification` | object |  |
| `qualification.gate` | string |  |
| `qualification.distinctArticles` | boolean |  |
| `qualification.minTwiceMedia` | integer |  |
| `qualification.minMedia` | integer |  |
| `qualification.minArticlesAtOneMedia` | integer |  |
| `sourceCoverage` | object |  |
| `sourceCoverage.kind` | string |  |
| `sourceCoverage.collectionCoverageFrom` | string (ISO 時間) |  |
| `sourceCoverage.sourceArticleCount` | integer |  |
| `sourceCoverage.firstPublishedAt` | string (ISO 時間) \| null |  |
| `sourceCoverage.lastPublishedAt` | string (ISO 時間) \| null |  |
| `sourceCoverage.candidateTotal` | integer |  |
| `sourceCoverage.elapsedMs` | integer |  |
| `pageChecksums` | string[] |  |
| `eligibleTotal` | integer |  |
| `truncated` | boolean | 成功快照一定false；觸發安全上限回503/unavailable，不發布截斷快照 |
| `defaultPageSize` | integer |  |
| `totalPages` | integer |  |
| `checksum` | object |  |
| `checksum.algorithm` | string | sha256 |
| `checksum.serialization` | string | canonical-entry-jsonl-v1 |
| `checksum.value` | string | 完整詞池校驗碼，不是單頁校驗碼 |
| `offset` | integer |  |
| `limit` | integer |  |
| `entries` | object[] |  |
| `entries[].tag` | string | 原始完整 Unicode 標籤，不做別名猜測或子字串比對 |
| `entries[].tagId` | string | 原標籤 UTF-8 SHA256 |
| `entries[].rank` | integer | 完整合格詞池內名次 |
| `entries[].score` | number | 沿用各媒體 2×(1−0.5^篇數) 加總 |
| `entries[].articleCount` | integer | 不同文章數；同篇重複標籤只計一次 |
| `entries[].mediaCount` | integer | 不同媒體數 |
| `entries[].media` | {鍵: integer} |  |
| `nextCursor` | string \| null |  |

<a id="api-v1-ranking"></a>

### `GET /api/v1/ranking`

**標籤排行（每 10 分鐘更新）**

過去 24 小時各媒體文章標籤的排行，每 10 分鐘重算一次、以整點小時存快照。`order=burst`（預設）依爆發力、`order=score` 依正規化分數、`order=growth` 只列升溫量大於零的詞並依升溫量排序。`gate=early`／`broad` 篩跨媒體門檻，先篩選再取 limit；growth 預設 early，其他預設 all。只涵蓋目前保存的排行候選詞。`signals=1` 加入近期首次收錄與相似稿比對證據；`at` 可取過去某個時間點的快照，證據不使用快照以後的收錄或比對結果。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `category` | query | string | 排行分類，見 /api/v1/categories，預設 `all`，例：`news` |
| `order` | query | "burst" \| "score" \| "growth" | 排序：burst 爆發力／score 分數／growth 升溫量，預設 `burst`，例：`growth` |
| `gate` | query | "all" \| "early" \| "broad" | 跨媒體門檻：all 不限／early 至少 2 家各 2 篇／broad 至少 3 家、2 家各 2 篇、1 家 3 篇；growth 預設 early，其他預設 all，例：`early` |
| `limit` | query | integer | 筆數，1–500，預設 `50`，例：`20` |
| `at` | query | string (ISO 時間) | 取這個時間（ISO 8601）以前最新的快照，例：`2026-09-30T12:00:00+08:00` |
| `trend` | query | "0" \| "1" | 1 表示附上每小時篇數與 24 小時移動平均；截至快照計算時間前的最後完整小時，例：`1` |
| `related` | query | "0" \| "1" | 1 表示附上每個標籤最常一起出現的標籤，例：`1` |
| `signals` | query | "0" \| "1" | 1 表示附上近期首次收錄與相似稿比對證據，例：`1` |
| `ranks` | query | "0" \| "1" | 1 表示附上每個標籤最近 24 小時的爆發力名次（由每小時快照重算，只在 order=burst 時提供），例：`1` |
| `archive` | query | "0" \| "1" | 1 表示附上首次出現、全部歷史的單日高峰，以及這個分類的上榜紀錄，例：`1` |
| `sort` | query | "first" \| "peak" | first 依首次出現、peak 依單日高峰日期，在全部符合條件的詞中排序後再取 limit；尚未算出的詞排最後。position 仍是依 order 的名次 |
| `dir` | query | "asc" \| "desc" | sort 的方向，預設 desc（新的在前） |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/ranking?category=news&limit=20'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `snapshot` | object |  |
| `snapshot.id` | integer |  |
| `snapshot.category` | string |  |
| `snapshot.hourStart` | string (ISO 時間) | 快照所屬小時（UTC） |
| `snapshot.computedAt` | string (ISO 時間) | 計算時間 |
| `snapshot.weight` | number | 固定基準名單的媒體數 |
| `snapshot.basis` | object |  |
| `snapshot.basis.id` | string | 固定媒體名單版本 |
| `snapshot.basis.media` | string[] |  |
| `snapshot.basis.coverageFrom` | string (ISO 時間) | 所有基準來源開始收錄後的第一個完整小時 |
| `snapshot.basis.validFrom` | string (ISO 時間) | 收錄開始後滿 24 小時；更早的移動平均及分數為 null |
| `snapshot.available` | boolean | 是否已滿足基準的 24 小時收錄範圍 |
| `snapshot.articleCount` | integer \| null | 視窗內基準媒體文章數；舊快照無法完整重建時為 null |
| `snapshot.mediaCount` | integer \| null | 視窗內基準媒體中有發文的家數；舊快照為 null |
| `snapshot.historyAvailable` | integer[] | 有歷史快照可比較的小時數 |
| `order` | "burst" \| "score" \| "growth" |  |
| `gate` | "all" \| "early" \| "broad" |  |
| `matchedCount` | integer | 目前保存的候選詞中符合排序與門檻條件的總數，尚未套用 limit |
| `unknownGrowthCount` | integer | 符合媒體門檻、但升溫量因歷史不足而未知的候選詞數 |
| `entries` | object[] |  |
| `entries[].rank` | integer | 依原始分數的名次 |
| `entries[].position` | integer | 在本次回應排序中的位置（從 1 起） |
| `entries[].tag` | string | 標籤 |
| `entries[].score` | number | 原始分數：每篇文章 +1，同一媒體的第 2、3… 篇遞減為 0.5、0.25… |
| `entries[].count` | integer | 過去 24 小時帶這個標籤的文章數 |
| `entries[].media` | {鍵: integer} | 各媒體的文章數 |
| `entries[].normalized` | number | 原始分數 ÷ 固定基準媒體數 × 50 |
| `entries[].burst` | number \| null | 爆發力：與同一基準 3/6/12/24/48 小時前分數比較的加權差；不在截斷舊榜上的詞以該榜最低保存分數為上限估算（只會低估），缺少快照或基準不相容為 null |
| `entries[].history` | {鍵: number \| null} | N 小時前的正規化分數（鍵為 3、6、12、24、48；沒有可比較資料，或只知道不超過截斷舊榜最低分時為 null） |
| `entries[].rank24h` | integer \| null | 24 小時前依原始分數的名次；沒有可比較快照、基準不同或當時不在榜上為 null |
| `entries[].new` | boolean | 24 小時前的完整快照中沒有這個標籤 |
| `entries[].signals` | object |  |
| `entries[].signals.growth` | number \| null | 升溫量＝爆發力－正規化分數；缺少任一步歷史時為 null |
| `entries[].signals.early` | boolean | 至少 2 家媒體各有 2 篇以上 |
| `entries[].signals.broad` | boolean | 至少 3 家媒體、2 家各有 2 篇以上、1 家有 3 篇以上 |
| `entries[].signals.earlyJump` | boolean \| null | 24 小時前未達早期線索門檻、現在達標；無法確認歷史時為 null |
| `entries[].signals.broadJump` | boolean \| null | 24 小時前未達多家跟進門檻、現在達標；無法確認歷史時為 null |
| `entries[].firstCollection` | object \| null | signals=1 時回傳：近期首次見到的標籤收錄紀錄；已有舊報導或無法確認時為 null |
| `entries[].firstCollection.at` | string (ISO 時間) | 帶此標籤的現存文章紀錄最早收錄時間；不限分類、包含歷史匯入，不代表網路首次出現或精確取得標籤的時間 |
| `entries[].firstCollection.firstPublishedAt` | string (ISO 時間) | 現存已收錄報導的最早刊登時間 |
| `entries[].firstCollection.recent` | boolean | 收錄時間與最早刊登時間都在快照以前 24 小時內；補收舊報導不標成新題 |
| `entries[].drafts` | object | signals=1 時回傳：快照以前已完成的相似稿比對覆蓋 |
| `entries[].drafts.articles` | integer | 同一視窗與基準媒體中、帶此標籤且已收錄的文章數 |
| `entries[].drafts.analyzed` | integer | 截至快照時間已完成相似度比對的篇數 |
| `entries[].drafts.similarArticles` | integer | 具有同標籤、同視窗、同基準媒體高度相似配對的去重篇數 |
| `entries[].drafts.groups` | integer | 高度相似配對連通群數；不推定獨立稿源、轉載或抄襲 |
| `entries[].drafts.threshold` | number | 內文相似度門檻，目前為 0.85 |
| `entries[].archive` | object \| null | archive=1 時回傳：首次出現與全部歷史的單日高峰；尚未計算為 null |
| `entries[].archive.firstAt` | string (ISO 時間) | 現存收錄中第一篇帶這個標籤的報導刊登時間（全部媒體、含歷史匯入；標籤字串完全相同才算） |
| `entries[].archive.peakDay` | string \| null | 全部歷史中帶這個標籤的報導最多的一天（台北日期 YYYY-MM-DD；同篇數取較早的一天，今天未過完也算）；尚未逐日計算為 null |
| `entries[].archive.peakCount` | integer \| null | 那一天的報導篇數 |
| `entries[].archive.computedAt` | string (ISO 時間) \| null | 最近一次逐日重算全部歷史的時間；之間每小時只補算最近兩天 |
| `entries[].charted` | object \| null | archive=1 時回傳：這個分類 2026-09-28 起的上榜紀錄；未曾上榜為 null |
| `entries[].charted.firstHour` | string (ISO 時間) | 首次達到上榜門檻的小時（2026-09-28 起才有紀錄） |
| `entries[].charted.maxHour` | string (ISO 時間) | 24 小時篇數最多的上榜小時 |
| `entries[].charted.maxCount` | integer | 該小時往前 24 小時的篇數 |
| `entries[].related` | object[] | related=1 時回傳：同一視窗、同一基準媒體中最常與這個標籤同時出現的標籤，最多 5 個，依共同文章數排序 |
| `entries[].related[].tag` | string | 一起出現的標籤 |
| `entries[].related[].count` | integer | 視窗內同時帶兩個標籤的文章數 |
| `entries[].related[].share` | number | 佔這個標籤文章數的比例（0–1） |
| `entries[].trend` | object[] | trend=1 時回傳 49 個等距小時點，涵蓋 48 小時變化 |
| `entries[].trend[].t` | string (ISO 時間) |  |
| `entries[].trend[].hourlyCount` | integer \| null | 該完整小時收錄篇數 |
| `entries[].trend[].average24h` | number \| null | 當小時及前 23 小時篇數總和 ÷ 24（篇／小時）；歷史不足為 null |
| `entries[].trend[].score` | number \| null | 固定基準 24 小時分數 |
| `entries[].trend[].count` | integer \| null | 固定基準 24 小時累計篇數 |
| `entries[].rankTrail` | object[] | ranks=1 且 order=burst 時回傳：最近 24 個整點快照的爆發力名次，舊到新，最後一點即目前快照 |
| `entries[].rankTrail[].t` | string (ISO 時間) | 快照所屬小時（UTC） |
| `entries[].rankTrail[].position` | integer \| null | 該小時依爆發力排序的名次；沒有快照、不在榜上或當時爆發力無法比較為 null |

錯誤：`400` `at` 格式錯誤、`limit` 不是 1 到 500 的整數，或 order／gate 不支援；`404` 未知分類，或該時間以前沒有快照。

## 文章搜尋

<a id="api-v1-similarity"></a>

### `GET /api/v1/similarity`

**內文相似與明確引用關係**

讀取全量相似度索引：每篇可用內文都與前後 7 天內其他媒體的全部文章比對，配對永久保存，每 10 分鐘更新；排除「內容」聯播來源。index 揭露期間內的比對篇數與尚待比對篇數。相似連線只使用直接比對，依同署名、明示來源與刊登先後分開彙整；citation 由刊登媒體指向明確提及來源，並不保證最初作者。文章證據另由 /api/v1/similarity/evidence 分頁取得。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `hours` | query | integer | 回溯小時；與 from／to 擇一，1–168，預設 `48` |
| `from` | query | string | 起始台北日期 YYYY-MM-DD（與 to 一起使用，最多 31 天） |
| `to` | query | string | 結束台北日期 YYYY-MM-DD（含） |
| `threshold` | query | number | 最低 Dice 相似度，0.5–1，預設 `0.65` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/similarity'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `generatedAt` | string (ISO 時間) |  |
| `hours` | integer \| null | 回溯小時；以日期區間查詢時為 null |
| `days` | object \| null | 日期區間；以小時查詢時為 null |
| `days.from` | string | 台北日期 YYYY-MM-DD |
| `days.to` | string | 台北日期 YYYY-MM-DD（含） |
| `from` | string (ISO 時間) | 期間起點 |
| `to` | string (ISO 時間) | 期間終點 |
| `threshold` | number |  |
| `method` | string |  |
| `coverage` | object[] |  |
| `coverage[].media` | string |  |
| `coverage[].name` | string |  |
| `coverage[].total` | integer |  |
| `coverage[].fetched` | integer |  |
| `coverage[].usable` | integer |  |
| `coverage[].indexed` | integer | 可用內文中已由相似度索引比對的篇數 |
| `coverage[].withAuthors` | integer |  |
| `coverage[].missing` | integer |  |
| `coverage[].pending` | integer |  |
| `coverage[].enabled` | boolean |  |
| `coverage[].excludedFromStatistics` | boolean |  |
| `index` | object | 全量索引的涵蓋：沒有抽樣或篇數上限 |
| `index.available` | integer | 期間內可用內文篇數（不含「內容」聯播來源） |
| `index.analyzed` | integer | 期間內已比對、內文夠長可比對的篇數 |
| `index.pending` | integer | 等待下一次索引的可用內文篇數 |
| `index.pairs` | integer | 門檻以上、兩篇都在期間內的相似配對數 |
| `index.groups` | integer | 同題報導組數（相似配對的連通群組） |
| `index.citations` | integer | 明示引用則數 |
| `index.windowDays` | integer | 每篇與前後幾天內的他家文章比對 |
| `nodes` | object[] |  |
| `nodes[].id` | string |  |
| `nodes[].name` | string |  |
| `nodes[].country` | string |  |
| `nodes[].countryCode` | string |  |
| `nodes[].articles` | integer | 期間內已比對篇數 |
| `nodes[].external` | boolean | 只被引用、沒有收錄內文的媒體 |
| `nodes[].similar` | integer | 有直接相似配對的文章數 |
| `nodes[].sameByline` | integer | 同署名跨站、無明示來源的文章數 |
| `nodes[].attributed` | integer | 彼此引用或有共同明示來源的文章數 |
| `nodes[].unattributed` | integer | 未辨識稿源的文章數 |
| `nodes[].earliest` | integer | 未辨識稿源配對中標示刊登較早的篇數；不含同署名或時間未確認 |
| `nodes[].later` | integer | 未辨識稿源配對中標示刊登較晚的篇數；不含同署名或時間未確認 |
| `nodes[].outgoing` | integer | 引用其他媒體的篇數 |
| `nodes[].incoming` | integer | 被其他媒體引用的篇數 |
| `edges` | object[] |  |
| `edges[].source` | string |  |
| `edges[].target` | string |  |
| `edges[].kind` | "similarity" \| "citation" |  |
| `edges[].relation` | "attributed" \| "same-byline" \| "unattributed" | 視覺分類，同署名優先 |
| `edges[].directed` | boolean | 箭頭由 target 指向 source；未辨識稿源僅表示刊登先後 |
| `edges[].count` | integer |  |
| `edges[].score` | number \| null |  |
| `edges[].sameByline` | integer |  |
| `edges[].attributed` | integer |  |
| `edges[].unattributed` | integer |  |

錯誤：`400` 參數無效。

快取：小時查詢 1 分鐘；日期區間 10 分鐘。

<a id="api-v1-similarity-evidence"></a>

### `GET /api/v1/similarity/evidence`

**相似與引用證據（分頁）**

與 /api/v1/similarity 相同期間與門檻的全部證據，最新在前，每頁 20 則。origin 為直接比對的相似文章配對，不推定稿源；citation 為明示引用。可依媒體、連線、方向與關鍵字（標題、媒體、署名、相同片段）篩選，也可限定相似度範圍、署名有無、刊登時間差與同一則新聞篇數，或依相似度排序。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `hours` | query | integer | 回溯小時；與 from／to 擇一，1–168，預設 `48` |
| `from` | query | string | 起始台北日期 YYYY-MM-DD（與 to 一起使用，最多 31 天） |
| `to` | query | string | 結束台北日期 YYYY-MM-DD（含） |
| `threshold` | query | number | 最低 Dice 相似度，0.5–1，預設 `0.65` |
| `mode` | query | "all" \| "similarity" \| "citation" | 關係類型，預設 `all` |
| `node` | query | string | 只看與此媒體有關的證據 |
| `edgeRelation` | query | "attributed" \| "same-byline" \| "unattributed" | 相似連線視覺分類（同署名優先） |
| `edgeDirected` | query | "true" \| "false" | 該相似連線是否有箭頭 |
| `edgeKind` | query | "similarity" \| "citation" | 只看一條連線：類型（需同時給 source、target） |
| `source` | query | string | 連線起點媒體 |
| `target` | query | string | 連線終點媒體 |
| `direction` | query | "all" \| "outgoing" \| "incoming" | 引用：outgoing 引用他媒、incoming 被引用；相似配對無方向，忽略此參數，預設 `all` |
| `scope` | query | string | 逗號分隔的媒體；兩端都要在內 |
| `focus` | query | string | 逗號分隔的媒體；至少一端在內 |
| `relation` | query | "attributed" \| "same-byline" \| "unattributed" | 相似配對來源線索，指定時只回相似配對 |
| `q` | query | string | 關鍵字（最多 100 字元） |
| `minScore` | query | number | 直接比對相似度下限（0–1）；指定時不列明示引用，0–1 |
| `maxScore` | query | number | 直接比對相似度上限（0–1）；指定時不列明示引用，0–1 |
| `bylines` | query | "both" \| "missing" \| "none" | 署名：both 兩篇都有、missing 至少一篇沒有、none 都沒有；明示引用只看引用方 |
| `gap` | query | "same" \| "hour" \| "later" | 兩篇刊登時間差：same 1 分鐘內、hour 1 小時內、later 超過 1 小時；指定時不列明示引用 |
| `minGroup` | query | integer | 同一則新聞至少幾篇；指定時不列明示引用，2–1000 |
| `sort` | query | "latest" \| "score" | 排序：latest 最新在前、score 相似度高到低，預設 `latest` |
| `page` | query | integer | 頁碼，從 0 開始，預設 `0` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/similarity/evidence?hours=48&node=cna&mode=similarity'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `total` | integer | 符合條件的證據總數 |
| `page` | integer |  |
| `pageSize` | integer |  |
| `hiddenSources` | integer | scope 內媒體的直接比對對象在 scope 外的則數 |
| `items` | object[] |  |
| `items[].kind` | "origin" \| "citation" |  |
| `items[].key` | string |  |
| `items[].publishedAt` | string (ISO 時間) |  |
| `items[].articleId` | integer |  |
| `items[].sourceId` | integer | origin：直接比對的另一篇文章 id；不是稿源 |
| `items[].groupId` | string | origin：同題報導組 id |
| `items[].directPair` | object \| null |  |
| `items[].directPair.id` | string |  |
| `items[].directPair.relation` | object |  |
| `items[].directPair.relation.kind` | "attributed" \| "same-byline" \| "unattributed" | 分類優先序：明示来源、同署名、未辨識稿源 |
| `items[].directPair.relation.sharedAuthors` | string[] | 共同人名署名；不保證同一人 |
| `items[].directPair.relation.aCitesB` | boolean |  |
| `items[].directPair.relation.bCitesA` | boolean |  |
| `items[].directPair.relation.aCreditRole` | "來源" \| "引用" | A 對 B 的來源標示角色 |
| `items[].directPair.relation.bCreditRole` | "來源" \| "引用" | B 對 A 的來源標示角色 |
| `items[].directPair.relation.commonSources` | object[] |  |
| `items[].directPair.relation.commonSources[].media` | string |  |
| `items[].directPair.relation.commonSources[].name` | string |  |
| `items[].directPair.relation.publication` | "same" \| "a-earlier" \| "b-earlier" \| "unknown" | 標示刊登先後，與稿源無關；同一分鐘或時間未確認不計方向 |
| `items[].directPair.a` | object |  |
| `items[].directPair.a.id` | integer |  |
| `items[].directPair.a.media` | string |  |
| `items[].directPair.a.mediaTitle` | string |  |
| `items[].directPair.a.country` | string |  |
| `items[].directPair.a.countryCode` | string |  |
| `items[].directPair.a.title` | string |  |
| `items[].directPair.a.url` | string |  |
| `items[].directPair.a.publishedAt` | string (ISO 時間) |  |
| `items[].directPair.a.authors` | string[] |  |
| `items[].directPair.a.datePending` | boolean |  |
| `items[].directPair.a.bodyLength` | integer |  |
| `items[].directPair.a.attributions` | object[] |  |
| `items[].directPair.a.attributions[].media` | string |  |
| `items[].directPair.a.attributions[].name` | string |  |
| `items[].directPair.a.attributions[].country` | string |  |
| `items[].directPair.a.attributions[].countryCode` | string |  |
| `items[].directPair.a.attributions[].evidence` | string |  |
| `items[].directPair.a.attributions[].kind` | "explicit" |  |
| `items[].directPair.b` | object |  |
| `items[].directPair.b.id` | integer |  |
| `items[].directPair.b.media` | string |  |
| `items[].directPair.b.mediaTitle` | string |  |
| `items[].directPair.b.country` | string |  |
| `items[].directPair.b.countryCode` | string |  |
| `items[].directPair.b.title` | string |  |
| `items[].directPair.b.url` | string |  |
| `items[].directPair.b.publishedAt` | string (ISO 時間) |  |
| `items[].directPair.b.authors` | string[] |  |
| `items[].directPair.b.datePending` | boolean |  |
| `items[].directPair.b.bodyLength` | integer |  |
| `items[].directPair.b.attributions` | object[] |  |
| `items[].directPair.b.attributions[].media` | string |  |
| `items[].directPair.b.attributions[].name` | string |  |
| `items[].directPair.b.attributions[].country` | string |  |
| `items[].directPair.b.attributions[].countryCode` | string |  |
| `items[].directPair.b.attributions[].evidence` | string |  |
| `items[].directPair.b.attributions[].kind` | "explicit" |  |
| `items[].directPair.score` | number | 正規化內文五字片段的 Dice 相似度 |
| `items[].directPair.containment` | number | 共同片段占較短文章片段的比例 |
| `items[].directPair.sharedShingles` | integer |  |
| `items[].directPair.kind` | "identical" \| "high" |  |
| `items[].directPair.evidence` | string | 最多 100 字的連續相同片段 |
| `items[].diff` | object | origin 且有 directPair：本篇相對 sourceId 的修改 |
| `items[].diff.originalPassage` | string | 共同片段在 sourceId 文章中的原文，保留標點。限兩篇正文均在公開期內且仍符合比對結果時提供 |
| `items[].diff.title` | object[][] \| null | 完整標題，標出修改 |
| `items[].diff.body` | object \| null |  |
| `items[].diff.body.identical` | boolean | 正文除了站方固定字樣外一字未改 |
| `items[].diff.body.hunks` | object[][][] | 修改處，依閱讀順序；每處前後附少量相同文字，其餘相同段落省略 |
| `items[].diff.body.more` | integer | 未列出的修改處數 |
| `items[].diff.body.removed` | integer | 只在較早文章的字數 |
| `items[].diff.body.added` | integer | 只在本篇的字數 |
| `items[].source` | object |  |
| `items[].source.media` | string |  |
| `items[].source.name` | string |  |
| `items[].source.country` | string |  |
| `items[].source.countryCode` | string |  |
| `items[].source.evidence` | string |  |
| `items[].source.kind` | "explicit" |  |
| `articles` | {鍵: object} | 以 id 為鍵，本頁用到的文章 |
| `articles.{鍵}.id` | integer |  |
| `articles.{鍵}.media` | string |  |
| `articles.{鍵}.mediaTitle` | string |  |
| `articles.{鍵}.country` | string |  |
| `articles.{鍵}.countryCode` | string |  |
| `articles.{鍵}.title` | string |  |
| `articles.{鍵}.url` | string |  |
| `articles.{鍵}.publishedAt` | string (ISO 時間) |  |
| `articles.{鍵}.authors` | string[] |  |
| `articles.{鍵}.datePending` | boolean |  |
| `articles.{鍵}.bodyLength` | integer |  |
| `articles.{鍵}.attributions` | object[] |  |
| `articles.{鍵}.attributions[].media` | string |  |
| `articles.{鍵}.attributions[].name` | string |  |
| `articles.{鍵}.attributions[].country` | string |  |
| `articles.{鍵}.attributions[].countryCode` | string |  |
| `articles.{鍵}.attributions[].evidence` | string |  |
| `articles.{鍵}.attributions[].kind` | "explicit" |  |
| `groups` | {鍵: object} | 以 id 為鍵，本頁用到的同題報導組 |
| `groups.{鍵}.id` | string |  |
| `groups.{鍵}.sourceId` | integer \| null | 展示代表文章 id；不是稿源 |
| `groups.{鍵}.articleIds` | integer[] | 同組文章，刊登時間先後排序 |
| `groups.{鍵}.tiedFirst` | integer | 同時最早刊登的篇數 |
| `groups.{鍵}.pairCount` | integer | 同組相似配對總數 |
| `groups.{鍵}.pairs` | object[] | 分數最高的最多 100 組 |
| `groups.{鍵}.pairs[].id` | string |  |
| `groups.{鍵}.pairs[].relation` | object |  |
| `groups.{鍵}.pairs[].relation.kind` | "attributed" \| "same-byline" \| "unattributed" | 分類優先序：明示来源、同署名、未辨識稿源 |
| `groups.{鍵}.pairs[].relation.sharedAuthors` | string[] | 共同人名署名；不保證同一人 |
| `groups.{鍵}.pairs[].relation.aCitesB` | boolean |  |
| `groups.{鍵}.pairs[].relation.bCitesA` | boolean |  |
| `groups.{鍵}.pairs[].relation.aCreditRole` | "來源" \| "引用" | A 對 B 的來源標示角色 |
| `groups.{鍵}.pairs[].relation.bCreditRole` | "來源" \| "引用" | B 對 A 的來源標示角色 |
| `groups.{鍵}.pairs[].relation.commonSources` | object[] |  |
| `groups.{鍵}.pairs[].relation.commonSources[].media` | string |  |
| `groups.{鍵}.pairs[].relation.commonSources[].name` | string |  |
| `groups.{鍵}.pairs[].relation.publication` | "same" \| "a-earlier" \| "b-earlier" \| "unknown" | 標示刊登先後，與稿源無關；同一分鐘或時間未確認不計方向 |
| `groups.{鍵}.pairs[].a` | object |  |
| `groups.{鍵}.pairs[].a.id` | integer |  |
| `groups.{鍵}.pairs[].a.media` | string |  |
| `groups.{鍵}.pairs[].a.mediaTitle` | string |  |
| `groups.{鍵}.pairs[].a.country` | string |  |
| `groups.{鍵}.pairs[].a.countryCode` | string |  |
| `groups.{鍵}.pairs[].a.title` | string |  |
| `groups.{鍵}.pairs[].a.url` | string |  |
| `groups.{鍵}.pairs[].a.publishedAt` | string (ISO 時間) |  |
| `groups.{鍵}.pairs[].a.authors` | string[] |  |
| `groups.{鍵}.pairs[].a.datePending` | boolean |  |
| `groups.{鍵}.pairs[].a.bodyLength` | integer |  |
| `groups.{鍵}.pairs[].a.attributions` | object[] |  |
| `groups.{鍵}.pairs[].a.attributions[].media` | string |  |
| `groups.{鍵}.pairs[].a.attributions[].name` | string |  |
| `groups.{鍵}.pairs[].a.attributions[].country` | string |  |
| `groups.{鍵}.pairs[].a.attributions[].countryCode` | string |  |
| `groups.{鍵}.pairs[].a.attributions[].evidence` | string |  |
| `groups.{鍵}.pairs[].a.attributions[].kind` | "explicit" |  |
| `groups.{鍵}.pairs[].b` | object |  |
| `groups.{鍵}.pairs[].b.id` | integer |  |
| `groups.{鍵}.pairs[].b.media` | string |  |
| `groups.{鍵}.pairs[].b.mediaTitle` | string |  |
| `groups.{鍵}.pairs[].b.country` | string |  |
| `groups.{鍵}.pairs[].b.countryCode` | string |  |
| `groups.{鍵}.pairs[].b.title` | string |  |
| `groups.{鍵}.pairs[].b.url` | string |  |
| `groups.{鍵}.pairs[].b.publishedAt` | string (ISO 時間) |  |
| `groups.{鍵}.pairs[].b.authors` | string[] |  |
| `groups.{鍵}.pairs[].b.datePending` | boolean |  |
| `groups.{鍵}.pairs[].b.bodyLength` | integer |  |
| `groups.{鍵}.pairs[].b.attributions` | object[] |  |
| `groups.{鍵}.pairs[].b.attributions[].media` | string |  |
| `groups.{鍵}.pairs[].b.attributions[].name` | string |  |
| `groups.{鍵}.pairs[].b.attributions[].country` | string |  |
| `groups.{鍵}.pairs[].b.attributions[].countryCode` | string |  |
| `groups.{鍵}.pairs[].b.attributions[].evidence` | string |  |
| `groups.{鍵}.pairs[].b.attributions[].kind` | "explicit" |  |
| `groups.{鍵}.pairs[].score` | number | 正規化內文五字片段的 Dice 相似度 |
| `groups.{鍵}.pairs[].containment` | number | 共同片段占較短文章片段的比例 |
| `groups.{鍵}.pairs[].sharedShingles` | integer |  |
| `groups.{鍵}.pairs[].kind` | "identical" \| "high" |  |
| `groups.{鍵}.pairs[].evidence` | string | 最多 100 字的連續相同片段 |

錯誤：`400` 參數無效。

快取：小時查詢 1 分鐘；日期區間 10 分鐘。

<a id="api-v1-similarity-daily"></a>

### `GET /api/v1/similarity/daily`

**每日相似配對與引用統計**

每日已比對篇數、相似配對、內文相同與明示引用，並分列各媒體。資料自 2026 年 9 月開始累積並永久保存。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `from` | query | string | 起始台北日期 YYYY-MM-DD；預設 to 前 29 天 |
| `to` | query | string | 結束台北日期（含）；預設今天 |
| `threshold` | query | number | 最低 Dice 相似度，0.5–1，預設 `0.65` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/similarity/daily'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `from` | string |  |
| `to` | string |  |
| `threshold` | number |  |
| `days` | string[] | 台北日期 |
| `totals` | object |  |
| `totals.articles` | integer[] | 每日已比對篇數 |
| `totals.pairs` | integer[] | 每日相似配對數（以較晚刊登者的日期計） |
| `totals.identical` | integer[] | 其中內文相同 |
| `totals.citations` | integer[] | 每日明示引用則數 |
| `media` | object[] | 各陣列與 days 一一對應 |
| `media[].media` | string |  |
| `media[].name` | string |  |
| `media[].articles` | integer[] |  |
| `media[].pairs` | integer[] | 一端為此媒體的配對數 |
| `media[].sameByline` | integer[] | 同署名跨站、無明示來源的文章數 |
| `media[].attributed` | integer[] | 已註明來源的文章數 |
| `media[].unattributed` | integer[] | 未辨識稿源的文章數 |
| `media[].copied` | integer[] | 較早刊登：此媒體先刊出、之後有他媒刊出相似內容的篇數（文章去重，以自身刊登日計；排除同署名、有明示來源、同一分鐘與未確認時間） |
| `media[].copying` | integer[] | 較晚刊登：此媒體刊出時已有他媒相似文章的篇數（文章去重，以自身刊登日計；排除同署名、有明示來源、同一分鐘與未確認時間） |
| `media[].citing` | integer[] | 此媒體引用他媒的則數 |
| `media[].cited` | integer[] | 他媒引用此媒體的則數 |

錯誤：`400` 參數無效（最多 366 天）。

快取：含今天 5 分鐘；過去日期 1 小時。

<a id="api-v1-articles-id-similarity"></a>

### `GET /api/v1/articles/{id}/similarity`

**單篇文章的他站相似報導**

索引為這篇保存的全部相似配對：與前後 7 天內其他媒體文章比對的結果，刊登多久之後仍可查詢。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `id` | 路徑 | integer | 文章 id，例：`1` |
| `threshold` | query | number | 最低 Dice 相似度，0.5–1，預設 `0.65` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/articles/1/similarity'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `articleId` | integer |  |
| `threshold` | number |  |
| `indexedAt` | string (ISO 時間) \| null | 索引比對時間；null 表示等待中 |
| `chars` | integer \| null | 正規化內文長度；null 表示內文太短或不可比對 |
| `windowDays` | integer |  |
| `matches` | object[] | 相似度高者在前 |
| `matches[].article` | object |  |
| `matches[].article.id` | integer |  |
| `matches[].article.media` | string |  |
| `matches[].article.mediaTitle` | string |  |
| `matches[].article.country` | string |  |
| `matches[].article.countryCode` | string |  |
| `matches[].article.title` | string |  |
| `matches[].article.url` | string |  |
| `matches[].article.publishedAt` | string (ISO 時間) |  |
| `matches[].article.authors` | string[] |  |
| `matches[].article.datePending` | boolean |  |
| `matches[].article.bodyLength` | integer |  |
| `matches[].article.attributions` | object[] |  |
| `matches[].article.attributions[].media` | string |  |
| `matches[].article.attributions[].name` | string |  |
| `matches[].article.attributions[].country` | string |  |
| `matches[].article.attributions[].countryCode` | string |  |
| `matches[].article.attributions[].evidence` | string |  |
| `matches[].article.attributions[].kind` | "explicit" |  |
| `matches[].relation` | object |  |
| `matches[].relation.kind` | "attributed" \| "same-byline" \| "unattributed" | 分類優先序：明示来源、同署名、未辨識稿源 |
| `matches[].relation.sharedAuthors` | string[] | 共同人名署名；不保證同一人 |
| `matches[].relation.aCitesB` | boolean |  |
| `matches[].relation.bCitesA` | boolean |  |
| `matches[].relation.aCreditRole` | "來源" \| "引用" | A 對 B 的來源標示角色 |
| `matches[].relation.bCreditRole` | "來源" \| "引用" | B 對 A 的來源標示角色 |
| `matches[].relation.commonSources` | object[] |  |
| `matches[].relation.commonSources[].media` | string |  |
| `matches[].relation.commonSources[].name` | string |  |
| `matches[].relation.publication` | "same" \| "a-earlier" \| "b-earlier" \| "unknown" | 標示刊登先後，與稿源無關；同一分鐘或時間未確認不計方向 |
| `matches[].score` | number |  |
| `matches[].containment` | number |  |
| `matches[].kind` | "identical" \| "high" |  |
| `matches[].evidence` | string | 最多 100 字的連續相同片段 |

錯誤：`400` 參數無效；`404` 文章不存在。

快取：5 分鐘。

<a id="api-v1-articles-id-related"></a>

### `GET /api/v1/articles/{id}/related`

**延伸閱讀：同題的其他報導、關鍵字與事件**

刊登前後 3 天內與本篇共用標籤的報導，依標籤稀有度（IDF）與標題相近程度排序：共用 3 個以上標籤即列入；只共用 1–2 個時需標題也相近。標題幾乎相同的轉載只列一篇；內文相似的文章另見 /api/v1/articles/{id}/similarity，這裡不重複。事件依主要標籤重疊判斷，單一常見標籤（如選舉）不足以歸入。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `id` | 路徑 | integer | 文章 id，例：`1` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/articles/1/related'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `articleId` | integer |  |
| `windowDays` | integer | 只找刊登時間前後幾天內的報導 |
| `tags` | object[] | 本篇的關鍵字 |
| `tags[].tag` | string |  |
| `tags[].articles` | integer | 期間內用到此標籤的篇數 |
| `tags[].media` | integer | 期間內用到此標籤的媒體數 |
| `events` | object[] | 主要標籤與本篇重疊的事件，最多 3 個 |
| `events[].id` | integer | 事件 thread id，網頁在 /eve/{id}/ |
| `events[].title` | string | 事件代表標題 |
| `events[].firstTime` | string (ISO 時間) |  |
| `events[].lastTime` | string (ISO 時間) |  |
| `events[].majorTags` | string[] | 事件串的主要標籤，各頁都用這一組稱呼事件 |
| `events[].sharedTags` | string[] | 其中本篇也有的標籤 |
| `otherMedia` | object[] | 其他媒體的相關報導，最多 8 篇、每家最多 2 篇 |
| `otherMedia[].id` | integer |  |
| `otherMedia[].url` | string | 原站文章網址 |
| `otherMedia[].media` | string |  |
| `otherMedia[].mediaTitle` | string |  |
| `otherMedia[].title` | string |  |
| `otherMedia[].image` | string \| null |  |
| `otherMedia[].publishedAt` | string (ISO 時間) |  |
| `otherMedia[].sharedTags` | string[] | 共同標籤，較少見的在前 |
| `sameMedia` | object[] | 同一媒體的相關報導，最多 5 篇 |
| `sameMedia[].id` | integer |  |
| `sameMedia[].url` | string | 原站文章網址 |
| `sameMedia[].media` | string |  |
| `sameMedia[].mediaTitle` | string |  |
| `sameMedia[].title` | string |  |
| `sameMedia[].image` | string \| null |  |
| `sameMedia[].publishedAt` | string (ISO 時間) |  |
| `sameMedia[].sharedTags` | string[] | 共同標籤，較少見的在前 |

錯誤：`400` 文章 id 無效；`404` 文章不存在。

快取：5 分鐘。

<a id="api-v1-articles-id-content"></a>

### `GET /api/v1/articles/{id}/content`

**單篇內文（刊登 7 天內）**

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `id` | 路徑 | integer | 文章 id，例：`1` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/articles/1/content'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `article` | object |  |
| `article.id` | integer |  |
| `article.media` | string |  |
| `article.mediaTitle` | string |  |
| `article.title` | string |  |
| `article.url` | string |  |
| `article.image` | string \| null |  |
| `article.publishedAt` | string (ISO 時間) | 排序用時間；若另有 publishedDate，刊期只有日精度，不代表確知時分 |
| `article.publishedDate` | string | 經官方證據核實的日期；原站未公開發刊時分 |
| `article.publishedDatePrecision` | "day" |  |
| `article.tags` | string[] |  |
| `article.description` | string \| null |  |
| `article.summary` | string \| null | 媒體提供的獨立摘要；無摘要時為 null，不從正文自動生成 |
| `article.summarySource` | string \| null | 摘要依據：article:selector、jsonld:abstract、meta:summary、meta:description、meta:og:description、feed:description 或 feed:summary |
| `article.authors` | string[] |  |
| `article.publisher` | object |  |
| `article.publisher.media` | string |  |
| `article.publisher.name` | string |  |
| `article.publisher.country` | string |  |
| `article.publisher.countryCode` | string |  |
| `article.discoverySources` | object[] |  |
| `article.discoverySources[].media` | string | 文章發現來源代碼，非刊登媒體 |
| `article.discoverySources[].title` | string | 發現來源名稱 |
| `article.discoverySources[].url` | string | 實際發現文章的公開頁面網址 |
| `article.discoverySources[].discoveredAt` | string (ISO 時間) | 首次經此來源發現文章的時間，不取代刊登時間 |
| `article.collections` | object[] | 單篇內文回傳原站清單中實際收錄此文章的議題與專題，不限日期；self 為 true 的專題即此文章本身 |
| `article.collections[].id` | string |  |
| `article.collections[].media` | string |  |
| `article.collections[].title` | string |  |
| `article.collections[].kind` | "topic" \| "feature" |  |
| `article.collections[].self` | boolean | 此文章就是該專題頁本身 |
| `content` | object |  |
| `content.status` | "ok" \| "short" \| "missing" \| "blocked" \| "error" \| "not_fetched" \| "expired" |  |
| `content.body` | string \| null | 刊登 7 天內已抓取的文字；之後為 null。不保證原站目前仍存在 |
| `content.chars` | integer |  |
| `content.source` | string \| null | 擷取方式 |
| `content.fetchedAt` | string (ISO 時間) \| null |  |
| `content.expiresAt` | string (ISO 時間) \| null | 站內提供正文的期限：刊登後 7 天。之後 body 為 null、chars 為 0、status 為 expired。未取得正文時為 null |
| `content.attributions` | object[] |  |
| `content.attributions[].media` | string |  |
| `content.attributions[].name` | string |  |
| `content.attributions[].country` | string |  |
| `content.attributions[].countryCode` | string |  |
| `content.attributions[].evidence` | string |  |
| `content.attributions[].kind` | "explicit" |  |

錯誤：`400` 文章 id 無效；`404` 文章不存在。

快取：1 分鐘。

<a id="api-v1-articles"></a>

### `GET /api/v1/articles`

**文章搜尋**

依時間窗、關鍵字（標題、摘要或標籤）、媒體、分類、政治傾向、標籤篩選所有爬到的文章，新到舊排序。關鍵字只比對標題、摘要與標籤，不搜尋內文（站內正文只保留刊登後 7 天）。給 `facets=1` 會另外回傳整個查詢（不限本頁）依媒體與政治傾向的篇數。時間窗預設為過去 24 小時，最長 31 天。還有下一頁時 `nextCursor` 不為 null，把它原樣放進 `cursor` 參數（其他參數不變）取下一頁。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `q` | query | string | 標題或摘要包含這段文字，或文章帶有完全相同的標籤（最多 60 字），例：`颱風` |
| `credit` | query | string | 原文署名包含這段文字，最多 120 字 |
| `source` | query | string | 明示引用的來源代碼，例如 cna、reuters |
| `section` | query | string | 原站分類完整名稱（完全相符） |
| `media` | query | string | 媒體代碼，逗號分隔（最多 50 個），例：`cna,pts` |
| `category` | query | string | 排行分類（例如 news、blue、green），與 media 同時給則取交集，例：`green` |
| `camp` | query | "blue" \| "green" \| "other" | 政治傾向：blue、green 或 other（不在藍綠名單的媒體），例：`blue` |
| `tag` | query | string | 文章帶有這個標籤（完全相符），例：`賴清德` |
| `since` | query | string | 起始時間（含）：ISO 8601，或 YYYY-MM-DD 表示台北時間當天 0 點，例：`2026-09-30` |
| `until` | query | string | 結束時間（不含），格式同 since；預設現在，例：`2026-10-01` |
| `hours` | query | number | 沒給 since 時，從 until 往前幾小時，預設 `24`，例：`72` |
| `limit` | query | integer | 每頁筆數，1–200，預設 `50`，例：`20` |
| `cursor` | query | string | 上一頁回應的 nextCursor |
| `facets` | query | "0" \| "1" | 1 表示回傳 facets（整個查詢的總數、各政治傾向與各媒體篇數），例：`1` |
| `trend` | query | "0" \| "1" | 與 facets=1 合用，回傳各媒體逐時或逐日篇數，例：`1` |
| `settled` | query | "0" \| "1" | 1 表示略過刊登時間還沒確認的文章（datePending 為 true 的那些），facets 也一併略過，例：`1` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/articles?q=%E9%A2%B1%E9%A2%A8&hours=72&limit=20'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `query` | object |  |
| `query.q` | string \| null |  |
| `query.credit` | string \| null |  |
| `query.source` | string \| null |  |
| `query.section` | string \| null |  |
| `query.media` | string[] \| null |  |
| `query.category` | string \| null |  |
| `query.tag` | string \| null |  |
| `query.camp` | "blue" \| "green" \| "other" \| null | 政治傾向分組：blue 藍營傾向、green 綠營傾向、other 其他（依管理員維護的媒體標籤，兩者都有時算藍營） |
| `query.since` | string (ISO 時間) |  |
| `query.until` | string (ISO 時間) |  |
| `query.limit` | integer |  |
| `count` | integer | 本頁筆數 |
| `facets` | object | 只有 facets=1 時出現 |
| `facets.total` | integer | 整個查詢的篇數 |
| `facets.camps` | object | 各政治傾向篇數 |
| `facets.camps.blue` | integer |  |
| `facets.camps.green` | integer |  |
| `facets.camps.other` | integer |  |
| `facets.media` | object[] | 各媒體篇數，多到少 |
| `facets.media[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `facets.media[].count` | integer |  |
| `facets.trend` | object | 只有 trend=1 時出現，涵蓋所有結果，不受分頁影響 |
| `facets.trend.since` | string (ISO 時間) | 查詢起點（含） |
| `facets.trend.until` | string (ISO 時間) | 查詢終點（不含） |
| `facets.trend.unit` | "hour" \| "day" | 72 小時內逐時，較長逐日 |
| `facets.trend.outlets` | object[] |  |
| `facets.trend.outlets[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `facets.trend.outlets[].camp` | "blue" \| "green" \| "other" | 政治傾向分組：blue 藍營傾向、green 綠營傾向、other 其他（依管理員維護的媒體標籤，兩者都有時算藍營） |
| `facets.trend.outlets[].counts` | integer[] | 台北時間從起點所在的小時或日期開始，依序列出符合篇數，首尾只計查詢範圍內，沒有符合文章補零 |
| `nextCursor` | string \| null | 下一頁的 cursor；沒有下一頁為 null |
| `articles` | object[] |  |
| `articles[].id` | integer |  |
| `articles[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `articles[].mediaTitle` | string | 媒體名稱 |
| `articles[].camp` | "blue" \| "green" \| "other" | 政治傾向分組：blue 藍營傾向、green 綠營傾向、other 其他（依管理員維護的媒體標籤，兩者都有時算藍營） |
| `articles[].title` | string |  |
| `articles[].description` | string \| null | 媒體提供的 description |
| `articles[].summary` | string \| null | 媒體摘要；未取得時為 null |
| `articles[].summarySource` | string \| null | 摘要取自原文摘要區、JSON-LD abstract、meta 或 feed；與 description 來源明確區分 |
| `articles[].url` | string |  |
| `articles[].image` | string \| null |  |
| `articles[].publishedAt` | string (ISO 時間) | 發布時間（UTC） |
| `articles[].datePending` | boolean | true 表示來源沒有提供發布時間、內文尚未抓取，publishedAt 暫為首次看到的時間 |
| `articles[].section` | string \| null | 媒體自己的分類／欄目 |
| `articles[].tags` | string[] |  |

錯誤：`400` 參數錯誤（未知媒體、分類或政治傾向、時間格式、時間窗超過上限、cursor 無效）。

<a id="api-v1-liveboard"></a>

### `GET /api/v1/liveboard`

**即時看板輪詢：新文章、相似報導組與發稿量**

給 /liveboard/ 這類常駐畫面輪詢。不帶參數時回最近 3 小時內收錄的 40 篇本站爬取文章與最近的相似報導組；之後把回應的 cursor 原樣帶回，只取新收錄的文章（依收錄順序，不是發布時間，晚抓到的也不會漏）與新算出的相似報導組。相似報導組是 3 小時內算出的正文相似配對連起來的一群文章，最早發布者為 lead，其餘依是否直接相似、相似度排序。stats 為依發布時間的各陣營發稿量。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `after` | query | integer | 上次回應的 cursor.after（文章 id），例：`23198458` |
| `pairsAfter` | query | string (ISO 時間) | 上次回應的 cursor.pairsAfter |
| `readAfter` | query | string (ISO 時間) | 上次回應的 cursor.readAfter |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/liveboard'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `generatedAt` | string (ISO 時間) |  |
| `cursor` | object | 下次輪詢原樣帶回 |
| `cursor.after` | integer \| null |  |
| `cursor.pairsAfter` | string (ISO 時間) \| null |  |
| `cursor.readAfter` | string (ISO 時間) \| null |  |
| `articles` | object[] | 新收錄文章，新的在前，最多 40 篇 |
| `articles[].id` | integer |  |
| `articles[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `articles[].mediaTitle` | string |  |
| `articles[].camp` | "blue" \| "green" \| "other" | 政治傾向分組：blue 藍營傾向、green 綠營傾向、other 其他（依管理員維護的媒體標籤，兩者都有時算藍營） |
| `articles[].title` | string |  |
| `articles[].url` | string |  |
| `articles[].image` | string \| null |  |
| `articles[].publishedAt` | string (ISO 時間) |  |
| `articles[].datePending` | boolean | 發布時間仍只是首次看到的時間 |
| `articles[].tags` | string[] | 前 8 個標籤 |
| `articles[].authors` | string[] | 原始作者署名（包含具名作者與機構） |
| `articles[].attributions` | object[] | 原文明示的內容提供者或引用媒體及證據 |
| `articles[].attributions[].media` | string |  |
| `articles[].attributions[].name` | string |  |
| `articles[].attributions[].country` | string |  |
| `articles[].attributions[].countryCode` | string |  |
| `articles[].attributions[].evidence` | string |  |
| `articles[].attributions[].kind` | "explicit" |  |
| `articles[].text` | string \| null | 內文開頭（新文章 600 字、相似報導組的 lead 與前 3 篇同組文章 1500 字），沒有內文時為摘要 |
| `stories` | object[] | 新算出的相似報導組，最多 12 組 |
| `stories[].key` | string | lead 文章 id |
| `stories[].computedAt` | string (ISO 時間) | 組內最新配對的計算時間 |
| `stories[].lead` | object | 最早發布的文章，欄位同 articles |
| `stories[].followers` | object[] |  |
| `stories[].followers[].article` | object | 欄位同 articles |
| `stories[].followers[].score` | number | Dice 相似度（0.5–1） |
| `stories[].followers[].containment` | number |  |
| `stories[].followers[].kind` | "identical" \| "high" |  |
| `stories[].followers[].evidence` | string | 共同段落摘錄 |
| `stories[].followers[].relation` | object |  |
| `stories[].followers[].relation.kind` | "attributed" \| "same-byline" \| "unattributed" | 分類優先序：明示来源、同署名、未辨識稿源 |
| `stories[].followers[].relation.sharedAuthors` | string[] | 共同人名署名；不保證同一人 |
| `stories[].followers[].relation.aCitesB` | boolean |  |
| `stories[].followers[].relation.bCitesA` | boolean |  |
| `stories[].followers[].relation.aCreditRole` | "來源" \| "引用" | A 對 B 的來源標示角色 |
| `stories[].followers[].relation.bCreditRole` | "來源" \| "引用" | B 對 A 的來源標示角色 |
| `stories[].followers[].relation.commonSources` | object[] |  |
| `stories[].followers[].relation.commonSources[].media` | string |  |
| `stories[].followers[].relation.commonSources[].name` | string |  |
| `stories[].followers[].relation.publication` | "same" \| "a-earlier" \| "b-earlier" \| "unknown" | 標示刊登先後，與稿源無關；同一分鐘或時間未確認不計方向 |
| `stories[].followers[].direct` | boolean | false 表示只與組內其他文章相似，不能展示為與 lead 相似 |
| `stories[].followers[].gapMinutes` | integer | 比 lead 晚幾分鐘發布 |
| `stories[].more` | integer | 未列出的同組文章數 |
| `activity` | object | 爬蟲與排程工作動態；每 15 秒更新 |
| `activity.crawls` | object[] | 近 10 分鐘的爬取，新的在前，最多 40 筆 |
| `activity.crawls[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `activity.crawls[].mediaTitle` | string |  |
| `activity.crawls[].stage` | string | index 來源巡查、article 抓取內文、topic 議題 |
| `activity.crawls[].at` | string (ISO 時間) | 結束時間，執行中為開始時間 |
| `activity.crawls[].running` | boolean |  |
| `activity.crawls[].inserted` | integer | 新增文章數 |
| `activity.crawls[].failed` | boolean |  |
| `activity.running` | object[] | 執行中的排程工作 |
| `activity.running[].job` | string |  |
| `activity.running[].since` | string (ISO 時間) |  |
| `activity.upcoming` | object[] | 接下來的 8 個排程工作 |
| `activity.upcoming[].job` | string |  |
| `activity.upcoming[].label` | string |  |
| `activity.upcoming[].at` | string (ISO 時間) |  |
| `topics` | object[] | 6 小時內新增報導或 24 小時內新出現的議題／專題，每家媒體最多 2 個，最多 12 個 |
| `topics[].id` | integer |  |
| `topics[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `topics[].mediaTitle` | string |  |
| `topics[].title` | string |  |
| `topics[].url` | string |  |
| `topics[].image` | string \| null |  |
| `topics[].kind` | "topic" \| "feature" | topic 議題、feature 專題 |
| `topics[].isNew` | boolean | 24 小時內新出現；否則為新增了報導 |
| `topics[].at` | string (ISO 時間) | 新出現或新增報導的時間 |
| `topics[].storyCount` | integer \| null |  |
| `topics[].stories` | object[] | 頁面上最新的 4 則報導 |
| `topics[].stories[].title` | string |  |
| `topics[].stories[].url` | string \| null |  |
| `topics[].stories[].date` | string (ISO 時間) \| null |  |
| `topics[].stories[].article` | object \| null | 對應的已收錄文章，欄位同 articles，text 為內文前 160 字 |
| `reading` | object[] | 6 小時內發布、最近取得內文的 20 篇中，晚於 readAfter 取得的；最新取得的在前，每分鐘更新 |
| `stats` | object |  |
| `stats.last60m` | object[] | 近 60 分鐘每 5 分鐘 |
| `stats.last60m[].t` | string (ISO 時間) |  |
| `stats.last60m[].blue` | integer |  |
| `stats.last60m[].green` | integer |  |
| `stats.last60m[].other` | integer |  |
| `stats.hourly24` | object[] | 近 24 小時逐時 |
| `stats.hourly24[].t` | string (ISO 時間) |  |
| `stats.hourly24[].blue` | integer |  |
| `stats.hourly24[].green` | integer |  |
| `stats.hourly24[].other` | integer |  |
| `stats.total24h` | integer |  |
| `stats.activeMedia1h` | integer | 近 1 小時有發稿的媒體數 |
| `visitors` | object \| null | 本站 GA 即時資料；即時工作停擺時為 null |
| `visitors.activeUsers` | integer |  |
| `visitors.views` | integer |  |
| `visitors.perMinute` | integer[] | 近 30 分鐘每分鐘瀏覽數，舊的在前 |

錯誤：`400` after、pairsAfter 或 readAfter 格式錯誤。

快取：15 秒（相似報導組與 stats 每分鐘更新）。

## 記者署名與跨媒體相似

<a id="api-v1-bylines"></a>

### `GET /api/v1/bylines`

**所有新聞署名：個人、團隊、機構與待辨識**

依公開署名自動分類。部門依刊登媒體區分；同名不保證同一人。原文角色不推定職業；共同署名各自計入，篇數不可相加。沿用個人署名移除名單。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `hours` | query | integer | 最近幾小時，1–720，預設 `48` |
| `page` | query | integer | 頁碼，從 0 起，0–10000，預設 `0` |
| `media` | query | string | 限制刊登媒體 |
| `kind` | query | "person" \| "desk" \| "organization" \| "unknown" | 署名類型 |
| `q` | query | string | 搜尋署名名稱 |
| `sort` | query | "articles" \| "name" \| "outlet" | 對全部結果排序：articles 篇數、name 署名、outlet 刊登媒體。指定媒體時，明訂排序才依該媒體篇數排序；省略 sort 與 dir 時仍依總篇數排序 |
| `dir` | query | "asc" \| "desc" | 排序方向；預設篇數 desc，其他 asc |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/bylines?hours=48&kind=organization'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `generatedAt` | string (ISO 時間) |  |
| `hours` | integer |  |
| `page` | integer |  |
| `pageSize` | integer |  |
| `total` | integer |  |
| `credited` | integer | 可辨識署名文章数 |
| `counts` | {鍵: integer} |  |
| `outlets` | object[] |  |
| `outlets[].media` | string |  |
| `outlets[].name` | string |  |
| `bylines` | object[] |  |
| `bylines[].key` | string | 署名識別；部門依刊登媒體區分 |
| `bylines[].name` | string |  |
| `bylines[].kind` | "person" \| "desk" \| "organization" \| "unknown" |  |
| `bylines[].media` | string \| null | 部門或待辨識署名的刊登媒體 |
| `bylines[].organization` | string \| null | 已辨識機構的來源代碼 |
| `bylines[].roles` | string[] |  |
| `bylines[].articles` | integer |  |
| `bylines[].latest` | string (ISO 時間) |  |
| `bylines[].outlets` | object[] |  |
| `bylines[].outlets[].media` | string |  |
| `bylines[].outlets[].name` | string |  |
| `bylines[].outlets[].count` | integer |  |

錯誤：`400` 無效的篩選條件。

快取：2 分鐘。

<a id="api-v1-bylines-key"></a>

### `GET /api/v1/bylines/{key}`

**單一署名的文章與原文角色**

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `key` | 路徑 | string | 署名總覽回傳的 key，放進路徑時需 URL 編碼 |
| `hours` | query | integer | 最近幾小時，1–720，預設 `48` |
| `page` | query | integer | 頁碼，從 0 起，0–10000，預設 `0` |
| `media` | query | string | 限制刊登媒體 |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/bylines/organization%3Acna?hours=48'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `generatedAt` | string (ISO 時間) |  |
| `hours` | integer |  |
| `page` | integer |  |
| `pageSize` | integer |  |
| `total` | integer |  |
| `byline` | object |  |
| `byline.key` | string | 署名識別；部門依刊登媒體區分 |
| `byline.name` | string |  |
| `byline.kind` | "person" \| "desk" \| "organization" \| "unknown" |  |
| `byline.media` | string \| null | 部門或待辨識署名的刊登媒體 |
| `byline.organization` | string \| null | 已辨識機構的來源代碼 |
| `byline.roles` | string[] |  |
| `byline.articles` | integer |  |
| `byline.latest` | string (ISO 時間) |  |
| `byline.outlets` | object[] |  |
| `byline.outlets[].media` | string |  |
| `byline.outlets[].name` | string |  |
| `byline.outlets[].count` | integer |  |
| `articles` | object[] |  |
| `articles[].id` | integer |  |
| `articles[].media` | string |  |
| `articles[].mediaTitle` | string |  |
| `articles[].title` | string |  |
| `articles[].url` | string |  |
| `articles[].image` | string \| null |  |
| `articles[].publishedAt` | string (ISO 時間) |  |
| `articles[].tags` | string[] |  |
| `articles[].credits` | string[] |  |
| `articles[].entities` | object[] |  |
| `articles[].entities[].key` | string | 署名識別；部門依刊登媒體區分 |
| `articles[].entities[].name` | string |  |
| `articles[].entities[].kind` | "person" \| "desk" \| "organization" \| "unknown" |  |
| `articles[].entities[].media` | string \| null | 部門或待辨識署名的刊登媒體 |
| `articles[].entities[].organization` | string \| null | 已辨識機構的來源代碼 |
| `articles[].entities[].roles` | string[] |  |
| `articles[].attributions` | object[] |  |
| `articles[].attributions[].media` | string |  |
| `articles[].attributions[].name` | string |  |
| `articles[].attributions[].country` | string |  |
| `articles[].attributions[].countryCode` | string |  |
| `articles[].attributions[].evidence` | string |  |
| `articles[].attributions[].kind` | "explicit" |  |

錯誤：`400` 無效的署名或篩選條件；`404` 本期沒有這個署名。

快取：2 分鐘。

<a id="api-v1-journalists"></a>

### `GET /api/v1/journalists`

**期間內具名記者一覽**

從文章署名整理出人名或筆名（排除媒體、部門、通訊社、職稱、電頭與責任編輯），列出各自的刊登媒體與篇數。相似統計取自同期間、同門檻的全量相似度索引；compared 為已比對篇數。同名不同人不會分開；較晚刊登只是閱讀線索，不是抄襲判定。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `hours` | query | integer | 回溯小時，1–168，預設 `48` |
| `threshold` | query | number | 最低 Dice 相似度，0.5–1，預設 `0.65` |
| `limit` | query | integer | 最多回傳人數（依篇數排序），1–3000，預設 `500` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/journalists?hours=48&limit=50'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `generatedAt` | string (ISO 時間) |  |
| `hours` | integer |  |
| `threshold` | number |  |
| `method` | string |  |
| `index` | object |  |
| `index.analyzed` | integer | 期間內已比對篇數 |
| `index.pairs` | integer | 期間內門檻以上的相似配對數 |
| `index.windowDays` | integer |  |
| `index.from` | string (ISO 時間) | 期間起點 |
| `totals` | object |  |
| `totals.journalists` | integer | 具名人數 |
| `totals.articles` | integer | 有人名署名的文章數 |
| `totals.credited` | integer | 有任何署名欄位的文章數 |
| `limit` | integer |  |
| `journalists` | object[] |  |
| `journalists[].name` | string | 署名整理出的人名或筆名 |
| `journalists[].articles` | integer | 期間內署名文章數 |
| `journalists[].media` | object[] | 刊登媒體，篇數多者在前 |
| `journalists[].media[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `journalists[].media[].name` | string | 媒體名稱 |
| `journalists[].media[].count` | integer | 期間內署名篇數 |
| `journalists[].withBody` | integer | 有可比對正文的篇數 |
| `journalists[].cited` | integer | 內文明示引用其他媒體的篇數 |
| `journalists[].latest` | string (ISO 時間) | 最近一篇刊登時間 |
| `journalists[].compared` | integer | 相似度索引已比對的篇數 |
| `journalists[].firstSeen` | integer | 已比對文章扣除明示引用、有較早相近版本及時間未確認的文章，依 ID 去重 |
| `journalists[].unmatched` | integer | 已比對但未見達門檻相近文章的篇數；不代表原創 |
| `journalists[].similar` | object |  |
| `journalists[].similar.pairs` | integer | 至少一端是此記者文章的相似配對數 |
| `journalists[].similar.articles` | integer | 有相似配對的自家文章數（去重） |
| `journalists[].similar.later` | integer | 自家文章比對方晚至少一分鐘刊登的篇數（期間內文章去重，各欄可重疊）；不含同署名跨站或已註明來源 |
| `journalists[].similar.earlier` | integer | 自家文章比對方早至少一分鐘刊登的篇數（期間內文章去重，各欄可重疊）；不含同署名跨站或已註明來源 |
| `journalists[].similar.sameAuthor` | integer | 有同署名相近文章的篇數（期間內文章去重，不保證同一人） |
| `journalists[].similar.attributed` | integer | 排除同署名後，有明示來源相似配對的篇數（期間內文章去重） |
| `journalists[].similar.identical` | integer | 正規化內文完全相同的配對數 |

錯誤：`400` 參數無效。

快取：2 分鐘。

<a id="api-v1-journalists-name"></a>

### `GET /api/v1/journalists/{name}`

**單一記者的文章、刊登媒體與他站相似配對**

列出期間內署此名字的文章（以站方署名欄位比對，再以同一套人名整理規則確認）。相似配對來自全量相似度索引：每篇已比對的文章都與前後 7 天內其他媒體的全部文章比對，排除「內容」聯播來源。同署名的跨站版本另計為 sameAuthor。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `name` | 路徑 | string | 人名或筆名（2–40 字），例：`彭巧蓁` |
| `hours` | query | integer | 回溯小時，1–720，預設 `168` |
| `threshold` | query | number | 最低 Dice 相似度，0.5–1，預設 `0.65` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/journalists/%E5%BD%AD%E5%B7%A7%E8%93%81?hours=168'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `name` | string |  |
| `generatedAt` | string (ISO 時間) |  |
| `hours` | integer |  |
| `threshold` | number |  |
| `method` | string |  |
| `stats` | object |  |
| `stats.articles` | integer |  |
| `stats.withBody` | integer |  |
| `stats.averageChars` | integer \| null | 可讀正文的平均字元數 |
| `stats.cited` | integer |  |
| `stats.tags` | object[] | 最多 30 個常見標籤 |
| `stats.tags[].tag` | string |  |
| `stats.tags[].count` | integer |  |
| `stats.similar` | object |  |
| `stats.similar.pairs` | integer | 至少一端是此記者文章的相似配對數 |
| `stats.similar.articles` | integer | 有相似配對的自家文章數（去重） |
| `stats.similar.later` | integer | 自家文章比對方晚至少一分鐘刊登的篇數（期間內文章去重，各欄可重疊）；不含同署名跨站或已註明來源 |
| `stats.similar.earlier` | integer | 自家文章比對方早至少一分鐘刊登的篇數（期間內文章去重，各欄可重疊）；不含同署名跨站或已註明來源 |
| `stats.similar.sameAuthor` | integer | 有同署名相近文章的篇數（期間內文章去重，不保證同一人） |
| `stats.similar.attributed` | integer | 排除同署名後，有明示來源相似配對的篇數（期間內文章去重） |
| `stats.similar.identical` | integer | 正規化內文完全相同的配對數 |
| `media` | object[] |  |
| `media[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `media[].name` | string | 媒體名稱 |
| `media[].count` | integer | 期間內署名篇數 |
| `articles` | object[] | 期間內署名文章，最新在前，最多 1000 篇 |
| `articles[].id` | integer |  |
| `articles[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `articles[].mediaTitle` | string |  |
| `articles[].title` | string |  |
| `articles[].url` | string |  |
| `articles[].image` | string \| null |  |
| `articles[].publishedAt` | string (ISO 時間) |  |
| `articles[].tags` | string[] |  |
| `articles[].bodyStatus` | "ok" \| "short" \| "missing" \| "blocked" \| "error" \| "not_fetched" \| "expired" |  |
| `articles[].bodyChars` | integer | 站內可讀的正文字元數；超過刊登後 7 天為 0 |
| `articles[].byline` | string[] | 站方原始署名欄位，未經整理 |
| `articles[].coauthors` | string[] | 同篇其他具名作者 |
| `articles[].attributions` | object[] | 內文明示引用的媒體 |
| `articles[].attributions[].media` | string |  |
| `articles[].attributions[].name` | string |  |
| `articles[].attributions[].country` | string |  |
| `articles[].attributions[].countryCode` | string |  |
| `articles[].attributions[].evidence` | string |  |
| `articles[].attributions[].kind` | "explicit" |  |
| `articles[].matches` | integer | 這篇與他站的相似配對數 |
| `articles[].compared` | boolean | 相似度索引是否已比對這篇 |
| `pairs` | object[] | 相似度高者在前 |
| `pairs[].own` | object |  |
| `pairs[].own.id` | integer |  |
| `pairs[].own.media` | string |  |
| `pairs[].own.mediaTitle` | string |  |
| `pairs[].own.country` | string |  |
| `pairs[].own.countryCode` | string |  |
| `pairs[].own.title` | string |  |
| `pairs[].own.url` | string |  |
| `pairs[].own.publishedAt` | string (ISO 時間) |  |
| `pairs[].own.authors` | string[] |  |
| `pairs[].own.datePending` | boolean |  |
| `pairs[].own.bodyLength` | integer |  |
| `pairs[].own.attributions` | object[] |  |
| `pairs[].own.attributions[].media` | string |  |
| `pairs[].own.attributions[].name` | string |  |
| `pairs[].own.attributions[].country` | string |  |
| `pairs[].own.attributions[].countryCode` | string |  |
| `pairs[].own.attributions[].evidence` | string |  |
| `pairs[].own.attributions[].kind` | "explicit" |  |
| `pairs[].other` | object |  |
| `pairs[].other.id` | integer |  |
| `pairs[].other.media` | string |  |
| `pairs[].other.mediaTitle` | string |  |
| `pairs[].other.country` | string |  |
| `pairs[].other.countryCode` | string |  |
| `pairs[].other.title` | string |  |
| `pairs[].other.url` | string |  |
| `pairs[].other.publishedAt` | string (ISO 時間) |  |
| `pairs[].other.authors` | string[] |  |
| `pairs[].other.datePending` | boolean |  |
| `pairs[].other.bodyLength` | integer |  |
| `pairs[].other.attributions` | object[] |  |
| `pairs[].other.attributions[].media` | string |  |
| `pairs[].other.attributions[].name` | string |  |
| `pairs[].other.attributions[].country` | string |  |
| `pairs[].other.attributions[].countryCode` | string |  |
| `pairs[].other.attributions[].evidence` | string |  |
| `pairs[].other.attributions[].kind` | "explicit" |  |
| `pairs[].score` | number | 正規化內文五字片段的 Dice 相似度 |
| `pairs[].containment` | number |  |
| `pairs[].sharedShingles` | integer |  |
| `pairs[].kind` | "identical" \| "high" |  |
| `pairs[].evidence` | string | 最多 100 字的連續相同片段 |
| `pairs[].minutes` | integer | 對方刊登時間減自家刊登時間（分鐘）；正值表示自家較早 |
| `pairs[].relation` | "later" \| "earlier" \| "same" | later 自家較晚、earlier 自家較早、same 一分鐘內 |
| `pairs[].sameAuthor` | boolean | 對方文章署同一名字 |
| `pairs[].attributed` | boolean | 已有彼此引用或共同明示來源 |
| `pairs[].publicationUnknown` | boolean | 標示刊登時間尚未確認 |
| `pairs[].ownCitesOther` | boolean | 自家文章明示引用對方媒體 |
| `pairs[].otherCitesOwn` | boolean | 對方文章明示引用自家媒體 |
| `pairs[].diff` | object | 只附在自家文章最新的 200 組配對 |
| `pairs[].diff.earlier` | "own" \| "other" | 較早的一篇；修改由它讀到較晚的一篇 |
| `pairs[].diff.title` | object[][] \| null | 較晚一篇的完整標題，標出修改 |
| `pairs[].diff.body` | object \| null |  |
| `pairs[].diff.body.identical` | boolean | 正文除了站方固定字樣外一字未改 |
| `pairs[].diff.body.hunks` | object[][][] | 修改處，依閱讀順序；每處前後附少量相同文字，其餘相同段落省略 |
| `pairs[].diff.body.more` | integer | 未列出的修改處數 |
| `pairs[].diff.body.removed` | integer | 只在較早文章的字數 |
| `pairs[].diff.body.added` | integer | 只在本篇的字數 |
| `index` | object |  |
| `index.compared` | integer | 已比對的自家文章數 |
| `index.firstSeen` | integer | 已比對文章扣除明示引用、有較早相近版本及時間未確認的文章，依 ID 去重 |
| `index.unmatched` | integer | 已比對但未見達門檻相近文章的篇數；不代表原創 |
| `index.pending` | integer | 有可用正文、等待索引的自家文章數 |
| `index.windowDays` | integer | 每篇與前後幾天內的他家文章比對 |

錯誤：`400` 參數無效；`404` 期間內沒有文章署此名字。

快取：5 分鐘。

## 單一標籤

<a id="api-v1-tags-suggest"></a>

### `GET /api/v1/tags/suggest`

**輸入時的關鍵字建議**

詞庫是最近 14 天至少 2 篇文章帶到的標籤（每篇只算一次），排除泛用詞、欄目詞、數字日期與超過 16 字的長句；每 30 分鐘重算一次。包含查詢字串的標籤中，開頭相符優先，其次依文章數排序。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `q` | query | string | 輸入的文字（最多 60 字），例：`台積` |
| `limit` | query | integer | 筆數，1–20，預設 `8`，例：`8` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/tags/suggest?q=%E5%8F%B0%E7%A9%8D'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `q` | string |  |
| `days` | integer | 詞庫涵蓋的天數 |
| `tags` | object[] |  |
| `tags[].tag` | string |  |
| `tags[].articles` | integer | 期間內帶到這個標籤的文章數 |

<a id="api-v1-tags-tag-articles"></a>

### `GET /api/v1/tags/{tag}/articles`

**帶有某標籤的最新文章**

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `tag` | 路徑 | string | 標籤（URL 編碼），例：`賴清德` |
| `hours` | query | integer | 往前幾小時，1–336，預設 `48`，例：`24` |
| `limit` | query | integer | 筆數，1–200，預設 `60`，例：`20` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/tags/%E8%B3%B4%E6%B8%85%E5%BE%B7/articles?limit=20'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `tag` | string |  |
| `hours` | integer |  |
| `articles` | object[] |  |
| `articles[].id` | integer | 文章 id |
| `articles[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `articles[].title` | string | 標題 |
| `articles[].url` | string | 原文網址 |
| `articles[].image` | string \| null | 代表圖網址 |
| `articles[].publishedAt` | string (ISO 時間) | 發布時間（UTC） |
| `articles[].tags` | string[] | 文章標籤 |
| `articles[].mediaTitle` | string | 媒體名稱 |

<a id="api-v1-tags-tag-series"></a>

### `GET /api/v1/tags/{tag}/series`

**標籤每小時的分數與文章數**

每個完整小時一點。hourlyCount 從收錄文章按發布時間統計，average24h 為當小時及前 23 小時篇數總和 ÷ 24，無報導小時以 0 計，並讀取顯示範圍前 23 小時。整條曲線只使用 basis 的固定媒體，score/count 也從文章重算 24 小時加權分數／累計篇數。rank 是該小時排行快照中依原始分數的名次（同一分類）；該小時沒有快照或未進入儲存的榜單時為 null。coverageFrom 前的篇數、validFrom 前的平均與分數均為 null；收錄開始後的空小時以零計。歷史篇數反映目前資料庫收錄，可包含後來補抓的文章。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `tag` | 路徑 | string | 標籤（URL 編碼），例：`賴清德` |
| `category` | query | string | 排行分類，見 /api/v1/categories，預設 `all`，例：`news` |
| `hours` | query | integer | 每次往前幾小時，1–336，預設 `72`，例：`168` |
| `until` | query | string (ISO 時間) | 不含的時間右界，向下取整到完整小時；省略時為目前完整小時，例：`2026-10-01T16:00:00Z` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/tags/%E8%B3%B4%E6%B8%85%E5%BE%B7/series?hours=168'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `tag` | string |  |
| `category` | string |  |
| `hours` | integer |  |
| `basis` | object |  |
| `basis.id` | string | 固定媒體名單版本 |
| `basis.media` | string[] |  |
| `basis.coverageFrom` | string (ISO 時間) | 所有基準來源開始收錄後的第一個完整小時 |
| `basis.validFrom` | string (ISO 時間) | 收錄開始後滿 24 小時；更早的移動平均及分數為 null |
| `from` | string (ISO 時間) | 包含的時間左界 |
| `to` | string (ISO 時間) | 不含的時間右界；查更早時傳入 from 作為 until |
| `hasMore` | boolean | from 之前還有固定媒體基準的可比較期間 |
| `points` | object[] |  |
| `points[].t` | string (ISO 時間) | 完整小時起點（UTC） |
| `points[].score` | number \| null | 24 小時正規化分數 |
| `points[].count` | integer \| null | 固定基準 24 小時累計篇數，非單小時篇數 |
| `points[].rank` | integer \| null | 該小時快照中依原始分數的名次；沒有快照或未入榜為 null |
| `points[].hourlyCount` | integer \| null | 該小時收錄篇數；收錄開始前為 null |
| `points[].average24h` | number \| null | 24 小時移動平均（篇／小時）；歷史不足為 null |

錯誤：`400` 無效的 hours 或 until（含未來時間）；`404` 未知分類。

<a id="api-v1-tags-tag-flow"></a>

### `GET /api/v1/tags/{tag}/flow`

**和這個標籤一起出現的關鍵字，逐小時**

標了這個標籤的報導（每次最多讀取最新 20000 篇），統計同一小時至少 2 篇共同帶到的其他標籤。每篇只算一次，排除泛用詞、欄目詞、數字日期與媒體自家名稱。span=day 將每小時篇數按台北日期相加；沒有報導的時段不列出。until 是不含的右界；下一段傳入這次的 from，hasMore 表示 from 之前仍有收錄報導。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `tag` | 路徑 | string | 標籤（URL 編碼），例：`沈伯洋` |
| `hours` | query | integer | 每次往前幾小時，1–744，預設 `336`，例：`336` |
| `until` | query | string (ISO 時間) | 不含的時間右界；省略時為目前小時的結束，例：`2026-10-01T16:00:00Z` |
| `span` | query | "hour" \| "day" | 逐小時或按台北日期合併，預設 `hour`，例：`day` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/tags/%E6%B2%88%E4%BC%AF%E6%B4%8B/flow?hours=336'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `tag` | string |  |
| `hours` | integer |  |
| `from` | string (ISO 時間) |  |
| `to` | string (ISO 時間) |  |
| `sampled` | boolean | 報導超過上限、只讀了最新的 20000 篇 |
| `span` | "hour" \| "day" |  |
| `hasMore` | boolean | from 之前仍有這個標籤的收錄報導 |
| `points` | object[] |  |
| `points[].t` | string (ISO 時間) | 小時起點（UTC） |
| `points[].count` | integer | 該小時標了這個標籤的報導篇數 |
| `points[].tags` | string[][] | [標籤, 同時帶到它的篇數]，多的在前 |

錯誤：`400` hours、until 或 span 格式錯誤。

<a id="api-v1-tag-avatars"></a>

### `GET /api/v1/tag-avatars`

**所有有素描頭像的人物標籤**

目前顯示素描頭像的人物標籤與頭像網址（同 /api/v1/tags/{tag}/person 的 avatar.url），首頁文字雲用來把雲裡的人物畫成頭像。沒有頭像、被管理員隱藏或只符合別名尚未確認的標籤不列出。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `accent` | query | string | 換成另一個強調色（6 位十六進位色碼，可加 #，例如 1d4ed8）：圖改成這個色相，深淺照舊、白色仍是白色；回應裡的圖片網址也會帶上這個參數。省略時是本站橘色 |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/tag-avatars'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `avatars` | {鍵: string} | 依標籤 |

快取：5 分鐘。

<a id="api-v1-tags-tag-person"></a>

### `GET /api/v1/tags/{tag}/person`

**標籤代表的人物與素描頭像**

標籤名稱若正好是 Wikidata 上某位人物的名稱或別名，回傳該人物（Wikidata ID、說明、國籍、職業、政黨、職位）與素描頭像。頭像由 Wikimedia Commons 的照片自動挑選、去背、轉成素描，管理員可改用其他候選或隱藏；avatar 附原照片的授權與作者，引用時須一併標示。不是人物或尚未比對的標籤，person 為 null。同名人物取 Wikipedia 條目最多的一位。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `tag` | 路徑 | string | 標籤（URL 編碼），例：`賴清德` |
| `accent` | query | string | 換成另一個強調色（6 位十六進位色碼，可加 #，例如 1d4ed8）：圖改成這個色相，深淺照舊、白色仍是白色；回應裡的圖片網址也會帶上這個參數。省略時是本站橘色 |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/tags/%E8%B3%B4%E6%B8%85%E5%BE%B7/person'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `tag` | string |  |
| `person` | object \| null |  |
| `person.wikidataId` | string | Wikidata 項目 ID，例如 Q3847080 |
| `person.label` | string \| null | Wikidata 上的名稱（台灣正體優先） |
| `person.description` | string \| null | Wikidata 說明 |
| `person.facts` | object \| null |  |
| `person.facts.citizenship` | string[] | 國籍 |
| `person.facts.occupations` | string[] | 職業 |
| `person.facts.parties` | string[] | 政黨 |
| `person.facts.positions` | object[] | 擔任過的職位，現任在前 |
| `person.facts.positions[].label` | string | 職位 |
| `person.facts.positions[].current` | boolean | 沒有卸任日期 |
| `person.avatar` | object \| null | 沒有可用照片或管理員隱藏時為 null |
| `person.avatar.url` | string | 素描頭像線條（透明 WebP，256×256；加 layer=fill 取人物剪影） |
| `person.avatar.file` | string | Commons 原檔名 |
| `person.avatar.pageUrl` | string | Commons 檔案頁 |
| `person.avatar.license` | string \| null | 授權，例如 CC BY-SA 4.0、Public domain |
| `person.avatar.licenseUrl` | string \| null | 授權條款網址 |
| `person.avatar.artist` | string \| null | 作者／來源 |

錯誤：`400` 標籤超過 60 字。

快取：5 分鐘。

<a id="api-v1-tags-tag-avatar"></a>

### `GET /api/v1/tags/{tag}/avatar`

**標籤人物的素描頭像圖檔**

256×256 的 WebP 素描頭像，只有透明度，拿來當 CSS mask：layer=ink 是線條，本站填網站橘色；layer=fill 是人物剪影，本站填白色墊在線條下面，所以淺色、深色頁面上人物都是白紙橘線，沒有外框。網址請用 person 回應裡的 avatar.url（帶版本參數，換圖時會變）。沒有頭像時回 404。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `tag` | 路徑 | string | 標籤（URL 編碼），例：`賴清德` |
| `layer` | query | "ink" \| "fill" \| "color" | ink（線條）、fill（人物剪影）或 color（已上色：白色人物、橘色線條） |
| `accent` | query | string | 換成另一個強調色（6 位十六進位色碼，可加 #，例如 1d4ed8）：layer=color 的線條改用這個顏色（ink、fill 只有透明度，由使用端自己上色）。省略時是本站橘色 |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/tags/%E8%B3%B4%E6%B8%85%E5%BE%B7/avatar'
```

錯誤：`404` 沒有頭像。

快取：1 天。

<a id="api-v1-tag-visuals"></a>

### `GET /api/v1/tag-visuals`

**所有有小圖的非人物標籤**

目前公開的非人物標籤小圖，首頁文字雲用來把標籤畫成圖（人物頭像見 /api/v1/tag-avatars）。台灣縣市鄉鎮給它在台灣或所屬縣市裡的位置圖，其他地方給輪廓，國家給單色國旗，標誌給單色標誌，emoji 直接給字元。待確認、隱藏或沒有圖的標籤不列出。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `accent` | query | string | 換成另一個強調色（6 位十六進位色碼，可加 #，例如 1d4ed8）：圖改成這個色相，深淺照舊、白色仍是白色；回應裡的圖片網址也會帶上這個參數。省略時是本站橘色 |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/tag-visuals'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `visuals` | {鍵: object} | 依標籤 |
| `visuals.{鍵}.kind` | "place" \| "flag" \| "logo" \| "emoji" | 種類 |
| `visuals.{鍵}.image` | string \| null | 圖檔網址，帶版本參數；emoji 為 null |
| `visuals.{鍵}.emoji` | string \| null | kind 為 emoji 時的 emoji |
| `visuals.{鍵}.aspect` | number | 標誌與國旗的寬÷高，讓文字雲給長條形的圖較寬的位置；其他種類沒有這個欄位 |

快取：5 分鐘。

<a id="api-v1-tags-tag-visual"></a>

### `GET /api/v1/tags/{tag}/visual`

**非人物標籤的小圖**

人物以外的標籤配的圖（人物用 /api/v1/tags/{tag}/person 的素描頭像）。kind：place 是縣市、鄉鎮、國家的輪廓或城市的定位點（地圖資料：內政部國土測繪中心、Natural Earth），image 是輪廓，large 是它在台灣、所屬縣市或地球上的位置；flag 是國家的國旗（Wikidata P41，Commons），和標誌一樣轉成單色，國家的輪廓改列為第二張候選；logo 是 Wikidata 項目在 Wikimedia Commons 上的標誌，轉成網站橘色的單色（只保留原本的明暗），source 附原檔的授權與作者，管理員上傳的沒有 source；emoji 是完全就是這個東西的 emoji。地方與 AI 確認過的 Commons 標誌自動顯示；emoji 由 AI 挑選，管理員確認後才回傳。沒有圖、待確認或被隱藏時 visual 為 null。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `tag` | 路徑 | string | 標籤（URL 編碼），例：`台北` |
| `accent` | query | string | 換成另一個強調色（6 位十六進位色碼，可加 #，例如 1d4ed8）：圖改成這個色相，深淺照舊、白色仍是白色；回應裡的圖片網址也會帶上這個參數。省略時是本站橘色 |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/tags/%E5%8F%B0%E5%8C%97/visual'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `tag` | string |  |
| `visual` | object \| null |  |
| `visual.kind` | "place" \| "flag" \| "logo" \| "emoji" | 種類 |
| `visual.emoji` | string \| null | kind 為 emoji 時的 emoji |
| `visual.label` | string \| null | 地方的正式名稱或 Wikidata 名稱，例如 台北市 |
| `visual.wikidataId` | string \| null | Wikidata 項目 ID |
| `visual.image` | string \| null | 小圖網址（SVG；標誌為 WebP），帶版本參數 |
| `visual.large` | string \| null | 地方：位置圖網址（SVG） |
| `visual.source` | object \| null | 標誌的原檔與授權 |
| `visual.source.pageUrl` | string | Commons 檔案頁 |
| `visual.source.license` | string \| null | 授權 |
| `visual.source.licenseUrl` | string \| null | 授權條款網址 |
| `visual.source.artist` | string \| null | 作者／來源 |

錯誤：`400` 標籤超過 60 字。

快取：5 分鐘。

<a id="api-v1-tags-tag-visual-image"></a>

### `GET /api/v1/tags/{tag}/visual-image`

**非人物標籤的小圖圖檔**

地方輪廓是 SVG，國旗與標誌是 WebP（標誌背景透明）。網址請用 visual 回應裡的 image／large（帶版本參數，換圖時會變）。沒有圖時回 404。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `tag` | 路徑 | string | 標籤（URL 編碼），例：`台北` |
| `size` | query | "small" \| "large" | small（輪廓、國旗、標誌）或 large（地方的位置圖） |
| `accent` | query | string | 換成另一個強調色（6 位十六進位色碼，可加 #，例如 1d4ed8）：圖改成這個色相，深淺照舊、白色仍是白色。省略時是本站橘色 |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/tags/%E5%8F%B0%E5%8C%97/visual-image'
```

錯誤：`404` 沒有圖。

快取：1 天。

<a id="api-v1-tags-tag-relations"></a>

### `GET /api/v1/tags/{tag}/relations`

**經審核的標籤語義關係與既有上位分類**

is-a 是有方向、可多重的上位分類；related 和 alias 是對稱關係，別名不會合併或改寫標籤 ID。只公開已核准的投稿，以及既有公開群組分類（含祖先）；不把共現統計當成語義關係。tagId 是原始 UTF-8 字串的 SHA-256，與完整詞庫一致；群組沿用 group:<既有ID>。投稿者與審核者的帳號、說明只在有權限的後台提供。舊分類沒有建立時間，createdAt 如實為 null。單頁最多200筆關係（合計既有分類、分類祖先與投稿關係），祖先深度最多8層；truncated 表示筆數、查詢界限或深度限制使結果未完整列出。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `tag` | 路徑 | string | 標籤（URL 編碼），例：`柯文哲` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/tags/%E6%9F%AF%E6%96%87%E5%93%B2/relations'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `tag` | string |  |
| `tagId` | string |  |
| `truncated` | boolean |  |
| `voting` | integer \| null | 在 /tag/{標籤}/relations/ 等讀者回答的候選數；暫時算不出來時為 null |
| `relations` | object[] |  |
| `relations[].id` | string | 穩定關係 ID |
| `relations[].type` | "is-a" \| "related" \| "alias" | 關係型別 |
| `relations[].target` | object |  |
| `relations[].target.id` | string |  |
| `relations[].target.label` | string |  |
| `relations[].target.href` | string | 本站相對路徑 |
| `relations[].source` | string | manual、rule 或 submission |
| `relations[].sourceDetail` | string | 既有分類保留原來源 |
| `relations[].createdAt` | string (ISO 時間) \| null |  |
| `relations[].status` | string | 僅公開核准結果 |
| `relations[].inherited` | boolean | 既有分類祖先 |
| `relations[].depth` | integer | 直接分類為1，祖先逐層遞增 |

錯誤：`400` 標籤格式不正確。

快取：1 分鐘；帶 Cookie、Authorization、X-Service-Token 或 X-Api-Key 一律 private, no-store。

<a id="api-v1-tags-tag-groups"></a>

### `GET /api/v1/tags/{tag}/groups`

**標籤所屬的群組與主題大類**

一個標籤可以同時屬於多個群組，例如川普同時是「外國政治人物」與「國際」。群組沿用舊站的 28 個身分／類型群組與主題大類，管理員可以再新增、改名、刪除，並把群組放進另一個群組底下。來源 source：legacy 是舊站人工標記或 2016 年版別統計，admin 是管理員手動加入，person 依 Wikidata 的國籍、職業、現任職位與政黨判斷，wikidata 依 Wikidata 的項目類型，section 依各媒體把帶這個標籤的報導放在哪個版別（每家媒體一票），ai 是 AI 依近期標題提出、經管理員確認的建議；parent 表示標籤不直接在這個群組，而是在它的子群組裡。只回傳自動判斷或管理員確認的結果，待確認與已排除的不回傳。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `tag` | 路徑 | string | 標籤（URL 編碼），例：`賴清德` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/tags/%E8%B3%B4%E6%B8%85%E5%BE%B7/groups'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `tag` | string |  |
| `groups` | object[] |  |
| `groups[].id` | integer | 群組 ID；1–28 沿用舊站群組編號，101–110 是主題大類，之後新增的接著編 |
| `groups[].label` | string | 名稱，例如 政治人物、2024 立委、政治、體育 |
| `groups[].kind` | "group" \| "topic" | group 是身分／類型群組，topic 是主題大類 |
| `groups[].parentId` | integer \| null | 上層群組 ID；最上層為 null |
| `groups[].source` | "legacy" \| "admin" \| "person" \| "wikidata" \| "section" \| "ai" \| "parent" | 判斷來源 |

錯誤：`400` 標籤超過 60 字。

快取：5 分鐘。

<a id="api-v1-tag-groups"></a>

### `GET /api/v1/tag-groups`

**標籤群組與主題大類一覽**

所有群組與主題大類（不含已刪除的），依管理員排的順序；用 parentId 組成樹狀。tags 是群組連同子群組裡的標籤數，只算自動判斷或管理員確認的。

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/tag-groups'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `groups` | object[] |  |
| `groups[].id` | integer | 群組 ID；1–28 沿用舊站群組編號，101–110 是主題大類，之後新增的接著編 |
| `groups[].label` | string | 名稱，例如 政治人物、2024 立委、政治、體育 |
| `groups[].kind` | "group" \| "topic" | group 是身分／類型群組，topic 是主題大類 |
| `groups[].parentId` | integer \| null | 上層群組 ID；最上層為 null |
| `groups[].tags` | integer | 標籤數（含子群組） |
| `groups[].curated` | boolean | 依官方名單維護的任期名冊（立委、縣市長…），不開放讀者投票 |

快取：5 分鐘。

<a id="api-v1-tag-groups-id"></a>

### `GET /api/v1/tag-groups/{id}`

**群組裡的標籤**

群組連同子群組裡的標籤，依標籤名稱排序，一次 1000 筆，用 offset 翻頁；同一個標籤在多個子群組時各列一筆。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `id` | 路徑 | integer | 群組 ID，例：`24` |
| `offset` | query | integer | 略過前幾筆 |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/tag-groups/24'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `id` | integer |  |
| `label` | string |  |
| `kind` | "group" \| "topic" |  |
| `parents` | object[] | 上層群組，最近的在前 |
| `parents[].id` | integer |  |
| `parents[].label` | string |  |
| `parents[].kind` | "group" \| "topic" |  |
| `children` | object[] | 直屬子群組 |
| `children[].id` | integer |  |
| `children[].label` | string |  |
| `children[].kind` | "group" \| "topic" |  |
| `offset` | integer |  |
| `next` | integer \| null | 下一頁的 offset；沒有下一頁為 null |
| `tags` | object[] |  |
| `tags[].tag` | string |  |
| `tags[].groupId` | integer | 標籤所在的群組（本群組或子群組） |
| `tags[].source` | string | 判斷來源，見 /api/v1/tags/{tag}/groups |

錯誤：`404` 沒有這個群組。

快取：5 分鐘。

<a id="api-v1-tag-groups-overview"></a>

### `GET /api/v1/tag-groups/overview`

**各群組最近報導最多的標籤**

每個群組與主題（含子群組）最近 days 天達到關鍵字排行第一道門檻（24 小時內至少兩家新聞媒體各標了兩篇以上）的標籤：前 5 名的報導篇數、上新聞的標籤數與篇數合計，各附再之前 days 天的篇數。結果在伺服器保留 10 分鐘。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `days` | query | integer | 期間天數：1、7 或 30 |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/tag-groups/overview?days=7'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `days` | integer | 期間天數 |
| `groups` | object[] |  |
| `groups[].id` | integer |  |
| `groups[].label` | string |  |
| `groups[].kind` | "group" \| "topic" |  |
| `groups[].parentId` | integer \| null | 上層群組 ID；最上層為 null |
| `groups[].tags` | integer | 群組（含子群組）裡的標籤數 |
| `groups[].active` | integer | 其中這段期間上過新聞排行門檻的標籤數 |
| `groups[].recent` | integer | 這些標籤最近 days 天的報導篇數合計（同一篇標了兩個標籤算兩次） |
| `groups[].previous` | integer | 再之前 days 天的篇數合計 |
| `groups[].top` | object[] | 篇數最多的 5 個標籤 |
| `groups[].top[].tag` | string |  |
| `groups[].top[].recent` | integer | 最近 days 天篇數 |
| `groups[].top[].previous` | integer | 再之前 days 天篇數 |

快取：5 分鐘。

<a id="api-v1-tag-groups-id-ranking"></a>

### `GET /api/v1/tag-groups/{id}/ranking`

**群組標籤的報導量比較**

群組（含子群組）裡，最近 days 天達到關鍵字排行第一道門檻（24 小時內至少兩家新聞媒體各標了兩篇以上）的標籤，依這段期間標了它的報導篇數排序，最多 200 個，並附上再之前 days 天的篇數供比較。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `id` | 路徑 | integer | 群組 ID，例：`1` |
| `days` | query | integer | 期間天數：1、7 或 30 |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/tag-groups/1/ranking?days=7'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `id` | integer |  |
| `label` | string |  |
| `kind` | "group" \| "topic" |  |
| `parents` | object[] | 上層群組，最近的在前 |
| `parents[].id` | integer |  |
| `parents[].label` | string |  |
| `parents[].kind` | "group" \| "topic" |  |
| `children` | object[] | 直屬子群組 |
| `children[].id` | integer |  |
| `children[].label` | string |  |
| `children[].kind` | "group" \| "topic" |  |
| `subgroups` | object[] | 所有子群組（含更下層） |
| `subgroups[].id` | integer |  |
| `subgroups[].label` | string |  |
| `subgroups[].kind` | "group" \| "topic" |  |
| `days` | integer | 期間天數 |
| `tags` | integer | 群組（含子群組）裡的標籤總數 |
| `ranking` | object[] |  |
| `ranking[].tag` | string |  |
| `ranking[].recent` | integer | 最近 days 天的報導篇數 |
| `ranking[].previous` | integer | 再之前 days 天的報導篇數 |
| `ranking[].groups` | integer[] | 標籤所在的子群組 ID；直接在本群組時不列 |

錯誤：`404` 沒有這個群組。

快取：5 分鐘。

<a id="api-v1-tags-tag-status"></a>

### `GET /api/v1/tags/{tag}/status`

**標籤目前狀態**

關鍵字頁的摘要：這個標籤在新聞媒體排行榜上的名次、分數、爆發力、升溫量、媒體門檻、跳升與新上榜（不在榜上為 null）、近期首次收錄、相似稿比對覆蓋、最常一起出現的標籤、最近 72 小時事件串，以及長期統計的首次上榜與高峰。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `tag` | 路徑 | string | 標籤（URL 編碼），例：`賴清德` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/tags/%E8%B3%B4%E6%B8%85%E5%BE%B7/status'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `tag` | string |  |
| `ranking` | object \| null |  |
| `ranking.category` | string | 排行分類；目前固定為 news |
| `ranking.hourStart` | string (ISO 時間) | 快照所屬小時 |
| `ranking.position` | integer | 依爆發力的名次 |
| `ranking.rank` | integer | 依原始分數的名次 |
| `ranking.normalized` | number | 正規化分數 |
| `ranking.burst` | number \| null | 爆發力 |
| `ranking.count` | integer | 過去 24 小時文章數 |
| `ranking.mediaCount` | integer | 報導的基準媒體家數 |
| `ranking.basisMediaCount` | integer | 基準媒體總數 |
| `ranking.rank24h` | integer \| null | 24 小時前依分數的名次 |
| `ranking.new` | boolean | 24 小時前不在完整榜單上 |
| `ranking.signals` | object |  |
| `ranking.signals.growth` | number \| null | 升溫量＝爆發力－正規化分數；缺少任一步歷史時為 null |
| `ranking.signals.early` | boolean | 至少 2 家媒體各有 2 篇以上 |
| `ranking.signals.broad` | boolean | 至少 3 家媒體、2 家各有 2 篇以上、1 家有 3 篇以上 |
| `ranking.signals.earlyJump` | boolean \| null | 24 小時前未達早期線索門檻、現在達標；無法確認歷史時為 null |
| `ranking.signals.broadJump` | boolean \| null | 24 小時前未達多家跟進門檻、現在達標；無法確認歷史時為 null |
| `related` | object[] | 最多 8 個，依共同文章數排序 |
| `related[].tag` | string |  |
| `related[].count` | integer | 共同文章數 |
| `related[].share` | number | 佔這個標籤文章數的比例（0–1） |
| `threads` | object[] | 最近 72 小時內含這個標籤的 news 事件串，最多 6 個，最近活動的在前 |
| `threads[].id` | integer | 事件串 id；頁面為 /eve/{id}/ |
| `threads[].maxTag` | string \| null | 事件串的代表標籤 |
| `threads[].majorTags` | string[] |  |
| `threads[].firstTime` | string (ISO 時間) |  |
| `threads[].lastTime` | string (ISO 時間) |  |
| `threads[].hours` | integer | 出現在事件榜的小時數 |
| `threads[].maxScore` | number | 最高分 |
| `history` | object \| null | news 分類的長期統計 |
| `history.level` | integer | 2 或 3；優先回傳 3 |
| `history.firstHour` | string (ISO 時間) | 首次上榜小時 |
| `history.lastHour` | string (ISO 時間) | 最近上榜小時 |
| `history.hoursCount` | integer | 上榜小時數（2026-10-24 修正以前一律停在 1，之後才逐小時累計） |
| `history.maxHour` | string (ISO 時間) | 文章數最多的小時 |
| `history.maxCount` | integer | 該小時文章數 |
| `archive` | object \| null | 關鍵字的全部歷史；每小時背景工作逐步計算，尚未算到的標籤為 null |
| `archive.firstAt` | string (ISO 時間) | 現存收錄中第一篇帶這個標籤的報導刊登時間（全部媒體、含歷史匯入；標籤字串完全相同才算） |
| `archive.peakDay` | string \| null | 全部歷史中帶這個標籤的報導最多的一天（台北日期 YYYY-MM-DD；同篇數取較早的一天，今天未過完也算）；尚未逐日計算為 null |
| `archive.peakCount` | integer \| null | 那一天的報導篇數 |
| `archive.computedAt` | string (ISO 時間) \| null | 最近一次逐日重算全部歷史的時間；之間每小時只補算最近兩天 |
| `firstCollection` | object \| null |  |
| `firstCollection.at` | string (ISO 時間) | 帶此標籤的現存文章紀錄最早收錄時間；不限分類、包含歷史匯入，不代表網路首次出現或精確取得標籤的時間 |
| `firstCollection.firstPublishedAt` | string (ISO 時間) | 現存已收錄報導的最早刊登時間 |
| `firstCollection.recent` | boolean | 收錄時間與最早刊登時間都在快照以前 24 小時內；補收舊報導不標成新題 |
| `drafts` | object \| null |  |
| `drafts.articles` | integer | 同一視窗與基準媒體中、帶此標籤且已收錄的文章數 |
| `drafts.analyzed` | integer | 截至快照時間已完成相似度比對的篇數 |
| `drafts.similarArticles` | integer | 具有同標籤、同視窗、同基準媒體高度相似配對的去重篇數 |
| `drafts.groups` | integer | 高度相似配對連通群數；不推定獨立稿源、轉載或抄襲 |
| `drafts.threshold` | number | 內文相似度門檻，目前為 0.85 |

<a id="api-v1-tags-tag-stats"></a>

### `GET /api/v1/tags/{tag}/stats`

**標籤長期統計**

這個標籤在各分類第一次／最後一次上榜的小時、上榜小時數與最高峰。level 2：至少 2 家媒體各提到 2 次以上；level 3：另需至少 3 家媒體、其中一家 3 次以上（news 分類的門檻，其他分類較寬）。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `tag` | 路徑 | string | 標籤（URL 編碼），例：`賴清德` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/tags/%E8%B3%B4%E6%B8%85%E5%BE%B7/stats'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `tag` | string |  |
| `stats` | object[] |  |
| `stats[].category` | string |  |
| `stats[].level` | integer |  |
| `stats[].firstHour` | string (ISO 時間) |  |
| `stats[].lastHour` | string (ISO 時間) |  |
| `stats[].hoursCount` | integer | 上榜小時數（2026-10-24 修正以前一律停在 1，之後才逐小時累計） |
| `stats[].maxHour` | string (ISO 時間) | 文章數最多的小時 |
| `stats[].maxCount` | integer | 該小時文章數 |

<a id="api-v1-keywords-new"></a>

### `GET /api/v1/keywords/new`

**新出現的關鍵字**

第一篇帶這個關鍵字的報導在最近 days 天內刊登、且累計篇數達 min 的關鍵字。來源是全部收錄報導的標籤（含歷史匯入），字串完全相同才算同一個詞，噪音詞與單字詞不列。名單與篇數每小時從共用詞庫彙總更新一次，單日高峰由背景工作逐步計算，尚未算出時為 null。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `days` | query | "7" \| "30" \| "90" | 首次出現在最近幾天內：7、30 或 90（預設 30），例：`7` |
| `min` | query | string | 至少幾篇（3–1000，預設 3），例：`10` |
| `sort` | query | "first" \| "count" \| "peak" \| "last" | 排序：first 首次出現（預設）、count 篇數、peak 單日高峰日期、last 最近出現 |
| `dir` | query | "asc" \| "desc" | 方向，預設 desc |
| `limit` | query | string | 最多幾筆（1–1000，預設 100；media=1 時最多 500） |
| `media` | query | "0" \| "1" | 1 表示附上各媒體的篇數（本站收錄的所有媒體，不限排行榜基準），例：`1` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/keywords/new?days=7&min=10&media=1'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `days` | integer |  |
| `minArticles` | integer |  |
| `sort` | string |  |
| `dir` | string |  |
| `total` | integer | 符合條件的關鍵字數 |
| `keywords` | object[] |  |
| `keywords[].tag` | string |  |
| `keywords[].firstAt` | string (ISO 時間) | 第一篇報導刊登時間 |
| `keywords[].lastAt` | string (ISO 時間) \| null | 最近一篇報導刊登時間 |
| `keywords[].articleCount` | integer | 累計篇數 |
| `keywords[].peakDay` | string \| null | 報導最多的一天（台北日期） |
| `keywords[].peakCount` | integer \| null | 那一天的篇數 |
| `keywords[].media` | {鍵: integer} | media=1 時回傳：各媒體帶這個關鍵字的篇數，多的在前 |

## 事件（同一件事，各家怎麼說）

<a id="api-v1-events"></a>

### `GET /api/v1/events`

**目前的事件排行（每小時）**

把同時爆發的標籤分群成「事件」，每小時 :04 與 :34 重算。`prev`／`next`／`dayHours` 可用於翻閱歷史小時（放進 `at`）。`stale` 為 true 表示最新快照超過 3 小時未更新。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `limit` | query | integer | 事件數，1–30，預設 `30`，例：`10` |
| `at` | query | string (ISO 時間) | 取這個時間（ISO 8601）以前最新的一小時，例：`2026-09-30T12:00:00Z` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/events?limit=10'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `hour` | string (ISO 時間) | 快照小時（UTC） |
| `builtAt` | string (ISO 時間) |  |
| `stale` | boolean |  |
| `prev` | string (ISO 時間) \| null | 上一個有快照的小時 |
| `next` | string (ISO 時間) \| null | 下一個有快照的小時；最新時為 null |
| `dayHours` | string (ISO 時間)[] | 同一台北日內所有有快照的小時 |
| `dayStats` | object[] | 同一台北日內每個快照小時的概況 |
| `dayStats[].hour` | string (ISO 時間) |  |
| `dayStats[].top` | number | 該小時第 1 名的爆發力 |
| `dayStats[].count` | integer | 該小時事件數 |
| `baseline` | object | 各陣營的整體基準，用來判斷單一事件的藍綠比例是否異常；其他只計排行榜用的新聞媒體 |
| `baseline.outlets` | object | 事件窗口（過去 24 小時）內有發稿的媒體家數 |
| `baseline.outlets.blue` | integer |  |
| `baseline.outlets.green` | integer |  |
| `baseline.outlets.other` | integer |  |
| `baseline.articles` | object | 同窗口內各陣營文章數 |
| `baseline.articles.blue` | integer |  |
| `baseline.articles.green` | integer |  |
| `baseline.articles.other` | integer |  |
| `events` | object[] |  |
| `events[].rank` | integer |  |
| `events[].score` | number |  |
| `events[].major` | string[] | 主要標籤 |
| `events[].tags` | object[] | 事件內所有標籤與爆發力 |
| `events[].tags[].tag` | string |  |
| `events[].tags[].burst` | number |  |
| `events[].news` | object[] | 代表新聞（最多 6 則），各附媒體陣營 camp |
| `events[].news[].id` | integer \| null | 文章 id（舊資料可能為 null） |
| `events[].news[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `events[].news[].title` | string | 標題 |
| `events[].news[].url` | string | 原文網址 |
| `events[].news[].image` | string \| null | 代表圖網址 |
| `events[].news[].camp` | string | 媒體陣營 blue／green／other（只在 /api/v1/events 回傳） |
| `events[].relatedEventPk` | string \| null | = threadId 的字串形式（相容舊版） |
| `events[].threadId` | integer \| null | 事件串 id，可查 /api/v1/events/threads/{id} |
| `events[].threadTags` | string[] \| null | 事件串整段期間的主要標籤，各頁都用這一組稱呼事件；`major` 只看這個小時 |
| `events[].prevRank` | integer \| null | 前一個快照的名次（依事件串或主要標籤比對）；null 表示本小時新上榜 |
| `events[].hours` | integer \| null | 事件串到這個小時為止已出現的小時數 |
| `events[].rankTrail` | integer \| null[] \| null | 事件串在截至本小時的 24 個快照小時的名次（最舊在前）；不在榜上的小時為 null |
| `events[].firstTime` | string (ISO 時間) \| null | 事件串第一次上榜的小時 |
| `events[].coverage` | object |  |
| `events[].coverage.outlets` | object[] | 過去 24 小時寫過此事件主要標籤的媒體，依篇數排序 |
| `events[].coverage.outlets[].media` | string |  |
| `events[].coverage.outlets[].camp` | string | blue／green／other |
| `events[].coverage.articles` | integer | 報導篇數 |
| `events[].coverage.latestPublishedAt` | string (ISO 時間) \| null | 此次統計中命中任一主要標籤的最晚刊登時間。無報導時為 null，不代表事件有新進展 |
| `events[].coverage.camps` | object | 各陣營媒體家數 |
| `events[].coverage.camps.blue` | integer |  |
| `events[].coverage.camps.green` | integer |  |
| `events[].coverage.camps.other` | integer |  |
| `events[].coverage.share` | object \| null | 藍綠之間的家數百分比（不含其他） |
| `events[].coverage.share.blue` | integer |  |
| `events[].coverage.share.green` | integer |  |
| `events[].coverage.lean` | number \| null | 藍綠家數比相對於 baseline 的 log2；0 為平常比例，正偏藍、負偏綠 |
| `events[].coverage.tilt` | string \| null | 明顯偏向的陣營（\|lean\| ≥ 0.8，約 1.75 倍，且藍綠合計 ≥ 5 家） |
| `events[].coverage.blindspot` | string[] | 盲點：幾乎沒報導的陣營（該陣營 ≤ 1 家而另一陣營 ≥ 4 家）。blue 表示藍營讀者看不到這件事 |

錯誤：`400` `at` 格式錯誤；`404` 該時間以前沒有快照；`503` 尚無任何快照。

<a id="api-v1-events-threads-suggest"></a>

### `GET /api/v1/events/threads/suggest`

**輸入時的事件串建議**

最近 14 天的新聞事件串中，關鍵字包含查詢字串的：主要關鍵字（majorTags）相符的排前面，其次依最後出現時間（新的在前）、最高爆發力排序。事件串沒有標題，tags 即其主要關鍵字。名單每 10 分鐘更新一次。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `q` | query | string | 輸入的文字（最多 60 字），例：`國慶` |
| `limit` | query | integer | 筆數，1–20，預設 `8`，例：`8` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/events/threads/suggest?q=%E5%9C%8B%E6%85%B6'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `q` | string |  |
| `days` | integer | 涵蓋的天數 |
| `threads` | object[] |  |
| `threads[].id` | integer |  |
| `threads[].tags` | string[] | 主要關鍵字 |
| `threads[].lastTime` | string (ISO 時間) | 最後出現的小時 |

<a id="api-v1-events-threads"></a>

### `GET /api/v1/events/threads`

**某一天的所有事件串**

台北時間某一天內曾出現的事件串（最多 300 個），依當天的事件排序：同一件事的事件串合併（`foldedInto`／`folded`），依當天各小時爆發力加總（`storyWeight`）排名，合併進來的事件串緊接在主事件串之後。`days` 列出所有有資料的日期。藍綠報導（`coverage`、`baseline`）的窗口是到當天結束為止的 24 小時，也就是當天整天；今天則是到現在為止的 24 小時，與 /api/v1/events 相同。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `day` | query | string | 台北日期 YYYY-MM-DD，預設今天，例：`2026-09-30` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/events/threads?day=2026-09-30'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `day` | string |  |
| `days` | string[] |  |
| `dayHours` | string (ISO 時間)[] | 當天所有有快照的小時 |
| `dayStats` | object[] | 當天每個快照小時的概況 |
| `dayStats[].hour` | string (ISO 時間) |  |
| `dayStats[].top` | number | 該小時第 1 名的爆發力 |
| `dayStats[].count` | integer | 該小時事件數 |
| `baseline` | object | 各陣營的整體基準，用來判斷單一事件的藍綠比例是否異常；其他只計排行榜用的新聞媒體 |
| `baseline.outlets` | object | 事件窗口（當天）內有發稿的媒體家數 |
| `baseline.outlets.blue` | integer |  |
| `baseline.outlets.green` | integer |  |
| `baseline.outlets.other` | integer |  |
| `baseline.articles` | object | 同窗口內各陣營文章數 |
| `baseline.articles.blue` | integer |  |
| `baseline.articles.green` | integer |  |
| `baseline.articles.other` | integer |  |
| `threads` | object[] |  |
| `threads[].id` | integer |  |
| `threads[].firstTime` | string (ISO 時間) |  |
| `threads[].lastTime` | string (ISO 時間) |  |
| `threads[].hours` | integer | 出現的小時數 |
| `threads[].majorTags` | string[] |  |
| `threads[].maxTag` | string \| null | 分數最高的標籤 |
| `threads[].maxScore` | number |  |
| `threads[].bestRank` | integer \| null | 當天的最佳名次 |
| `threads[].rankTrail` | integer \| null[] \| null | 到 trailEnd 為止 24 個快照小時的名次（最舊在前）；不在榜上的小時為 null |
| `threads[].trailEnd` | string (ISO 時間) \| null | 名次走勢的最後一小時：事件串當天最後在榜的小時 |
| `threads[].coverage` | object |  |
| `threads[].coverage.outlets` | object[] | 當天寫過此事件主要標籤的媒體，依篇數排序 |
| `threads[].coverage.outlets[].media` | string |  |
| `threads[].coverage.outlets[].camp` | string | blue／green／other |
| `threads[].coverage.articles` | integer | 報導篇數 |
| `threads[].coverage.latestPublishedAt` | string (ISO 時間) \| null | 此次統計中命中任一主要標籤的最晚刊登時間。無報導時為 null，不代表事件有新進展 |
| `threads[].coverage.camps` | object | 各陣營媒體家數 |
| `threads[].coverage.camps.blue` | integer |  |
| `threads[].coverage.camps.green` | integer |  |
| `threads[].coverage.camps.other` | integer |  |
| `threads[].coverage.share` | object \| null | 藍綠之間的家數百分比（不含其他） |
| `threads[].coverage.share.blue` | integer |  |
| `threads[].coverage.share.green` | integer |  |
| `threads[].coverage.lean` | number \| null | 藍綠家數比相對於 baseline 的 log2；0 為平常比例，正偏藍、負偏綠 |
| `threads[].coverage.tilt` | string \| null | 明顯偏向的陣營（\|lean\| ≥ 0.8，約 1.75 倍，且藍綠合計 ≥ 5 家） |
| `threads[].coverage.blindspot` | string[] | 盲點：幾乎沒報導的陣營（該陣營 ≤ 1 家而另一陣營 ≥ 4 家）。blue 表示藍營讀者看不到這件事 |
| `threads[].dayRank` | integer \| null | 這件事在當天的名次；合併進來的事件串與主事件串相同 |
| `threads[].dayWeight` | number | 這條事件串當天各上榜小時爆發力的加總 |
| `threads[].storyWeight` | number | 這件事（主事件串加上合併進來的）當天的爆發力加總，dayRank 依此排序 |
| `threads[].hoursOnDay` | integer | 當天上榜的小時數 |
| `threads[].dayTrail` | integer \| null[] \| null | 當天 00 時到 23 時各小時的名次；不在榜上的小時為 null |
| `threads[].foldedInto` | integer \| null | 若是同一件事被另開的事件串，主事件串的 id |
| `threads[].folded` | integer[] | 合併進這條主事件串的其他事件串 id |
| `threads[].news` | object[] | 當天最佳名次那一小時的代表新聞（最多 6 則；當天沒有則取整段期間），各附媒體陣營 camp |
| `threads[].news[].id` | integer \| null | 文章 id（舊資料可能為 null） |
| `threads[].news[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `threads[].news[].title` | string | 標題 |
| `threads[].news[].url` | string | 原文網址 |
| `threads[].news[].image` | string \| null | 代表圖網址 |
| `threads[].news[].camp` | string | 媒體陣營 blue／green／other（只在 /api/v1/events 回傳） |

錯誤：`400` 日期格式錯誤。

<a id="api-v1-events-threads-period"></a>

### `GET /api/v1/events/threads/period`

**過去 1、3、7 或 31 天的主要事件串**

依事件串在期間內每小時分數的總和排序，在榜越久、越前面的越重；同一則新聞被拆成不同事件串時（主要標籤過半重疊或第一個標籤相同）只留較重的一個。藍綠報導（`coverage`、`baseline`）的窗口是整段期間。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `days` | query | integer | 期間天數：1、3、7 或 31，預設 1，例：`7` |
| `limit` | query | integer | 回傳幾個事件串，1 到 12，預設 6，例：`6` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/events/threads/period?days=7'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `days` | integer |  |
| `from` | string (ISO 時間) |  |
| `to` | string (ISO 時間) |  |
| `baseline` | object | 各陣營的整體基準，用來判斷單一事件的藍綠比例是否異常；其他只計排行榜用的新聞媒體 |
| `baseline.outlets` | object | 事件窗口（期間內）內有發稿的媒體家數 |
| `baseline.outlets.blue` | integer |  |
| `baseline.outlets.green` | integer |  |
| `baseline.outlets.other` | integer |  |
| `baseline.articles` | object | 同窗口內各陣營文章數 |
| `baseline.articles.blue` | integer |  |
| `baseline.articles.green` | integer |  |
| `baseline.articles.other` | integer |  |
| `threads` | object[] |  |
| `threads[].id` | integer |  |
| `threads[].firstTime` | string (ISO 時間) |  |
| `threads[].lastTime` | string (ISO 時間) |  |
| `threads[].majorTags` | string[] |  |
| `threads[].maxTag` | string \| null | 分數最高的標籤 |
| `threads[].weight` | number | 期間內每小時分數的總和 |
| `threads[].hours` | integer | 期間內在榜的小時數 |
| `threads[].bestRank` | integer | 期間內的最佳名次 |
| `threads[].coverage` | object |  |
| `threads[].coverage.outlets` | object[] | 期間內寫過此事件主要標籤的媒體，依篇數排序 |
| `threads[].coverage.outlets[].media` | string |  |
| `threads[].coverage.outlets[].camp` | string | blue／green／other |
| `threads[].coverage.articles` | integer | 報導篇數 |
| `threads[].coverage.latestPublishedAt` | string (ISO 時間) \| null | 此次統計中命中任一主要標籤的最晚刊登時間。無報導時為 null，不代表事件有新進展 |
| `threads[].coverage.camps` | object | 各陣營媒體家數 |
| `threads[].coverage.camps.blue` | integer |  |
| `threads[].coverage.camps.green` | integer |  |
| `threads[].coverage.camps.other` | integer |  |
| `threads[].coverage.share` | object \| null | 藍綠之間的家數百分比（不含其他） |
| `threads[].coverage.share.blue` | integer |  |
| `threads[].coverage.share.green` | integer |  |
| `threads[].coverage.lean` | number \| null | 藍綠家數比相對於 baseline 的 log2；0 為平常比例，正偏藍、負偏綠 |
| `threads[].coverage.tilt` | string \| null | 明顯偏向的陣營（\|lean\| ≥ 0.8，約 1.75 倍，且藍綠合計 ≥ 5 家） |
| `threads[].coverage.blindspot` | string[] | 盲點：幾乎沒報導的陣營（該陣營 ≤ 1 家而另一陣營 ≥ 4 家）。blue 表示藍營讀者看不到這件事 |
| `threads[].news` | object[] | 期間內最佳名次那一小時的代表新聞（最多 6 則），各附媒體陣營 camp |
| `threads[].news[].id` | integer \| null | 文章 id（舊資料可能為 null） |
| `threads[].news[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `threads[].news[].title` | string | 標題 |
| `threads[].news[].url` | string | 原文網址 |
| `threads[].news[].image` | string \| null | 代表圖網址 |
| `threads[].news[].camp` | string | 媒體陣營 blue／green／other（只在 /api/v1/events 回傳） |

錯誤：`400` `days` 不是 1、3、7 或 31。

<a id="api-v1-events-threads-id"></a>

### `GET /api/v1/events/threads/{id}`

**單一事件串**

事件串的整體資訊與逐小時紀錄（最近 336 小時，即 14 天，新到舊）。`thread.history` 的鍵是台北時間 `YYYY-MM-DD HH:00:00`。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `id` | 路徑 | integer | 事件串 id（/api/v1/events 的 threadId），例：`365` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/events/threads/365'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `thread` | object |  |
| `thread.id` | integer |  |
| `thread.category` | string |  |
| `thread.firstTime` | string (ISO 時間) |  |
| `thread.lastTime` | string (ISO 時間) |  |
| `thread.hours` | integer |  |
| `thread.allTags` | string[] |  |
| `thread.majorTags` | string[] |  |
| `thread.maxTag` | string \| null |  |
| `thread.maxScore` | number |  |
| `thread.history` | {鍵: {鍵: number}} | 台北時間小時 → 標籤 → 分數 |
| `thread.combinedFrom` | integer[] | 併入本串的事件串 |
| `thread.combinedTo` | integer[] | 本串併入的事件串 |
| `thread.hoursTotal` | integer \| null |  |
| `thread.equalFirstTime` | string (ISO 時間) \| null |  |
| `thread.equalLastTime` | string (ISO 時間) \| null |  |
| `related` | integer[] | 相關事件串 id |
| `hours` | object[] |  |
| `hours[].hourStart` | string (ISO 時間) |  |
| `hours[].rank` | integer |  |
| `hours[].score` | number |  |
| `hours[].major` | string[] |  |
| `hours[].tags` | [string, number][] | [標籤, 爆發力] |
| `hours[].news` | object[] |  |
| `hours[].news[].id` | integer \| null | 文章 id（舊資料可能為 null） |
| `hours[].news[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `hours[].news[].title` | string | 標題 |
| `hours[].news[].url` | string | 原文網址 |
| `hours[].news[].image` | string \| null | 代表圖網址 |
| `hours[].news[].camp` | string | 媒體陣營 blue／green／other（只在 /api/v1/events 回傳） |

錯誤：`400` id 格式錯誤；`404` 找不到。

<a id="api-v1-events-threads-id-series"></a>

### `GET /api/v1/events/threads/{id}/series`

**事件串的每小時趨勢**

事件主要標籤（最多 6 個）以固定媒體基準重算每小時分數，歷史不足為 null；藍／綠／其他報導數則涵蓋所有媒體。前後各多 12 小時，只畫已完成小時。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `id` | 路徑 | integer | 事件串 id（/api/v1/events 的 threadId），例：`365` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/events/threads/365/series'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `threadId` | integer |  |
| `basis` | object |  |
| `basis.id` | string | 固定媒體名單版本 |
| `basis.media` | string[] |  |
| `basis.coverageFrom` | string (ISO 時間) | 所有基準來源開始收錄後的第一個完整小時 |
| `basis.validFrom` | string (ISO 時間) | 收錄開始後滿 24 小時；更早的移動平均及分數為 null |
| `tags` | string[] |  |
| `from` | string (ISO 時間) |  |
| `to` | string (ISO 時間) |  |
| `points` | object[] |  |
| `points[].t` | string (ISO 時間) |  |
| `points[].blue` | integer | 藍營傾向媒體文章數 |
| `points[].green` | integer | 綠營傾向媒體文章數 |
| `points[].other` | integer | 其他媒體文章數 |
| `points[].tags` | {鍵: object} \| null |  |
| `points[].tags.{鍵}.score` | number \| null |  |
| `points[].tags.{鍵}.rank` | integer \| null | 固定為 null |

錯誤：`400` id 格式錯誤；`404` 找不到。

<a id="api-v1-events-threads-id-coverage"></a>

### `GET /api/v1/events/threads/{id}/coverage`

**同一事件的各家標題對照**

帶有事件主要標籤的文章（最近 14 天，每個台北日最多 400 篇），依媒體與藍／綠／其他分組。`blindspot` 列出「對方陣營有報、這一方完全沒報」的陣營。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `id` | 路徑 | integer | 事件串 id（/api/v1/events 的 threadId），例：`365` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/events/threads/365/coverage'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `threadId` | integer |  |
| `majorTags` | string[] |  |
| `from` | string (ISO 時間) |  |
| `to` | string (ISO 時間) |  |
| `articles` | integer | 文章總數 |
| `outlets` | integer | 媒體數 |
| `camps` | object[] |  |
| `camps[].camp` | "blue" \| "green" \| "other" | 政治傾向分組：blue 藍營傾向、green 綠營傾向、other 其他（依管理員維護的媒體標籤，兩者都有時算藍營） |
| `camps[].label` | string |  |
| `camps[].outlets` | integer |  |
| `camps[].articles` | integer |  |
| `blindspot` | "blue" \| "green" \| "other"[] |  |
| `byOutlet` | object[] |  |
| `byOutlet[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `byOutlet[].title` | string |  |
| `byOutlet[].icon` | string \| null |  |
| `byOutlet[].camp` | "blue" \| "green" \| "other" | 政治傾向分組：blue 藍營傾向、green 綠營傾向、other 其他（依管理員維護的媒體標籤，兩者都有時算藍營） |
| `byOutlet[].articles` | object[] |  |
| `byOutlet[].articles[].id` | integer |  |
| `byOutlet[].articles[].title` | string |  |
| `byOutlet[].articles[].url` | string |  |
| `byOutlet[].articles[].image` | string \| null |  |
| `byOutlet[].articles[].publishedAt` | string (ISO 時間) |  |
| `byOutlet[].articles[].hits` | integer | 這篇文章帶了幾個事件主要標籤 |
| `byOutlet[].articles[].description` | string \| null | 媒體提供的摘要，最多 160 字；沒有或與標題重複時為 null |

錯誤：`400` id 格式錯誤；`404` 找不到。

<a id="api-v1-liveboard-scenes"></a>

### `GET /api/v1/liveboard/scenes`

**即時看板的事件與議題鏡頭**

給精簡版 /liveboard/ 的事件鏡頭與議題排行。events 是最新一小時事件快照的前 10 名，附上一份快照的名次與分數，以及帶有該事件兩個主要標籤的文章（近一小時收錄的在前，再接近 24 小時內稍早的）。boards 是近 24 小時有文章的議題排行（依近 24 小時發布的文章數，最多各 10 個）：media 為各媒體自己的議題／專題頁（每家最多 2 個；成員是頁面上列出的文章；專題頁每幾小時才重讀一次，近一小時的數字會晚到），threads 為近 24 小時出現過的跨媒體事件串，categories 與 groups 為標籤群組（分類，以及人物、政黨等群組，含子群組的標籤）。counts.day 依發布時間（近 24 小時，而不是從午夜算起，免得剛過午夜時全是 0）；hour 與 previous 依收錄時間，是到現在為止的一小時與再前一小時，因為許多文章發布後才收錄，依發布時間算的最近一小時永遠不完整。

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/liveboard/scenes'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `generatedAt` | string (ISO 時間) |  |
| `windows` | object |  |
| `windows.day` | string (ISO 時間) | 近 24 小時的起點 |
| `windows.hour` | string (ISO 時間) | 近一小時的起點 |
| `windows.previous` | string (ISO 時間) | 再前一小時的起點 |
| `eventHour` | string (ISO 時間) \| null | 事件快照的小時 |
| `events` | object[] | 最多 10 個 |
| `events[].rank` | integer |  |
| `events[].prevRank` | integer \| null | 上一份快照的名次，null 表示新上榜 |
| `events[].score` | number |  |
| `events[].prevScore` | number \| null | 上一份快照的分數 |
| `events[].major` | string[] | 主要標籤 |
| `events[].tags` | object[] | 事件聚集的關鍵字，強的在前，最多 14 個 |
| `events[].tags[].tag` | string |  |
| `events[].tags[].burst` | number | 爆發力 |
| `events[].news` | object[] | 事件的代表標題（最多 6 則），用來選出主標題與封面；brief 是報導本身 |
| `events[].news[].id` | integer \| null |  |
| `events[].news[].title` | string |  |
| `events[].news[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `events[].news[].image` | string \| null |  |
| `events[].news[].brief` | object \| null | 報導本身：媒體、時間、署名、來源與引用、標籤 |
| `events[].news[].brief.id` | integer |  |
| `events[].news[].brief.media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `events[].news[].brief.mediaTitle` | string |  |
| `events[].news[].brief.title` | string |  |
| `events[].news[].brief.url` | string |  |
| `events[].news[].brief.image` | string \| null |  |
| `events[].news[].brief.publishedAt` | string (ISO 時間) |  |
| `events[].news[].brief.tags` | string[] |  |
| `events[].news[].brief.authors` | string[] |  |
| `events[].news[].brief.attributions` | object[] |  |
| `events[].news[].brief.attributions[].media` | string |  |
| `events[].news[].brief.attributions[].name` | string |  |
| `events[].news[].brief.attributions[].country` | string |  |
| `events[].news[].brief.attributions[].countryCode` | string |  |
| `events[].news[].brief.attributions[].evidence` | string |  |
| `events[].news[].brief.attributions[].kind` | "explicit" |  |
| `events[].news[].copies` | object[] | 刊出同一篇的其他媒體 |
| `events[].news[].copies[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `events[].news[].copies[].mediaTitle` | string |  |
| `events[].news[].source` | object \| null | 比這篇早 15 分鐘以上刊出同一篇的媒體，可能的來源 |
| `events[].news[].source.id` | integer |  |
| `events[].news[].source.media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `events[].news[].source.mediaTitle` | string |  |
| `events[].news[].source.title` | string |  |
| `events[].news[].source.publishedAt` | string (ISO 時間) |  |
| `events[].href` | string \| null | 事件串頁 |
| `events[].counts` | object | 不重複的本站爬取文章數 |
| `events[].counts.day` | integer | 近 24 小時發布的文章數 |
| `events[].counts.hour` | integer | 近一小時收錄的文章數 |
| `events[].counts.previous` | integer | 再前一小時收錄的文章數 |
| `events[].counts.hours` | integer[] | 近 12 小時每小時收錄的文章數，舊的在前，最後一格即 hour |
| `events[].newest` | string (ISO 時間) \| null | 最新一篇報導的收錄時間 |
| `events[].hours` | integer \| null | 事件串累計上榜小時數 |
| `events[].rankTrail` | integer \| null[] \| null | 最近 24 份快照的名次，舊的在前，null 為不在榜上 |
| `events[].coverage` | object | 24 小時內報導的媒體與陣營，同 /api/v1/events 的 coverage |
| `events[].articles` | object[] | 近一小時收錄的文章，再接 24 小時內稍早的，各依發布時間新的在前；同一篇的轉載併在最早的一篇下，每家媒體先列兩篇，最多 8 篇 |
| `events[].articles[].id` | integer |  |
| `events[].articles[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `events[].articles[].mediaTitle` | string |  |
| `events[].articles[].title` | string |  |
| `events[].articles[].url` | string |  |
| `events[].articles[].image` | string \| null |  |
| `events[].articles[].publishedAt` | string (ISO 時間) |  |
| `events[].articles[].recent` | boolean | 近一小時收錄；false 為 24 小時內稍早 |
| `events[].articles[].tags` | string[] | 前 8 個標籤 |
| `events[].articles[].authors` | string[] | 原始作者署名（包含具名作者與機構） |
| `events[].articles[].attributions` | object[] | 原文明示的內容提供者或引用媒體及證據 |
| `events[].articles[].attributions[].media` | string |  |
| `events[].articles[].attributions[].name` | string |  |
| `events[].articles[].attributions[].country` | string |  |
| `events[].articles[].attributions[].countryCode` | string |  |
| `events[].articles[].attributions[].evidence` | string |  |
| `events[].articles[].attributions[].kind` | "explicit" |  |
| `events[].articles[].copies` | object[] | 刊出同一篇（正文相似或標題幾乎相同）的其他媒體 |
| `events[].articles[].copies[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `events[].articles[].copies[].mediaTitle` | string |  |
| `boards` | object |  |
| `boards.media` | object[] | 各媒體的議題／專題 |
| `boards.media[].key` | string | topic:、thread: 或 group: 加上 id |
| `boards.media[].title` | string | 議題名稱；事件串為主要標籤 |
| `boards.media[].href` | string | 本站頁面 |
| `boards.media[].media` | string \| null | 媒體代碼，媒體自己的議題才有 |
| `boards.media[].mediaTitle` | string \| null |  |
| `boards.media[].news` | object[] | 事件串的代表標題，用來選出主標題 |
| `boards.media[].news[].id` | integer \| null |  |
| `boards.media[].news[].title` | string |  |
| `boards.media[].news[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `boards.media[].news[].image` | string \| null |  |
| `boards.media[].news[].brief` | object | 報導本身，找不到時為 null |
| `boards.media[].news[].brief.id` | integer |  |
| `boards.media[].news[].brief.media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `boards.media[].news[].brief.mediaTitle` | string |  |
| `boards.media[].news[].brief.title` | string |  |
| `boards.media[].news[].brief.url` | string |  |
| `boards.media[].news[].brief.image` | string \| null |  |
| `boards.media[].news[].brief.publishedAt` | string (ISO 時間) |  |
| `boards.media[].news[].brief.tags` | string[] |  |
| `boards.media[].news[].brief.authors` | string[] |  |
| `boards.media[].news[].brief.attributions` | object[] |  |
| `boards.media[].news[].brief.attributions[].media` | string |  |
| `boards.media[].news[].brief.attributions[].name` | string |  |
| `boards.media[].news[].brief.attributions[].country` | string |  |
| `boards.media[].news[].brief.attributions[].countryCode` | string |  |
| `boards.media[].news[].brief.attributions[].evidence` | string |  |
| `boards.media[].news[].brief.attributions[].kind` | "explicit" |  |
| `boards.media[].keywords` | string[] | 標籤群組近 24 小時報導最多的標籤 |
| `boards.media[].latest` | object | 標籤群組或媒體議題最新的一篇報導，沒有時為 null |
| `boards.media[].latest.id` | integer |  |
| `boards.media[].latest.media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `boards.media[].latest.mediaTitle` | string |  |
| `boards.media[].latest.title` | string |  |
| `boards.media[].latest.url` | string |  |
| `boards.media[].latest.image` | string \| null |  |
| `boards.media[].latest.publishedAt` | string (ISO 時間) |  |
| `boards.media[].latest.tags` | string[] |  |
| `boards.media[].latest.authors` | string[] |  |
| `boards.media[].latest.attributions` | object[] |  |
| `boards.media[].latest.attributions[].media` | string |  |
| `boards.media[].latest.attributions[].name` | string |  |
| `boards.media[].latest.attributions[].country` | string |  |
| `boards.media[].latest.attributions[].countryCode` | string |  |
| `boards.media[].latest.attributions[].evidence` | string |  |
| `boards.media[].latest.attributions[].kind` | "explicit" |  |
| `boards.media[].major` | string[] | 事件串的主要標籤 |
| `boards.media[].counts` | object | 不重複的本站爬取文章數 |
| `boards.media[].counts.day` | integer | 近 24 小時發布的文章數 |
| `boards.media[].counts.hour` | integer | 近一小時收錄的文章數 |
| `boards.media[].counts.previous` | integer | 再前一小時收錄的文章數 |
| `boards.media[].counts.hours` | integer[] | 近 12 小時每小時收錄的文章數，舊的在前，最後一格即 hour |
| `boards.threads` | object[] | 跨媒體事件串 |
| `boards.threads[].key` | string | topic:、thread: 或 group: 加上 id |
| `boards.threads[].title` | string | 議題名稱；事件串為主要標籤 |
| `boards.threads[].href` | string | 本站頁面 |
| `boards.threads[].media` | string \| null | 媒體代碼，媒體自己的議題才有 |
| `boards.threads[].mediaTitle` | string \| null |  |
| `boards.threads[].news` | object[] | 事件串的代表標題，用來選出主標題 |
| `boards.threads[].news[].id` | integer \| null |  |
| `boards.threads[].news[].title` | string |  |
| `boards.threads[].news[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `boards.threads[].news[].image` | string \| null |  |
| `boards.threads[].news[].brief` | object | 報導本身，找不到時為 null |
| `boards.threads[].news[].brief.id` | integer |  |
| `boards.threads[].news[].brief.media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `boards.threads[].news[].brief.mediaTitle` | string |  |
| `boards.threads[].news[].brief.title` | string |  |
| `boards.threads[].news[].brief.url` | string |  |
| `boards.threads[].news[].brief.image` | string \| null |  |
| `boards.threads[].news[].brief.publishedAt` | string (ISO 時間) |  |
| `boards.threads[].news[].brief.tags` | string[] |  |
| `boards.threads[].news[].brief.authors` | string[] |  |
| `boards.threads[].news[].brief.attributions` | object[] |  |
| `boards.threads[].news[].brief.attributions[].media` | string |  |
| `boards.threads[].news[].brief.attributions[].name` | string |  |
| `boards.threads[].news[].brief.attributions[].country` | string |  |
| `boards.threads[].news[].brief.attributions[].countryCode` | string |  |
| `boards.threads[].news[].brief.attributions[].evidence` | string |  |
| `boards.threads[].news[].brief.attributions[].kind` | "explicit" |  |
| `boards.threads[].keywords` | string[] | 標籤群組近 24 小時報導最多的標籤 |
| `boards.threads[].latest` | object | 標籤群組或媒體議題最新的一篇報導，沒有時為 null |
| `boards.threads[].latest.id` | integer |  |
| `boards.threads[].latest.media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `boards.threads[].latest.mediaTitle` | string |  |
| `boards.threads[].latest.title` | string |  |
| `boards.threads[].latest.url` | string |  |
| `boards.threads[].latest.image` | string \| null |  |
| `boards.threads[].latest.publishedAt` | string (ISO 時間) |  |
| `boards.threads[].latest.tags` | string[] |  |
| `boards.threads[].latest.authors` | string[] |  |
| `boards.threads[].latest.attributions` | object[] |  |
| `boards.threads[].latest.attributions[].media` | string |  |
| `boards.threads[].latest.attributions[].name` | string |  |
| `boards.threads[].latest.attributions[].country` | string |  |
| `boards.threads[].latest.attributions[].countryCode` | string |  |
| `boards.threads[].latest.attributions[].evidence` | string |  |
| `boards.threads[].latest.attributions[].kind` | "explicit" |  |
| `boards.threads[].major` | string[] | 事件串的主要標籤 |
| `boards.threads[].counts` | object | 不重複的本站爬取文章數 |
| `boards.threads[].counts.day` | integer | 近 24 小時發布的文章數 |
| `boards.threads[].counts.hour` | integer | 近一小時收錄的文章數 |
| `boards.threads[].counts.previous` | integer | 再前一小時收錄的文章數 |
| `boards.threads[].counts.hours` | integer[] | 近 12 小時每小時收錄的文章數，舊的在前，最後一格即 hour |
| `boards.categories` | object[] | 標籤群組：分類 |
| `boards.categories[].key` | string | topic:、thread: 或 group: 加上 id |
| `boards.categories[].title` | string | 議題名稱；事件串為主要標籤 |
| `boards.categories[].href` | string | 本站頁面 |
| `boards.categories[].media` | string \| null | 媒體代碼，媒體自己的議題才有 |
| `boards.categories[].mediaTitle` | string \| null |  |
| `boards.categories[].news` | object[] | 事件串的代表標題，用來選出主標題 |
| `boards.categories[].news[].id` | integer \| null |  |
| `boards.categories[].news[].title` | string |  |
| `boards.categories[].news[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `boards.categories[].news[].image` | string \| null |  |
| `boards.categories[].news[].brief` | object | 報導本身，找不到時為 null |
| `boards.categories[].news[].brief.id` | integer |  |
| `boards.categories[].news[].brief.media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `boards.categories[].news[].brief.mediaTitle` | string |  |
| `boards.categories[].news[].brief.title` | string |  |
| `boards.categories[].news[].brief.url` | string |  |
| `boards.categories[].news[].brief.image` | string \| null |  |
| `boards.categories[].news[].brief.publishedAt` | string (ISO 時間) |  |
| `boards.categories[].news[].brief.tags` | string[] |  |
| `boards.categories[].news[].brief.authors` | string[] |  |
| `boards.categories[].news[].brief.attributions` | object[] |  |
| `boards.categories[].news[].brief.attributions[].media` | string |  |
| `boards.categories[].news[].brief.attributions[].name` | string |  |
| `boards.categories[].news[].brief.attributions[].country` | string |  |
| `boards.categories[].news[].brief.attributions[].countryCode` | string |  |
| `boards.categories[].news[].brief.attributions[].evidence` | string |  |
| `boards.categories[].news[].brief.attributions[].kind` | "explicit" |  |
| `boards.categories[].keywords` | string[] | 標籤群組近 24 小時報導最多的標籤 |
| `boards.categories[].latest` | object | 標籤群組或媒體議題最新的一篇報導，沒有時為 null |
| `boards.categories[].latest.id` | integer |  |
| `boards.categories[].latest.media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `boards.categories[].latest.mediaTitle` | string |  |
| `boards.categories[].latest.title` | string |  |
| `boards.categories[].latest.url` | string |  |
| `boards.categories[].latest.image` | string \| null |  |
| `boards.categories[].latest.publishedAt` | string (ISO 時間) |  |
| `boards.categories[].latest.tags` | string[] |  |
| `boards.categories[].latest.authors` | string[] |  |
| `boards.categories[].latest.attributions` | object[] |  |
| `boards.categories[].latest.attributions[].media` | string |  |
| `boards.categories[].latest.attributions[].name` | string |  |
| `boards.categories[].latest.attributions[].country` | string |  |
| `boards.categories[].latest.attributions[].countryCode` | string |  |
| `boards.categories[].latest.attributions[].evidence` | string |  |
| `boards.categories[].latest.attributions[].kind` | "explicit" |  |
| `boards.categories[].major` | string[] | 事件串的主要標籤 |
| `boards.categories[].counts` | object | 不重複的本站爬取文章數 |
| `boards.categories[].counts.day` | integer | 近 24 小時發布的文章數 |
| `boards.categories[].counts.hour` | integer | 近一小時收錄的文章數 |
| `boards.categories[].counts.previous` | integer | 再前一小時收錄的文章數 |
| `boards.categories[].counts.hours` | integer[] | 近 12 小時每小時收錄的文章數，舊的在前，最後一格即 hour |
| `boards.groups` | object[] | 標籤群組：人物、政黨等 |
| `boards.groups[].key` | string | topic:、thread: 或 group: 加上 id |
| `boards.groups[].title` | string | 議題名稱；事件串為主要標籤 |
| `boards.groups[].href` | string | 本站頁面 |
| `boards.groups[].media` | string \| null | 媒體代碼，媒體自己的議題才有 |
| `boards.groups[].mediaTitle` | string \| null |  |
| `boards.groups[].news` | object[] | 事件串的代表標題，用來選出主標題 |
| `boards.groups[].news[].id` | integer \| null |  |
| `boards.groups[].news[].title` | string |  |
| `boards.groups[].news[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `boards.groups[].news[].image` | string \| null |  |
| `boards.groups[].news[].brief` | object | 報導本身，找不到時為 null |
| `boards.groups[].news[].brief.id` | integer |  |
| `boards.groups[].news[].brief.media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `boards.groups[].news[].brief.mediaTitle` | string |  |
| `boards.groups[].news[].brief.title` | string |  |
| `boards.groups[].news[].brief.url` | string |  |
| `boards.groups[].news[].brief.image` | string \| null |  |
| `boards.groups[].news[].brief.publishedAt` | string (ISO 時間) |  |
| `boards.groups[].news[].brief.tags` | string[] |  |
| `boards.groups[].news[].brief.authors` | string[] |  |
| `boards.groups[].news[].brief.attributions` | object[] |  |
| `boards.groups[].news[].brief.attributions[].media` | string |  |
| `boards.groups[].news[].brief.attributions[].name` | string |  |
| `boards.groups[].news[].brief.attributions[].country` | string |  |
| `boards.groups[].news[].brief.attributions[].countryCode` | string |  |
| `boards.groups[].news[].brief.attributions[].evidence` | string |  |
| `boards.groups[].news[].brief.attributions[].kind` | "explicit" |  |
| `boards.groups[].keywords` | string[] | 標籤群組近 24 小時報導最多的標籤 |
| `boards.groups[].latest` | object | 標籤群組或媒體議題最新的一篇報導，沒有時為 null |
| `boards.groups[].latest.id` | integer |  |
| `boards.groups[].latest.media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `boards.groups[].latest.mediaTitle` | string |  |
| `boards.groups[].latest.title` | string |  |
| `boards.groups[].latest.url` | string |  |
| `boards.groups[].latest.image` | string \| null |  |
| `boards.groups[].latest.publishedAt` | string (ISO 時間) |  |
| `boards.groups[].latest.tags` | string[] |  |
| `boards.groups[].latest.authors` | string[] |  |
| `boards.groups[].latest.attributions` | object[] |  |
| `boards.groups[].latest.attributions[].media` | string |  |
| `boards.groups[].latest.attributions[].name` | string |  |
| `boards.groups[].latest.attributions[].country` | string |  |
| `boards.groups[].latest.attributions[].countryCode` | string |  |
| `boards.groups[].latest.attributions[].evidence` | string |  |
| `boards.groups[].latest.attributions[].kind` | "explicit" |  |
| `boards.groups[].major` | string[] | 事件串的主要標籤 |
| `boards.groups[].counts` | object | 不重複的本站爬取文章數 |
| `boards.groups[].counts.day` | integer | 近 24 小時發布的文章數 |
| `boards.groups[].counts.hour` | integer | 近一小時收錄的文章數 |
| `boards.groups[].counts.previous` | integer | 再前一小時收錄的文章數 |
| `boards.groups[].counts.hours` | integer[] | 近 12 小時每小時收錄的文章數，舊的在前，最後一格即 hour |

快取：60 秒。

<a id="api-v1-liveboard-videos"></a>

### `GET /api/v1/liveboard/videos`

**即時看板的 YouTube 影片鏡頭**

給精簡版 /liveboard/ 的影片鏡頭，影片資料來自有影儀表板（youtube.observe.tw）的公開 API，本站只決定歸屬。events 是 /api/v1/liveboard/scenes 前 6 名事件，各附最多 8 支近 24 小時發布、標題或說明逐字含有該事件兩個主要標籤（主要標籤少於兩個時全部）的影片，含標籤多的在前，再依觀看數。day 是近 24 小時發布、觀看數最多的影片；live 是此刻觀看人數最多的直播；兩者若含某個前幾名事件的主要標籤，event 會指出該事件。同一節目由不同頻道上傳只留一支，每個頻道先各取一支、最多兩支。觀看數（views）是有影最後看到的累計數，不是期間增量；觀看人數（live.viewers）是直播當下的同時觀看數；兩者都不與文章數混算。有影暫時無法回應時沿用上一份清單，partial 表示仍有清單缺漏。

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/liveboard/videos'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `generatedAt` | string (ISO 時間) |  |
| `source` | string | 影片資料來源 |
| `window` | object | 影片發布時間的範圍（近 24 小時） |
| `window.since` | string (ISO 時間) |  |
| `window.until` | string (ISO 時間) |  |
| `partial` | boolean | 有清單取不到，也沒有上一份可沿用 |
| `events` | object[] | 前 6 名事件與其影片 |
| `events[].href` | string \| null | 事件串頁面 |
| `events[].major` | string[] | 主要標籤 |
| `events[].videos` | object[] |  |
| `events[].videos[].id` | string | YouTube 影片 ID |
| `events[].videos[].title` | string |  |
| `events[].videos[].url` | string | YouTube 網址 |
| `events[].videos[].thumbnail` | string \| null |  |
| `events[].videos[].channel` | string | 頻道名稱 |
| `events[].videos[].channelUrl` | string \| null | 頻道的 YouTube 頁面 |
| `events[].videos[].publishedAt` | string (ISO 時間) |  |
| `events[].videos[].views` | integer \| null | 累計觀看數 |
| `events[].videos[].matched` | string[] | 影片含有的事件主要標籤（day 與 live 為其所屬事件的） |
| `events[].videos[].event` | object \| null | day 與 live：所屬的前幾名事件 |
| `events[].videos[].event.href` | string \| null | 事件串頁面 |
| `events[].videos[].event.major` | string[] | 主要標籤 |
| `events[].videos[].live` | object | 直播才有 |
| `events[].videos[].live.viewers` | integer | 此刻同時觀看數 |
| `events[].videos[].live.peak` | integer \| null | 今日最高同時觀看數 |
| `events[].videos[].live.startedAt` | string (ISO 時間) \| null | 開播時間 |
| `events[].videos[].live.trend` | integer[] | 最近幾次取樣的同時觀看數，舊的在前 |
| `day` | object[] | 近 24 小時發布、觀看數最多的影片，最多 8 支 |
| `day[].id` | string | YouTube 影片 ID |
| `day[].title` | string |  |
| `day[].url` | string | YouTube 網址 |
| `day[].thumbnail` | string \| null |  |
| `day[].channel` | string | 頻道名稱 |
| `day[].channelUrl` | string \| null | 頻道的 YouTube 頁面 |
| `day[].publishedAt` | string (ISO 時間) |  |
| `day[].views` | integer \| null | 累計觀看數 |
| `day[].matched` | string[] | 影片含有的事件主要標籤（day 與 live 為其所屬事件的） |
| `day[].event` | object \| null | day 與 live：所屬的前幾名事件 |
| `day[].event.href` | string \| null | 事件串頁面 |
| `day[].event.major` | string[] | 主要標籤 |
| `day[].live` | object | 直播才有 |
| `day[].live.viewers` | integer | 此刻同時觀看數 |
| `day[].live.peak` | integer \| null | 今日最高同時觀看數 |
| `day[].live.startedAt` | string (ISO 時間) \| null | 開播時間 |
| `day[].live.trend` | integer[] | 最近幾次取樣的同時觀看數，舊的在前 |
| `live` | object[] | 此刻觀看人數最多的直播，最多 8 場 |
| `live[].id` | string | YouTube 影片 ID |
| `live[].title` | string |  |
| `live[].url` | string | YouTube 網址 |
| `live[].thumbnail` | string \| null |  |
| `live[].channel` | string | 頻道名稱 |
| `live[].channelUrl` | string \| null | 頻道的 YouTube 頁面 |
| `live[].publishedAt` | string (ISO 時間) |  |
| `live[].views` | integer \| null | 累計觀看數 |
| `live[].matched` | string[] | 影片含有的事件主要標籤（day 與 live 為其所屬事件的） |
| `live[].event` | object \| null | day 與 live：所屬的前幾名事件 |
| `live[].event.href` | string \| null | 事件串頁面 |
| `live[].event.major` | string[] | 主要標籤 |
| `live[].live` | object | 直播才有 |
| `live[].live.viewers` | integer | 此刻同時觀看數 |
| `live[].live.peak` | integer \| null | 今日最高同時觀看數 |
| `live[].live.startedAt` | string (ISO 時間) \| null | 開播時間 |
| `live[].live.trend` | integer[] | 最近幾次取樣的同時觀看數，舊的在前 |

快取：60 秒。

## 各媒體的議題／專題

<a id="api-v1-topics-id-stories"></a>

### `GET /api/v1/topics/{id}/stories`

**議題／專題實際收錄的新聞索引**

累計原站議題／專題頁實際列出的文章，不限報導日期。依報導日期由新到舊排列，未知日期在後。已收錄文章提供本站 id；未收錄的提供原文 url。舊資料尚未還原的連結為 null。此清單不使用名稱或文章標籤推測成員，也不修改原文標籤。分頁或動態載入的文章可能尚未完整取得。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `id` | 路徑 | integer | 議題／專題 ID |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/topics/1/stories'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `id` | string |  |
| `media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `mediaTitle` | string |  |
| `title` | string |  |
| `kind` | "topic" \| "feature" \| "article" |  |
| `url` | string |  |
| `image` | string \| null |  |
| `articleId` | integer \| null | 專題頁本身的文章 ID；透過文章 content API 取得內文與圖片 |
| `checkedAt` | string (ISO 時間) \| null |  |
| `total` | integer |  |
| `stories` | object[] |  |
| `stories[].key` | string |  |
| `stories[].title` | string |  |
| `stories[].url` | string \| null |  |
| `stories[].id` | integer \| null |  |
| `stories[].date` | string (ISO 時間) \| null |  |
| `stories[].description` | string \| null |  |
| `stories[].image` | string \| null |  |
| `stories[].tags` | string[] |  |
| `stories[].authors` | string[] |  |

錯誤：`400` id 格式錯誤；`404` 找不到。

<a id="api-v1-topics"></a>

### `GET /api/v1/topics`

**各媒體的議題／專題**

`kind=topic`（預設）為議題：持續增加新聞的集合；`kind=feature` 為專題：一次性的新聞包（長文、微網站或一次發完的系列）。媒體入口有宣告者依宣告，其餘依專題頁所列新聞的日期判定。不給 `media`：跨媒體合併的議題流（`feed`，依最後更新新到舊，附站內相關報導 `coverage`，不含已停更與更新時間不明者；開始追蹤前已上架的議題有新報導也會列入）與各媒體最近更新的議題（`media`）。給 `media`：只回該媒體最近更新的議題（同樣附 `coverage`），子議題列在上層議題的 `children`。給 `tag` 或 `q`（且不給 `media`）：依 kind，回所有媒體帶這個標籤／名稱含這段文字的同類型上層項目（含已停更，不附 coverage），依媒體分組：符合數多的媒體在前，同一媒體依最後更新新到舊、更新時間不明者在後。不給 `media` 時都附 `tags`：指定 kind 的未停更上層項目名稱中最常見的站內標籤（依媒體家數，前 40 個）。所有列表依最後更新（`updatedAt`）排序：議題頁上最新一則報導的時間；沒有報導日期的用本站首次發現時間（backlog 則為不明，排最後）。每小時 :50 檢查官方入口，`check` 顯示各媒體檢查狀態；部分入口失敗時保留成功結果與既有資料。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `kind` | query | "topic" \| "feature" | topic 議題（預設）或 feature 專題，例：`feature` |
| `media` | query | string | 只取這家媒體（須為有追蹤議題的媒體），例：`pts` |
| `limit` | query | integer | 筆數：有 media 時預設 20、最多 200；否則為 feed 筆數，預設 60、最多 120，例：`20` |
| `per` | query | integer | 沒給 media 時，每家媒體附幾則最近議題，1–10，預設 `4`，例：`2` |
| `tag` | query | string | 只取指定 kind 中名稱對應到這個站內標籤的項目（跨媒體），例：`核電` |
| `q` | query | string | 只取指定 kind 中名稱含這段文字的項目（不分大小寫，最多 50 字；跨媒體），例：`選舉` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/topics?limit=20'
```

回應（不給 media）：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `kind` | "topic" \| "feature" |  |
| `media` | object[] |  |
| `media[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `media[].title` | string |  |
| `media[].icon` | string \| null |  |
| `media[].link` | string | 媒體議題列表頁 |
| `media[].check` | object |  |
| `media[].check.checkedAt` | string (ISO 時間) \| null | 最近一次完成檢查時間 |
| `media[].check.lastSuccessAt` | string (ISO 時間) \| null | 最近一次所有入口成功的時間 |
| `media[].check.status` | string | ok、partial、failed、running 或 pending |
| `media[].check.fetched` | integer | 本次取得的去重專題數 |
| `media[].check.stale` | boolean | 超過三小時未完整更新，或尚未成功 |
| `media[].check.sources` | object[] | 最近一次完成檢查的各入口結果 |
| `media[].check.sources[].url` | string | 媒體官方的議題／專題列表入口 |
| `media[].check.sources[].kind` | "topic" \| "feature" \| "auto" | 入口宣告的類型：topic 議題、feature 專題、auto 依新聞日期判定 |
| `media[].check.sources[].items` | integer | 本次取得的項目數 |
| `media[].check.sources[].pages` | integer | 有分頁時實際讀到第幾頁 |
| `media[].check.sources[].error` | string | 入口失敗或部分項目失敗的原因 |
| `media[].check.error` | string | 整次檢查失敗時的錯誤訊息 |
| `media[].count` | integer | 該媒體累計追蹤到的 kind 類項目數 |
| `media[].counts` | object | 該媒體累計追蹤到的議題與專題數 |
| `media[].counts.topic` | integer | 累計議題數 |
| `media[].counts.feature` | integer | 累計專題數 |
| `media[].latest` | object \| null |  |
| `media[].latest.id` | string | 議題 id |
| `media[].latest.time` | string (ISO 時間) | 首次看到的時間 |
| `media[].latest.backlog` | boolean | true 表示開始追蹤該入口時就已上架（或在列表第二頁之後），time 只是開始追蹤的時間 |
| `media[].latest.title` | string | 議題名稱 |
| `media[].latest.url` | string | 媒體的專題頁網址 |
| `media[].latest.image` | string \| null |  |
| `media[].latest.kind` | "topic" \| "feature" | topic 議題（持續增加新聞）、feature 專題（一次性的新聞包） |
| `media[].latest.status` | "active" \| "ended" | active；ended＝已停更（議題最新一則新聞超過 90 天） |
| `media[].latest.sponsored` | boolean | 媒體標示為廣告／品牌合作 |
| `media[].latest.parentId` | integer \| null | 上層議題 id（子議題）；與 id 不同，為數字 |
| `media[].latest.storyFirstAt` | string (ISO 時間) \| null | 專題頁所列新聞中最早一則的日期 |
| `media[].latest.storyLastAt` | string (ISO 時間) \| null | 專題頁所列新聞中最新一則的日期 |
| `media[].latest.updatedAt` | string (ISO 時間) \| null | 最後更新：有 storyLastAt 用 storyLastAt，否則非 backlog 用 time（首次看到）；backlog 又沒有報導日期者為 null（更新時間不明）。所有列表依此新到舊排序，null 在最後 |
| `media[].latest.storyCount` | integer \| null | 專題頁所列新聞數 |
| `media[].latest.tags` | string[] | 從議題名稱比對到的站內標籤（只看名稱，不需近期有報導；比對不到為空陣列） |
| `media[].recent` | object[] |  |
| `media[].recent[].id` | string | 議題 id |
| `media[].recent[].time` | string (ISO 時間) | 首次看到的時間 |
| `media[].recent[].backlog` | boolean | true 表示開始追蹤該入口時就已上架（或在列表第二頁之後），time 只是開始追蹤的時間 |
| `media[].recent[].title` | string | 議題名稱 |
| `media[].recent[].url` | string | 媒體的專題頁網址 |
| `media[].recent[].image` | string \| null |  |
| `media[].recent[].kind` | "topic" \| "feature" | topic 議題（持續增加新聞）、feature 專題（一次性的新聞包） |
| `media[].recent[].status` | "active" \| "ended" | active；ended＝已停更（議題最新一則新聞超過 90 天） |
| `media[].recent[].sponsored` | boolean | 媒體標示為廣告／品牌合作 |
| `media[].recent[].parentId` | integer \| null | 上層議題 id（子議題）；與 id 不同，為數字 |
| `media[].recent[].storyFirstAt` | string (ISO 時間) \| null | 專題頁所列新聞中最早一則的日期 |
| `media[].recent[].storyLastAt` | string (ISO 時間) \| null | 專題頁所列新聞中最新一則的日期 |
| `media[].recent[].updatedAt` | string (ISO 時間) \| null | 最後更新：有 storyLastAt 用 storyLastAt，否則非 backlog 用 time（首次看到）；backlog 又沒有報導日期者為 null（更新時間不明）。所有列表依此新到舊排序，null 在最後 |
| `media[].recent[].storyCount` | integer \| null | 專題頁所列新聞數 |
| `media[].recent[].tags` | string[] | 從議題名稱比對到的站內標籤（只看名稱，不需近期有報導；比對不到為空陣列） |
| `feed` | object[] |  |
| `feed[].id` | string | 議題 id |
| `feed[].time` | string (ISO 時間) | 首次看到的時間 |
| `feed[].backlog` | boolean | true 表示開始追蹤該入口時就已上架（或在列表第二頁之後），time 只是開始追蹤的時間 |
| `feed[].title` | string | 議題名稱 |
| `feed[].url` | string | 媒體的專題頁網址 |
| `feed[].image` | string \| null |  |
| `feed[].kind` | "topic" \| "feature" | topic 議題（持續增加新聞）、feature 專題（一次性的新聞包） |
| `feed[].status` | "active" \| "ended" | active；ended＝已停更（議題最新一則新聞超過 90 天） |
| `feed[].sponsored` | boolean | 媒體標示為廣告／品牌合作 |
| `feed[].parentId` | integer \| null | 上層議題 id（子議題）；與 id 不同，為數字 |
| `feed[].storyFirstAt` | string (ISO 時間) \| null | 專題頁所列新聞中最早一則的日期 |
| `feed[].storyLastAt` | string (ISO 時間) \| null | 專題頁所列新聞中最新一則的日期 |
| `feed[].updatedAt` | string (ISO 時間) \| null | 最後更新：有 storyLastAt 用 storyLastAt，否則非 backlog 用 time（首次看到）；backlog 又沒有報導日期者為 null（更新時間不明）。所有列表依此新到舊排序，null 在最後 |
| `feed[].storyCount` | integer \| null | 專題頁所列新聞數 |
| `feed[].tags` | string[] | 從議題名稱比對到的站內標籤（只看名稱，不需近期有報導；比對不到為空陣列） |
| `feed[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `feed[].mediaTitle` | string |  |
| `feed[].icon` | string \| null |  |
| `feed[].mediaImage` | string \| null |  |
| `feed[].coverage` | object \| null | 站內相關報導；比對不到站內標籤時為 null |
| `feed[].coverage.tags` | string[] | 議題對應到的站內標籤 |
| `feed[].coverage.basis` | string | title＝從議題名稱比對到的標籤；page＝議題名稱比對不到時，該媒體專題頁所列自家文章共有的標籤 |
| `feed[].coverage.count` | integer | 過去 3 天同時帶有這些標籤的文章數 |
| `feed[].coverage.capped` | boolean | count 達上限 500 |
| `feed[].coverage.mediaCount` | integer |  |
| `feed[].coverage.latest` | object[] |  |
| `feed[].coverage.latest[].id` | integer |  |
| `feed[].coverage.latest[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `feed[].coverage.latest[].mediaTitle` | string |  |
| `feed[].coverage.latest[].title` | string |  |
| `feed[].coverage.latest[].url` | string |  |
| `feed[].coverage.latest[].time` | string (ISO 時間) |  |
| `tags` | object[] | 指定 kind 最常見的標籤 |
| `tags[].tag` | string |  |
| `tags[].media` | integer | 有議題或專題帶這個標籤的媒體家數 |
| `tags[].topic` | integer | 帶這個標籤的議題數 |
| `tags[].feature` | integer | 帶這個標籤的專題數 |

回應（給 tag 或 q（不給 media））：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `kind` | "topic" \| "feature" |  |
| `tag` | string \| null |  |
| `q` | string \| null |  |
| `total` | integer | 符合的項目數 |
| `mediaCount` | integer | 符合的媒體家數 |
| `counts` | object |  |
| `counts.topic` | integer | 符合的議題數 |
| `counts.feature` | integer | 符合的專題數 |
| `topics` | object[] | 依媒體分組；limit 預設 300、最多 500 |
| `topics[].id` | string | 議題 id |
| `topics[].time` | string (ISO 時間) | 首次看到的時間 |
| `topics[].backlog` | boolean | true 表示開始追蹤該入口時就已上架（或在列表第二頁之後），time 只是開始追蹤的時間 |
| `topics[].title` | string | 議題名稱 |
| `topics[].url` | string | 媒體的專題頁網址 |
| `topics[].image` | string \| null |  |
| `topics[].kind` | "topic" \| "feature" | topic 議題（持續增加新聞）、feature 專題（一次性的新聞包） |
| `topics[].status` | "active" \| "ended" | active；ended＝已停更（議題最新一則新聞超過 90 天） |
| `topics[].sponsored` | boolean | 媒體標示為廣告／品牌合作 |
| `topics[].parentId` | integer \| null | 上層議題 id（子議題）；與 id 不同，為數字 |
| `topics[].storyFirstAt` | string (ISO 時間) \| null | 專題頁所列新聞中最早一則的日期 |
| `topics[].storyLastAt` | string (ISO 時間) \| null | 專題頁所列新聞中最新一則的日期 |
| `topics[].updatedAt` | string (ISO 時間) \| null | 最後更新：有 storyLastAt 用 storyLastAt，否則非 backlog 用 time（首次看到）；backlog 又沒有報導日期者為 null（更新時間不明）。所有列表依此新到舊排序，null 在最後 |
| `topics[].storyCount` | integer \| null | 專題頁所列新聞數 |
| `topics[].tags` | string[] | 從議題名稱比對到的站內標籤（只看名稱，不需近期有報導；比對不到為空陣列） |
| `topics[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `topics[].mediaTitle` | string |  |
| `topics[].icon` | string \| null |  |
| `tags` | object[] | 指定 kind 最常見的標籤 |
| `tags[].tag` | string |  |
| `tags[].media` | integer | 有議題或專題帶這個標籤的媒體家數 |
| `tags[].topic` | integer | 帶這個標籤的議題數 |
| `tags[].feature` | integer | 帶這個標籤的專題數 |

回應（給 media）：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `kind` | "topic" \| "feature" |  |
| `title` | string |  |
| `link` | string |  |
| `mediaImage` | string \| null |  |
| `check` | object |  |
| `check.checkedAt` | string (ISO 時間) \| null | 最近一次完成檢查時間 |
| `check.lastSuccessAt` | string (ISO 時間) \| null | 最近一次所有入口成功的時間 |
| `check.status` | string | ok、partial、failed、running 或 pending |
| `check.fetched` | integer | 本次取得的去重專題數 |
| `check.stale` | boolean | 超過三小時未完整更新，或尚未成功 |
| `check.sources` | object[] | 最近一次完成檢查的各入口結果 |
| `check.sources[].url` | string | 媒體官方的議題／專題列表入口 |
| `check.sources[].kind` | "topic" \| "feature" \| "auto" | 入口宣告的類型：topic 議題、feature 專題、auto 依新聞日期判定 |
| `check.sources[].items` | integer | 本次取得的項目數 |
| `check.sources[].pages` | integer | 有分頁時實際讀到第幾頁 |
| `check.sources[].error` | string | 入口失敗或部分項目失敗的原因 |
| `check.error` | string | 整次檢查失敗時的錯誤訊息 |
| `count` | integer | 該媒體累計追蹤到的 kind 類項目數 |
| `counts` | object | 該媒體累計追蹤到的議題與專題數 |
| `counts.topic` | integer | 累計議題數 |
| `counts.feature` | integer | 累計專題數 |
| `topics` | object[] |  |
| `topics[].id` | string | 議題 id |
| `topics[].time` | string (ISO 時間) | 首次看到的時間 |
| `topics[].backlog` | boolean | true 表示開始追蹤該入口時就已上架（或在列表第二頁之後），time 只是開始追蹤的時間 |
| `topics[].title` | string | 議題名稱 |
| `topics[].url` | string | 媒體的專題頁網址 |
| `topics[].image` | string \| null |  |
| `topics[].kind` | "topic" \| "feature" | topic 議題（持續增加新聞）、feature 專題（一次性的新聞包） |
| `topics[].status` | "active" \| "ended" | active；ended＝已停更（議題最新一則新聞超過 90 天） |
| `topics[].sponsored` | boolean | 媒體標示為廣告／品牌合作 |
| `topics[].parentId` | integer \| null | 上層議題 id（子議題）；與 id 不同，為數字 |
| `topics[].storyFirstAt` | string (ISO 時間) \| null | 專題頁所列新聞中最早一則的日期 |
| `topics[].storyLastAt` | string (ISO 時間) \| null | 專題頁所列新聞中最新一則的日期 |
| `topics[].updatedAt` | string (ISO 時間) \| null | 最後更新：有 storyLastAt 用 storyLastAt，否則非 backlog 用 time（首次看到）；backlog 又沒有報導日期者為 null（更新時間不明）。所有列表依此新到舊排序，null 在最後 |
| `topics[].storyCount` | integer \| null | 專題頁所列新聞數 |
| `topics[].tags` | string[] | 從議題名稱比對到的站內標籤（只看名稱，不需近期有報導；比對不到為空陣列） |
| `topics[].coverage` | object \| null | 站內相關報導；比對不到站內標籤時為 null |
| `topics[].coverage.tags` | string[] | 議題對應到的站內標籤 |
| `topics[].coverage.basis` | string | title＝從議題名稱比對到的標籤；page＝議題名稱比對不到時，該媒體專題頁所列自家文章共有的標籤 |
| `topics[].coverage.count` | integer | 過去 3 天同時帶有這些標籤的文章數 |
| `topics[].coverage.capped` | boolean | count 達上限 500 |
| `topics[].coverage.mediaCount` | integer |  |
| `topics[].coverage.latest` | object[] |  |
| `topics[].coverage.latest[].id` | integer |  |
| `topics[].coverage.latest[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `topics[].coverage.latest[].mediaTitle` | string |  |
| `topics[].coverage.latest[].title` | string |  |
| `topics[].coverage.latest[].url` | string |  |
| `topics[].coverage.latest[].time` | string (ISO 時間) |  |
| `topics[].children` | object[] | 子議題（不分 kind，不附 coverage） |
| `topics[].children[].id` | string | 議題 id |
| `topics[].children[].time` | string (ISO 時間) | 首次看到的時間 |
| `topics[].children[].backlog` | boolean | true 表示開始追蹤該入口時就已上架（或在列表第二頁之後），time 只是開始追蹤的時間 |
| `topics[].children[].title` | string | 議題名稱 |
| `topics[].children[].url` | string | 媒體的專題頁網址 |
| `topics[].children[].image` | string \| null |  |
| `topics[].children[].kind` | "topic" \| "feature" | topic 議題（持續增加新聞）、feature 專題（一次性的新聞包） |
| `topics[].children[].status` | "active" \| "ended" | active；ended＝已停更（議題最新一則新聞超過 90 天） |
| `topics[].children[].sponsored` | boolean | 媒體標示為廣告／品牌合作 |
| `topics[].children[].parentId` | integer \| null | 上層議題 id（子議題）；與 id 不同，為數字 |
| `topics[].children[].storyFirstAt` | string (ISO 時間) \| null | 專題頁所列新聞中最早一則的日期 |
| `topics[].children[].storyLastAt` | string (ISO 時間) \| null | 專題頁所列新聞中最新一則的日期 |
| `topics[].children[].updatedAt` | string (ISO 時間) \| null | 最後更新：有 storyLastAt 用 storyLastAt，否則非 backlog 用 time（首次看到）；backlog 又沒有報導日期者為 null（更新時間不明）。所有列表依此新到舊排序，null 在最後 |
| `topics[].children[].storyCount` | integer \| null | 專題頁所列新聞數 |
| `topics[].children[].tags` | string[] | 從議題名稱比對到的站內標籤（只看名稱，不需近期有報導；比對不到為空陣列） |

錯誤：`400` kind 不是 topic 或 feature；`404` 該媒體沒有追蹤議題。

## 媒體與爬蟲狀態

<a id="api-v1-media-media-keywords"></a>

### `GET /api/v1/media/{media}/keywords`

**媒體報導關鍵字**

統計期間內最新最多 2000 篇的標籤與標題關鍵詞，排除新聞分類與通用詞；每篇每詞計一次。標題詞彙沿用近 7 天跨媒體標籤字典。與文章列表分頁無關。每個詞另與同類別排行榜基準媒體（不含本站）同期的報導比例比較：至少 3 篇且比例達同類媒體 3 倍以上者標為 distinctive。同類比較每個期間快取 10 分鐘，尚未算好時 comparison 為 null。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `media` | 路徑 | string | 媒體代碼，例：`rti` |
| `hours` | query | integer | 回溯刊登小時，1–168，預設 `168` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/media/rti/keywords'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `media` | string |  |
| `hours` | integer |  |
| `from` | string (ISO 時間) |  |
| `to` | string (ISO 時間) |  |
| `sampledArticles` | integer | 實際取樣文章數 |
| `capped` | boolean | 期間文章超過 2000 篇，僅取最新文章 |
| `comparison` | object \| null | 同類媒體基準；尚未算好時為 null |
| `comparison.group` | string | 比較的排行榜基準類別，例如 news、3c；本站類別沒有基準時用 news |
| `comparison.articles` | integer | 同類媒體的文章數 |
| `comparison.media` | integer | 同類媒體家數 |
| `terms` | object[] |  |
| `terms[].label` | string |  |
| `terms[].count` | integer | 包含此詞的文章數 |
| `terms[].share` | number | 包含此詞的文章占取樣文章的比例 |
| `terms[].peerShare` | number \| null | 同類媒體同期包含此詞的文章比例 |
| `terms[].distinctive` | boolean | 本站報導比例明顯高於同類媒體（至少 3 篇且達 3 倍） |

錯誤：`400` 參數無效；`404` 媒體不存在。

快取：2 分鐘。

<a id="api-v1-media-media-content"></a>

### `GET /api/v1/media/{media}/content`

**媒體內文庫列表**

以文章 id 遞減分頁；僅回傳內文狀態與長度，單篇內文另由 content API 取得。google_news 與 dongtaiwang 列出經該來源發現的文章；sourceKind 為 discovery、publisher 為 null，每篇文章仍歸屬原刊登媒體。discoverySources 記錄發現來源及網址。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `media` | 路徑 | string | 媒體代碼，例：`cna` |
| `limit` | query | integer | 每頁筆數，1–100，預設 `40` |
| `cursor` | query | string | 上一頁 nextCursor |
| `q` | query | string | 標題、摘要或完整標籤關鍵字（最多 60 字元） |
| `hours` | query | integer | 僅列出近幾小時刊登的文章；省略則不限時間，1–168 |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/media/cna/content'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `media` | string |  |
| `title` | string |  |
| `generatedAt` | string (ISO 時間) | 這份文章列表的產生時間 |
| `sourceKind` | "discovery" \| "publisher" | discovery 為文章發現來源；publisher 為刊登媒體 |
| `publisher` | object \| null |  |
| `publisher.media` | string |  |
| `publisher.name` | string |  |
| `publisher.country` | string |  |
| `publisher.countryCode` | string |  |
| `limit` | integer |  |
| `count` | integer |  |
| `nextCursor` | string \| null |  |
| `articles` | object[] |  |
| `articles[].id` | integer |  |
| `articles[].media` | string |  |
| `articles[].mediaTitle` | string |  |
| `articles[].title` | string |  |
| `articles[].url` | string |  |
| `articles[].image` | string \| null |  |
| `articles[].publishedAt` | string (ISO 時間) | 排序用時間；若另有 publishedDate，刊期只有日精度，不代表確知時分 |
| `articles[].publishedDate` | string | 經官方證據核實的日期；原站未公開發刊時分 |
| `articles[].publishedDatePrecision` | "day" |  |
| `articles[].tags` | string[] |  |
| `articles[].description` | string \| null |  |
| `articles[].summary` | string \| null | 媒體提供的獨立摘要；無摘要時為 null，不從正文自動生成 |
| `articles[].summarySource` | string \| null | 摘要依據：article:selector、jsonld:abstract、meta:summary、meta:description、meta:og:description、feed:description 或 feed:summary |
| `articles[].authors` | string[] |  |
| `articles[].publisher` | object |  |
| `articles[].publisher.media` | string |  |
| `articles[].publisher.name` | string |  |
| `articles[].publisher.country` | string |  |
| `articles[].publisher.countryCode` | string |  |
| `articles[].discoverySources` | object[] |  |
| `articles[].discoverySources[].media` | string | 文章發現來源代碼，非刊登媒體 |
| `articles[].discoverySources[].title` | string | 發現來源名稱 |
| `articles[].discoverySources[].url` | string | 實際發現文章的公開頁面網址 |
| `articles[].discoverySources[].discoveredAt` | string (ISO 時間) | 首次經此來源發現文章的時間，不取代刊登時間 |
| `articles[].collections` | object[] | 單篇內文回傳原站清單中實際收錄此文章的議題與專題，不限日期；self 為 true 的專題即此文章本身 |
| `articles[].collections[].id` | string |  |
| `articles[].collections[].media` | string |  |
| `articles[].collections[].title` | string |  |
| `articles[].collections[].kind` | "topic" \| "feature" |  |
| `articles[].collections[].self` | boolean | 此文章就是該專題頁本身 |
| `articles[].bodyStatus` | string |  |
| `articles[].bodyChars` | integer |  |
| `articles[].contentFetchedAt` | string (ISO 時間) \| null |  |

錯誤：`400` 參數無效；`404` 媒體不存在。

快取：1 分鐘。

<a id="api-v1-media"></a>

### `GET /api/v1/media`

**所有媒體代碼與名稱**

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/media'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `{鍵}.title` | string \| null | 媒體名稱 |
| `{鍵}.icon` | string \| null | 本站圖示為 192×192 PNG。後端取圖見 /api/v1/media/{media}/identity |
| `{鍵}.camp` | "blue" \| "green" \| "other" | 政治傾向分組：blue 藍營傾向、green 綠營傾向、other 其他（依管理員維護的媒體標籤，兩者都有時算藍營） |

<a id="api-v1-media-media-identity"></a>

### `GET /api/v1/media/{media}/identity`

**媒體識別資料與圖片版本**

不含立場分類。圖示缺少或無法驗證時顯示 shortName。跨站呈現與下載圖卡須自行確認權利。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `media` | 路徑 | string | 媒體代碼，例：`udn` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/media/udn/identity'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `name` | string | 媒體名稱 |
| `shortName` | string | 未收錄簡稱時沿用名稱 |
| `wordmark` | string \| null | 獨立文字標誌網址，目前均為 null |
| `icon` | object \| null | 未收錄時為 null |
| `icon.url` | string | 含版本的本站相對路徑 |
| `icon.revision` | string | PNG 的 SHA-256 前 12 碼 |
| `icon.format` | string | image/png |
| `icon.width` | integer | 192 px |
| `icon.height` | integer | 192 px |
| `icon.dark` | "original" \| "invert" \| "outline" | 深色底建議使用原色、反相或淡描邊 |
| `icon.source` | string | 來源網址 |
| `icon.fetchedAt` | string | 來源擷取日期 |
| `rights` | string | 識別用途與權利限制 |

錯誤：`404` 未知媒體。

<a id="api-v1-media-media-icon"></a>

### `GET /api/v1/media/{media}/icon`

**後端取得媒體識別圖**

沿用 API 限流。只接受 HTTP 200、image/png 且版本相符的圖檔。版本失效時用 Cache-Control: no-cache 重新驗證識別資料一次。仍失敗或遇驗證頁時請改用簡稱。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `media` | 路徑 | string | 媒體代碼，例：`udn` |
| `v` | query | string | 識別資料的 revision |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/media/udn/icon'
```

錯誤：`404` 未知媒體、缺圖或版本不符；`503` 圖檔暫時無法提供。

<a id="api-v1-media-media"></a>

### `GET /api/v1/media/{media}`

**單一媒體最近的文章與熱門標籤**

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `media` | 路徑 | string | 媒體代碼，例：`cna` |
| `hours` | query | integer | 往前幾小時，1–168，預設 `24`，例：`24` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/media/cna'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `title` | string |  |
| `icon` | string \| null |  |
| `hours` | integer |  |
| `articleCount` | integer | 期間內文章數（最多計 200） |
| `topTags` | object[] | 最多 50 個 |
| `topTags[].tag` | string |  |
| `topTags[].count` | integer |  |
| `articles` | object[] | 最新 60 篇 |
| `articles[].id` | integer |  |
| `articles[].title` | string |  |
| `articles[].url` | string |  |
| `articles[].image` | string \| null |  |
| `articles[].publishedAt` | string (ISO 時間) |  |
| `articles[].tags` | string[] |  |

錯誤：`404` 未知媒體。

<a id="api-v1-media-traffic-comparison"></a>

### `GET /api/v1/media-traffic-comparison`

**本站爬蟲跨月收錄量**

依台北時間發布月份統計本站自行抓取（source=own）的文章，排除發布日期待定與未來文章，不限正文狀態。包含新聞來源清單與媒體目錄的所有來源，供介面對照原始 Similarweb 月份資料；本端點不提供流量數字。月份升冪排列，從參考表最舊月份延續至當月；連續區間最多保留近 24 個月，另保留較早的原表月份。當月只統計截至 generatedAt 的資料。早於首次收錄月份的正數是補收舊文章，並非完整歷史月；零筆也不代表當時沒有發稿。發現來源透過關聯統計原媒體文章，不改變文章歸屬，跨來源加總時應排除 discovery 避免重複計算。

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/media-traffic-comparison'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `generatedAt` | string (ISO 時間) | 統計產生時間；所有月份均為此時間點的已收錄資料 |
| `collectionStartedAt` | string (ISO 時間) \| null | 本站自行抓取文章的最早收錄時間；不含 legacy 匯入，沒有紀錄時為 null |
| `months` | string[] | 可用比較月份，升冪排列 |
| `media` | object[] |  |
| `media[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `media[].sourceKind` | "publisher" \| "discovery" | publisher 為原刊登媒體；discovery 為文章發現來源 |
| `media[].firstAcquiredAt` | string (ISO 時間) \| null | 刊登媒體為首次自行抓取時間，發現來源為首次發現時間；不受月份範圍限制，從未收錄為 null |
| `media[].monthly` | object[] | 每個可用月份皆有一筆；無文章時回傳 0，不以 null 取代已知筆數 |
| `media[].monthly[].month` | string | 對應 months 的台北發布月份 |
| `media[].monthly[].articles` | integer | 目前資料庫中該來源、該發布月的文章數；0 表示零筆已收錄文章，不保證歷史收錄完整 |

快取：5 分鐘。

<a id="api-v1-media-stats"></a>

### `GET /api/v1/media-stats`

**各媒體收錄量與爬蟲狀態**

列出已登錄媒體，包含未啟用抓取與僅作為引用來源者，排除重複代碼。發現來源的個別列依文章關聯計量；全站文章總數僅計原刊登媒體，避免重複計算。today 為台北時間今天 0 點起。status：ok 正常、stale 太久沒有新文章、failing 近 3 小時爬取全部失敗、disabled 未啟用定期抓取（含停用）。

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/media-stats'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `generatedAt` | string (ISO 時間) |  |
| `todayStart` | string (ISO 時間) |  |
| `summaryWindow` | object |  |
| `summaryWindow.since` | string (ISO 時間) |  |
| `summaryWindow.until` | string (ISO 時間) |  |
| `summaryWindow.hours` | integer | 摘要統計窗口，168 小時 |
| `summaryWindow.basis` | string | 以出版時間界定窗口，published_at |
| `totals` | object |  |
| `totals.today` | integer |  |
| `totals.last24h` | integer |  |
| `totals.publishingMedia24h` | integer |  |
| `totals.pendingDate` | integer |  |
| `totals.activeSources` | integer |  |
| `totals.disabledSources` | integer |  |
| `totals.taggedShare24h` | number | 24 小時內有標籤的文章比例（0–1） |
| `totals.statusCounts` | {鍵: integer} |  |
| `media` | object[] |  |
| `media[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `media[].title` | string |  |
| `media[].icon` | string \| null |  |
| `media[].sourceKind` | "discovery" \| "publisher" | discovery 為文章發現來源，篇數透過關聯計算；publisher 為刊登媒體，全站文章總數不重複計入發現來源 |
| `media[].category` | string \| null | 排行與報導關鍵字比較用的分析群組代碼（例如 news、3c），不是媒體標籤 |
| `media[].categoryLabel` | string \| null | 分析群組名稱 |
| `media[].labels` | object[] | 媒體標籤，來自網站雷達（媒體各網域目前顯示的標籤聯集，不含政治傾向）；藍綠傾向另見 camp |
| `media[].labels[].key` | string | 標籤名稱，也是 /media/?tag= 的值 |
| `media[].labels[].label` | string |  |
| `media[].tagDomains` | string[] | 標籤所依據的網域；到 https://site.observe.tw/site/<網域>/#tags 投票或管理 |
| `media[].camp` | "blue" \| "green" \| "other" | 政治傾向分組：blue 藍營傾向、green 綠營傾向、other 其他（依管理員維護的媒體標籤，兩者都有時算藍營） |
| `media[].schedule` | string | 爬取頻率；hourly 或 every N min；未啟用時為 off |
| `media[].crawlSchedule` | object |  |
| `media[].crawlSchedule.intervalMinutes` | number \| null | 實際逐媒體最小巡查間隔（分鐘） |
| `media[].crawlSchedule.reason` | string | 調整依據 |
| `media[].crawlSchedule.reviewedAt` | string (ISO 時間) | 排程評估時間 |
| `media[].crawlSchedule.nextEligibleAt` | string (ISO 時間) \| null | 最早可巡查時間；不是佇列保證開始時間 |
| `media[].crawlSchedule.lastStartedAt` | string (ISO 時間) \| null |  |
| `media[].crawlSchedule.running` | boolean |  |
| `media[].crawlHealth` | object |  |
| `media[].crawlHealth.runs24h` | integer | 近24小時已完成巡查與內文抓取次數 |
| `media[].crawlHealth.failures24h` | integer | 含部分失敗的有錯誤執行次數 |
| `media[].crawlHealth.lastFailureAt` | string (ISO 時間) \| null |  |
| `media[].country` | string | 媒體營運／在地發行版本的國家或地區，不是報導發生地 |
| `media[].countryCode` | string | 國家或地區代碼；INT 跨國、ZZ 待確認 |
| `media[].scope` | object \| null |  |
| `media[].scope.scope` | "tw" \| "tw-foreign" \| "intl-zh" \| "cn" \| "hkmo" \| "sgmy" \| "overseas-zh" \| "zh-special" \| "foreign" | 本站實際收錄版本主要服務的讀者範圍 |
| `media[].scope.scopeLabel` | string |  |
| `media[].scope.language` | "zh-Hant" \| "zh-Hans" \| "en" \| "ja" | 收錄版本的文字 |
| `media[].scope.languageLabel` | string |  |
| `media[].scope.coverage` | string \| null | 實際收錄範圍與歷史差異，例如只收某個頻道或版本 |
| `media[].crawler` | object |  |
| `media[].crawler.methods` | string[] |  |
| `media[].crawler.transport` | string \| null | HTTP、curl 或瀏覽器工具 |
| `media[].crawler.body` | string | 正文或標題摘要收錄方式 |
| `media[].crawler.lastVerifiedMethod` | string \| null | 最近匹配目前入口的成功驗證方式 |
| `media[].crawler.links` | object[] |  |
| `media[].crawler.links[].label` | string |  |
| `media[].crawler.links[].url` | string | GitHub 設定或解析程式連結 |
| `media[].summary` | object \| null | 文章發現入口為 null，摘要需查看原刊登媒體 |
| `media[].summary.total` | integer | 窗口內已出版且日期已確認的本站文章數；不含議題／專題包裝頁 |
| `media[].summary.withSummary` | integer | 目前存有非空 summary 的文章數；不表示全部欄位已人工驗證 |
| `media[].summary.sources` | string[] |  |
| `media[].summary.exampleId` | integer \| null | 有摘要的站內文章範例，優先選原文導言；不是最新文章保證 |
| `media[].today` | integer |  |
| `media[].last24h` | integer |  |
| `media[].last7d` | integer |  |
| `media[].collectingSince` | string (ISO 時間) \| null |  |
| `media[].totalCollected` | integer | 本站爬蟲歷來儲存的紀錄筆數（source=own，含專題頁、待確認日期紀錄，不含歷史匯入）；探索平台計已連結文章的發現紀錄 |
| `media[].pendingDate` | integer | 尚未確定發布時間的文章數 |
| `media[].taggedShare24h` | number \| null |  |
| `media[].lastArticle` | string (ISO 時間) \| null |  |
| `media[].lastCrawlOk` | string (ISO 時間) \| null |  |
| `media[].status` | "ok" \| "stale" \| "failing" \| "disabled" |  |
| `media[].topics` | object \| null | 議題／專題爬蟲；沒有追蹤議題的媒體為 null |
| `media[].topics.media` | string | 議題爬蟲使用的媒體代碼（報導者為 twreporter） |
| `media[].topics.sources` | object[] | 最近一次完成檢查的各入口結果 |
| `media[].topics.sources[].url` | string | 媒體官方的議題／專題列表入口 |
| `media[].topics.sources[].kind` | "topic" \| "feature" \| "auto" | 入口宣告的類型：topic 議題、feature 專題、auto 依新聞日期判定 |
| `media[].topics.sources[].items` | integer | 本次取得的項目數 |
| `media[].topics.sources[].pages` | integer | 有分頁時實際讀到第幾頁 |
| `media[].topics.sources[].error` | string | 入口失敗或部分項目失敗的原因 |
| `media[].topics.checkedAt` | string (ISO 時間) \| null | 最近一次完成檢查時間 |
| `media[].topics.lastSuccessAt` | string (ISO 時間) \| null | 最近一次所有入口成功的時間 |
| `media[].topics.status` | string | ok、partial、failed、running 或 pending |
| `media[].topics.counts` | object | 該媒體累計追蹤到的議題與專題數 |
| `media[].topics.counts.topic` | integer | 累計議題數 |
| `media[].topics.counts.feature` | integer | 累計專題數 |
| `media[].topics.rulesUrl` | string | GitHub 上該媒體議題爬蟲規則的位置 |

<a id="api-v1-media-radar"></a>

### `GET /api/v1/media-radar`

**Cloudflare Radar 全球網域排名與級距**

讀取 worker 透過官方 Radar API 取得的最新 POPULAR 網域排名。前 100 名有精確名次，其他可能只提供排名級距；不能換算為造訪量或 page views。未設定 Token 時為 unconfigured，失敗保留最後成功資料。GET 不呼叫上游。

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/media-radar'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `version` | integer | 資料格式版本 |
| `source` | "cloudflare-radar" | 抓取來源 |
| `scope` | "global" | 排名範圍 |
| `checkedAt` | string (ISO 時間) \| null | 最近一次批次檢查時間 |
| `status` | "unconfigured" \| "pending" \| "ok" \| "partial" \| "blocked" \| "failed" | 批次狀態 |
| `error` | string \| null | 最近一次錯誤摘要，不含 Token 或上游回應內容 |
| `domains` | object[] |  |
| `domains[].domain` | string | 網域 |
| `domains[].fetchedAt` | string (ISO 時間) | 該網域最近成功抓取時間 |
| `domains[].dateStart` | string (ISO 時間) | API 回傳資料期間開始 |
| `domains[].dateEnd` | string (ISO 時間) | API 回傳資料期間結束 |
| `domains[].rank` | integer \| null | 精確名次（只接受前 100 名），無名次時為 null |
| `domains[].bucket` | integer \| null | 排名級距上界，例如 2000 表示前 2000 名，非第 2000 名 |
| `domains[].bucketLowerBound` | integer \| null | 排名級距下界，例如 200000 表示未入前 200000 名；有此值時 bucket 為 null，舊快照可能省略此欄 |
| `domains[].history` | object[] | 本站保存的歷次排名，舊到新；資料庫不可用時為空陣列 |
| `domains[].history[].fetchedAt` | string (ISO 時間) | 該期最近一次抓到的時間 |
| `domains[].history[].dateStart` | string (ISO 時間) |  |
| `domains[].history[].dateEnd` | string (ISO 時間) | 資料期間結束；每期一筆 |
| `domains[].history[].rank` | integer \| null |  |
| `domains[].history[].bucket` | integer \| null |  |
| `domains[].history[].bucketLowerBound` | integer \| null |  |

快取：1 分鐘。

<a id="api-v1-media-traffic-live"></a>

### `GET /api/v1/media-traffic-live`

**Similarweb 自動抓取流量狀態**

Similarweb 外掛的 EstimatedMonthlyVisits 是所列網域的整站月造訪估計，包含該網域下的非新聞流量，沒有路徑或頻道明細可供拆分。批次成功不保證每站都有最新月份。被拒絕或失敗時保留最後成功的網域快照，status 可為 blocked、failed 或 partial。缺值不補 0。

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/media-traffic-live'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `version` | integer | 資料格式版本 |
| `source` | "similarweb-extension" | 抓取來源 |
| `checkedAt` | string (ISO 時間) \| null | 最近一次批次檢查時間 |
| `status` | "pending" \| "ok" \| "partial" \| "blocked" \| "failed" | 批次狀態 |
| `error` | string \| null | 最近一次錯誤摘要 |
| `domains` | object[] |  |
| `domains[].domain` | string | 網域 |
| `domains[].fetchedAt` | string (ISO 時間) | 該網域最近成功抓取時間 |
| `domains[].monthly` | object[] | 本站保存的所有月份，舊到新；Similarweb 每次只回最近三個月，較早月份來自本站紀錄 |
| `domains[].monthly[].month` | string | 月份 YYYYMM |
| `domains[].monthly[].visits` | number | Similarweb EstimatedMonthlyVisits 估算造訪量 |
| `domains[].monthly[].source` | "genehong" | 只在數值來自 GeneHong 試算表時出現（Similarweb 以百萬計、四捨五入），本站開始抓取前的月份 |
| `domains[].profiles` | {鍵: object} | 依月份（YYYYMM）保存的國家來源、導流來源、互動與排名；每次只取得最近一期，較早月份隨排程累積，最多 12 個月；舊資料列可能沒有此欄 |
| `domains[].profiles.{鍵}.month` | string | 月份 YYYYMM |
| `domains[].profiles.{鍵}.countries` | object[] | 前五大來源國家，由大到小 |
| `domains[].profiles.{鍵}.countries[].code` | string | 國家代碼 ISO 3166-1 alpha-2 |
| `domains[].profiles.{鍵}.countries[].share` | number | 占造訪量比例 0–1 |
| `domains[].profiles.{鍵}.channels` | {鍵: number} | 導流來源占比 0–1：Direct、SearchOrganic、SearchPaid、SocialOrganic、SocialPaid、Referrals、Mail、DisplayAds、GenAi、Affiliate |
| `domains[].profiles.{鍵}.bounceRate` | number \| null | 跳出率 0–1 |
| `domains[].profiles.{鍵}.pagesPerVisit` | number \| null | 每次造訪瀏覽頁數 |
| `domains[].profiles.{鍵}.timeOnSite` | number \| null | 平均造訪時間（秒） |
| `domains[].profiles.{鍵}.globalRank` | integer \| null | 全球排名 |
| `domains[].profiles.{鍵}.countryRank` | object \| null | 主要國家排名 |
| `domains[].profiles.{鍵}.countryRank.code` | string |  |
| `domains[].profiles.{鍵}.countryRank.rank` | integer |  |
| `domains[].profiles.{鍵}.categoryRank` | object \| null | 類別排名 |
| `domains[].profiles.{鍵}.categoryRank.category` | string |  |
| `domains[].profiles.{鍵}.categoryRank.rank` | integer |  |
| `failedAt` | {鍵: string (ISO 時間)} | 網域最近一次抓取成功但 Similarweb 沒有資料或資料無效的時間；成功後移除，一天後重試 |

快取：1 分鐘。

<a id="api-v1-media-taiwan-shares"></a>

### `GET /api/v1/media-taiwan-shares`

**台灣占比的人工修正**

管理員在 /media/traffic/ 修正的台灣造訪占比，依媒體代碼列出。Similarweb 的台灣占比是整個網域的估算，全球共用網域（如 msn.com）或小網站會失準；有修正時本站一律以修正值取代 Similarweb 的數字（所有月份），台灣造訪估算 = 月造訪量 × 占比。沒有修正的媒體不列出。

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/media-taiwan-shares'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `shares` | {鍵: object} | 依媒體代碼 |
| `shares.{鍵}.share` | number | 台灣占造訪量比例，0–1（到 0.0001） |
| `shares.{鍵}.note` | string | 修正理由 |
| `shares.{鍵}.updatedAt` | string (ISO 時間) | 最近一次修改時間 |

快取：1 分鐘。

<a id="api-v1-media-output"></a>

### `GET /api/v1/media-output`

**各媒體在流量網域上的發稿量**

「每篇分攤造訪」的分母。worker 每 6 小時讀各媒體流量網域的 Google News sitemap，依 news:publication_date 記下台北時間前一天的發稿篇數（同一天讀到多次取較大值，保留 21 天），並統計本站近 7 天收錄的文章有多少位在該網域或其子網域。兩者都只會少算：sitemap 最多 1,000 筆、兩天，本站收錄可能不全。GET 不呼叫上游。

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/media-output'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `version` | integer | 資料格式版本 |
| `checkedAt` | string (ISO 時間) \| null | 最近一次批次檢查時間 |
| `status` | "pending" \| "ok" \| "partial" \| "failed" | 批次狀態 |
| `error` | string \| null | 最近一次錯誤摘要 |
| `media` | object[] |  |
| `media[].media` | string | 媒體代碼 |
| `media[].host` | string | 流量量測的網域（Similarweb 以此網域及其子網域計） |
| `media[].sitemaps` | string[] | 上次成功讀到的 news sitemap；空陣列表示沒有可用的 news sitemap |
| `media[].days` | {鍵: integer} | 台北日期 YYYY-MM-DD → 發稿篇數，只含已結束的日子 |
| `media[].capped` | boolean | sitemap 達 1,000 筆上限，篇數可能偏少 |
| `media[].articles7d` | integer | 本站近 7 天收錄篇數 |
| `media[].onHost7d` | integer | 其中網址位在 host 或其子網域的篇數 |
| `media[].checkedAt` | string (ISO 時間) | 該媒體最近一次檢查時間 |

快取：5 分鐘。

## 封存索引與授權取回

<a id="api-v1-nearline-archives"></a>

### `GET /api/v1/nearline/archives`

**查詢封存 metadata 索引**

按 table／generation／來源主鍵或 hash 定位封存資料；不支援逐篇日期、關鍵字、正文搜尋。取回時提交 entryId 與 indexRevision。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `source` | query | string | 封存查詢條件；ID／主鍵必須是十進位字串 |
| `kind` | query | string | 封存查詢條件；ID／主鍵必須是十進位字串 |
| `generation` | query | string | 封存查詢條件；ID／主鍵必須是十進位字串 |
| `table` | query | string | 封存查詢條件；ID／主鍵必須是十進位字串 |
| `legacyId` | query | string | 封存查詢條件；ID／主鍵必須是十進位字串 |
| `articleId` | query | string | 封存查詢條件；ID／主鍵必須是十進位字串 |
| `objectHash` | query | string | 封存查詢條件；ID／主鍵必須是十進位字串 |
| `id` | query | string | 封存查詢條件；ID／主鍵必須是十進位字串 |
| `cursor` | query | string | 封存查詢條件；ID／主鍵必須是十進位字串 |
| `limit` | query | integer | 每頁筆數，1–100，預設 `50` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/nearline/archives?table=tag_cna&kind=sql_data&limit=1'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `format` | string |  |
| `indexRevision` | string |  |
| `indexBuiltAt` | string (ISO 時間) |  |
| `count` | integer |  |
| `entries` | {鍵: object}[] |  |
| `nextCursor` | string \| null |  |
| `sourceSnapshots` | {鍵: object}[] |  |

錯誤：`400` 查詢條件無效；`503` 索引未配置或服務不可用。

快取：不快取。

<a id="api-v1-nearline-status"></a>

### `GET /api/v1/nearline/status`

**封存索引更新狀況**

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/nearline/status'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `indexRevision` | string |  |
| `indexBuiltAt` | string (ISO 時間) |  |
| `refresh` | {鍵: object} \| null |  |

錯誤：`503` 服務不可用。

快取：不快取。

<a id="api-v1-nearline-retrievals"></a>

### `POST /api/v1/nearline/retrievals`

**排隊取回指定封存資料**

需要 Bearer token。提交一個封存項目後，以作業 ID 查進度、讀取結果或下載檔案。結果保留 24 小時，不改變文章正文的公開期限。

授權：`Authorization: Bearer <管理端 token>`。

JSON request body：

```json
{
  "type": "object",
  "properties": {
    "entryId": {
      "type": "string"
    },
    "indexRevision": {
      "type": "string"
    },
    "selector": {
      "type": "object",
      "properties": {
        "legacyId": {
          "type": "string",
          "description": "原始主鍵，十進位字串"
        }
      },
      "required": [
        "legacyId"
      ]
    }
  },
  "required": [
    "entryId",
    "indexRevision"
  ]
}
```

範例：

```sh
curl -s -X POST -H 'Content-Type: application/json' --data '{}' -H 'Authorization: Bearer <管理端 token>' 'https://tag.observe.tw/api/v1/nearline/retrievals'
```

錯誤：`400` 格式錯誤；`401` 需要授權；`404` entry 不存在；`409` 索引版本改變或來源缺口；`413` 超過隔離還原預算；`429` queue 已滿；`503` 空間不足或服務不可用。

快取：不快取。

<a id="api-v1-nearline-retrievals-id"></a>

### `GET /api/v1/nearline/retrievals/{id}`

**取回作業進度**

授權：`Authorization: Bearer <管理端 token>`。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `id` | 路徑 | string | 取回 job ID，例：`0123456789abcdef0123456789abcdef` |

範例：

```sh
curl -s -H 'Authorization: Bearer <管理端 token>' 'https://tag.observe.tw/api/v1/nearline/retrievals/0123456789abcdef0123456789abcdef'
```

錯誤：`401` 需要授權；`404` 作業不存在。

快取：不快取。

<a id="api-v1-nearline-retrievals-id-results"></a>

### `GET /api/v1/nearline/retrievals/{id}/results`

**分頁讀取封存取回結果**

授權：`Authorization: Bearer <管理端 token>`。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `id` | 路徑 | string | 取回 job ID，例：`0123456789abcdef0123456789abcdef` |
| `cursor` | query | string | 前頁 nextCursor |
| `limit` | query | integer | 每頁筆數，1–100，預設 `50` |

範例：

```sh
curl -s -H 'Authorization: Bearer <管理端 token>' 'https://tag.observe.tw/api/v1/nearline/retrievals/0123456789abcdef0123456789abcdef/results'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `jobId` | string |  |
| `result` | {鍵: object} |  |
| `count` | integer |  |
| `entries` | {鍵: object}[] |  |
| `nextCursor` | string \| null |  |

錯誤：`400` 分頁參數錯誤；`401` 需要授權；`409` 結果尚未完成；`410` 結果已過期。

快取：不快取。

<a id="api-v1-nearline-retrievals-id-files-role"></a>

### `GET /api/v1/nearline/retrievals/{id}/files/{role}`

**下載經驗證的封存 SQL 分包**

授權：`Authorization: Bearer <管理端 token>`。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `id` | 路徑 | string | 取回 job ID，例：`0123456789abcdef0123456789abcdef` |
| `role` | 路徑 | "schema" \| "data" \| "programs" | schema、data 或 programs，例：`schema` |

範例：

```sh
curl -s -H 'Authorization: Bearer <管理端 token>' 'https://tag.observe.tw/api/v1/nearline/retrievals/0123456789abcdef0123456789abcdef/files/schema'
```

錯誤：`401` 需要授權；`404` 檔案不存在；`409` 校驗失敗；`410` 結果已過期。

快取：不快取。

<a id="api-v1-nearline-retrievals-id-retry"></a>

### `POST /api/v1/nearline/retrievals/{id}/retry`

**重試失敗的取回作業**

授權：`Authorization: Bearer <管理端 token>`。

JSON request body：

```json
{
  "type": "object",
  "properties": {},
  "required": []
}
```

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `id` | 路徑 | string | 取回 job ID，例：`0123456789abcdef0123456789abcdef` |

範例：

```sh
curl -s -X POST -H 'Content-Type: application/json' --data '{}' -H 'Authorization: Bearer <管理端 token>' 'https://tag.observe.tw/api/v1/nearline/retrievals/0123456789abcdef0123456789abcdef/retry'
```

錯誤：`401` 需要授權；`409` 作業非失敗狀態或已達三次上限。

快取：不快取。

## 寫法：轉述社群貼文與標題用詞

<a id="api-v1-writing"></a>

### `GET /api/v1/writing`

**寫法總覽：轉述社群貼文與標題用詞**

分母是已分析的文章（取得內文者）。轉述社群貼文：內文前 250 字寫明某人在臉書、Threads、X、節目等發文；發言者標籤依該句的頭銜詞，或這個名字在其他報導最常搭配的頭銜，管理員可設定多個角色或背景標籤；各標籤統計可重疊，文章總數不重複計算。轉載站不列入媒體表與總數。規則版本見 version。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `days` | query | integer | 最近幾天（台北日期），7–90，預設 `30` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/writing?days=30'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `generatedAt` | string (ISO 時間) |  |
| `version` | string | 規則版本 |
| `days` | integer |  |
| `from` | string | 起始日（含） |
| `totals` | object |  |
| `totals.articles` | integer | 已分析篇數 |
| `totals.social` | integer | 轉述社群貼文篇數 |
| `totals.roles` | {鍵: integer} | 依發言者標籤；一篇可計入多個標籤，不可直接相加 |
| `totals.platforms` | {鍵: integer} | 依平台 |
| `totals.titleTags` | {鍵: integer} | 標題用詞：懸念、反應、攻擊 |
| `daily` | object[] | 逐日 |
| `daily[].day` | string |  |
| `daily[].articles` | integer | 已分析篇數 |
| `daily[].social` | integer | 轉述社群貼文篇數 |
| `daily[].roles` | {鍵: integer} | 依發言者標籤；一篇可計入多個標籤，不可直接相加 |
| `daily[].platforms` | {鍵: integer} | 依平台 |
| `daily[].titleTags` | {鍵: integer} | 標題用詞：懸念、反應、攻擊 |
| `media` | object[] | 分析篇數 ≥ 100 的媒體，依轉述比例排序 |
| `media[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `media[].name` | string |  |
| `media[].articles` | integer | 已分析篇數 |
| `media[].social` | integer | 轉述社群貼文篇數 |
| `media[].roles` | {鍵: integer} | 依發言者標籤；一篇可計入多個標籤，不可直接相加 |
| `media[].platforms` | {鍵: integer} | 依平台 |
| `media[].titleTags` | {鍵: integer} | 標題用詞：懸念、反應、攻擊 |
| `posters` | object[] | 最常被轉述的發言者（不含網友民眾），最多 40 人 |
| `posters[].name` | string |  |
| `posters[].role` | string | 相容舊版的第一個標籤 |
| `posters[].roles` | string[] | 全部發言者標籤 |
| `posters[].articles` | integer |  |
| `posters[].outlets` | integer | 幾家媒體轉述 |

快取：5 分鐘。

<a id="api-v1-writing-articles"></a>

### `GET /api/v1/writing/articles`

**寫法：符合條件的文章**

沒有 tag 時只列轉述社群貼文的文章；指定 tag 時列標題含該類用詞的文章。新的在前，用 next 傳給 before 取下一頁。

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `role` | query | "公職政治" \| "前任公職" \| "評論名嘴" \| "專家企業" \| "醫療健康" \| "氣象" \| "藝人網紅" \| "機構" \| "網友民眾" \| "未知" | 發言者標籤 |
| `platform` | query | "Facebook" \| "Threads" \| "Instagram" \| "X" \| "YouTube" \| "節目直播" \| "PTT" \| "Dcard" \| "社群" | 平台 |
| `tag` | query | "懸念" \| "反應" \| "攻擊" | 標題用詞 |
| `media` | query | string | 刊登媒體 |
| `poster` | query | string | 發言者名字 |
| `days` | query | integer | 最近幾天，1–90，預設 `30` |
| `limit` | query | integer | 筆數，1–100，預設 `30` |
| `before` | query | integer | 只列 id 小於此值的文章 |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/writing/articles?role=醫療健康&limit=5'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `articles` | object[] |  |
| `articles[].id` | integer |  |
| `articles[].media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `articles[].name` | string |  |
| `articles[].title` | string |  |
| `articles[].url` | string |  |
| `articles[].publishedAt` | string (ISO 時間) |  |
| `articles[].platform` | string \| null |  |
| `articles[].poster` | string \| null |  |
| `articles[].role` | string \| null | 相容舊版的第一個標籤 |
| `articles[].roles` | string[] | 全部發言者標籤 |
| `articles[].evidence` | string \| null | 判斷依據：內文中點名發言者的句子 |
| `articles[].titleTags` | string[] |  |
| `next` | integer \| null | 下一頁的 before |

快取：2 分鐘。

<a id="api-v1-media-media-writing"></a>

### `GET /api/v1/media/{media}/writing`

**單一媒體的寫法統計與逐日趨勢**

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `media` | 路徑 | string | 媒體代碼，例：`chinatimes` |
| `days` | query | integer | 最近幾天，7–365，預設 `90` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/media/chinatimes/writing'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `media` | string | 媒體代碼，例如 cna、ltn、udn；完整清單見 /api/v1/media |
| `name` | string |  |
| `version` | string |  |
| `days` | integer |  |
| `from` | string |  |
| `excludedFromStatistics` | boolean | 轉載站，不列入跨媒體統計 |
| `totals` | object |  |
| `totals.articles` | integer | 已分析篇數 |
| `totals.social` | integer | 轉述社群貼文篇數 |
| `totals.roles` | {鍵: integer} | 依發言者標籤；一篇可計入多個標籤，不可直接相加 |
| `totals.platforms` | {鍵: integer} | 依平台 |
| `totals.titleTags` | {鍵: integer} | 標題用詞：懸念、反應、攻擊 |
| `daily` | object[] |  |
| `daily[].day` | string |  |
| `daily[].articles` | integer |  |
| `daily[].social` | integer |  |

快取：5 分鐘。

<a id="api-v1-articles-id-writing"></a>

### `GET /api/v1/articles/{id}/writing`

**單篇文章的寫法標記**

| 參數 | 位置 | 型別 | 說明 |
| --- | --- | --- | --- |
| `id` | 路徑 | integer | 文章 id，例：`50878324` |

範例：

```sh
curl -s 'https://tag.observe.tw/api/v1/articles/50878324/writing'
```

回應欄位：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `articleId` | integer |  |
| `version` | string |  |
| `analyzedAt` | string (ISO 時間) |  |
| `social` | object \| null |  |
| `social.platform` | string |  |
| `social.poster` | string \| null |  |
| `social.role` | string \| null | 相容舊版的第一個標籤 |
| `social.roles` | string[] | 全部發言者標籤 |
| `social.roleSource` | string \| null | clause：句中頭銜；people：名字對照表；null：判斷不出 |
| `social.evidence` | string \| null |  |
| `titleTags` | string[] |  |

錯誤：`400` 文章 id 無效；`404` 尚未分析（沒有內文或還沒輪到）。

快取：5 分鐘。

## 舊站 API 對照

舊站 tag.analysis.tw 的 `/api/*.php` 是舊網頁自己用的 AJAX 端點，從未公開文件化；新站不再提供，呼叫會回 `410 Gone`，JSON 的 `replacement` 欄位指向下表的替代端點（舊 API 仍在舊網域運作）。

| 舊端點 | 替代 |
| --- | --- |
| `/api/tag.php` | `/api/v1/ranking` |
| `/api/tag_burst.php` | `/api/v1/ranking?order=burst` |
| `/api/show_index.php` | `/api/v1/ranking?order=score` |
| `/api/show_history.php` | `/api/v1/tags/{tag}/series` |
| `/api/social.php` | 已淘汰（資料來源已不存在） |
| `/api/social_rank.php` | 已淘汰（資料來源已不存在） |
| `/api/news.php` | `/api/v1/media/{media}` |
| `/api/news_data.php` | `/api/v1/tags/{tag}/articles` |
| `/api/media.php` | `/api/v1/media` |
| `/api/favicon.php` | `/api/v1/media` |
| `/api/events.php` | `/api/v1/events` |
| `/api/group.php` | 已淘汰（資料來源已不存在） |
| `/api/youtube.php` | 已淘汰（資料來源已不存在） |
| `/api/facebook_id.php` | 已淘汰（資料來源已不存在） |
| `/api/queue.php` | 已淘汰（資料來源已不存在） |
