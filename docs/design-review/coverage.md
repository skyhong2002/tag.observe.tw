# 全產品介面與狀態盤點

> 這份清單是整個產品 UI／UX 改版要量的範圍。內容全部從程式碼讀出來，基準是 `origin/main` 的 `97c935d6`（2026-12-23）；沒有開正式站，也沒有實際截圖。寫「看得到」的地方，都是程式碼會畫出來的東西。
>
> 舊清單 `states.md`（54 個狀態）只涵蓋一部分頁面。這裡沿用它的 ID，補上其餘頁面、角色與例外狀態。

## 摘要

| 項目 | 數量 |
|---|---|
| `web/src/app` 的 `page.tsx` | 66 |
| 其中會畫出畫面的路由 | 53 |
| 其中只負責轉址的路由 | 13 |
| 角色 | 3（訪客、讀者、管理員） |
| 建議截圖的狀態 | 201（沿用舊 ID 54，新增 147） |
| 評審集 ★ | 91 |

## 1. 介面清單

### 1.1 平台

- **網頁**：桌機與手機瀏覽器，同一套響應式版面。主要斷點是 `sm` 640、`lg` 1024、`2xl` 1536 px。
- **安裝後的網頁 App（PWA）**：有 `manifest.ts`（獨立視窗、四個捷徑），畫面與網頁相同。沒有 service worker，所以**沒有離線畫面**，斷線時看到的是瀏覽器自己的錯誤頁。
- **沒有原生 App**：repo 裡沒有 iOS、Android、React Native、Capacitor、Electron 專案。`InstallApp.tsx:105` 也寫「不必下載商店 App」。
- 即時看板 `live.observe.tw`、網站雷達 `site.observe.tw`、有影 `youtube.observe.tw` 是別的服務，不在這個 repo 的介面範圍；本站只連過去。

### 1.2 會畫出畫面的路由（53）

「導覽」是讀者從哪裡進來；「代表」是第 4 節裡涵蓋它的 ★ 狀態。

| 路由 | 內容 | 導覽 | 代表 |
|---|---|---|---|
| `/` | 首頁：文字雲、排行、焦點事件、藍綠溫差、記者、關係圖、議題、新聞量 | 標誌 | `home` |
| `/event/` | 事件表：每日（預設）、每小時（`?view=hour`、`?at=`） | 頁首「事件」 | `event`、`event-hour` |
| `/eve/[id]/` | 單一事件：子事件、重點報導、走勢、標籤、媒體、標題對照 | 事件卡 | `eve`、`eve-camps`、`eve-evidence` |
| `/eve/[id]/headlines/` | 各媒體標題比較（三欄） | **站內沒有任何連結** | `eve-headlines` |
| `/topic/` | 議題表，可用關鍵字、名稱篩選 | 頁首「議題」 | `topic`、`topic-tag` |
| `/topic/[media]/` | 單一媒體的議題 | 議題表側欄 | `topic-media` |
| `/topic/[media]/[id]/` | 單一議題的新聞清單 | 議題卡 | `topic-story` |
| `/feature/` | 專題表 | 議題表的分頁 | `feature` |
| `/feature/[media]/` | 單一媒體的專題 | 專題表側欄 | `feature-media` |
| `/feature/[media]/[id]/` | 單一專題（用文章版面） | 專題卡 | `feature-story` |
| `/tag/[tag]/` | 標籤頁 | 標籤連結、搜尋建議 | `tag`、`tag-camp` |
| `/tag/[tag]/picture/` | 標籤的圖：投票、上傳 | 標籤頁「換圖」（登入後才有） | `tag-picture` |
| `/tag/[tag]/relations/` | 標籤的關係：投票、提案 | 標籤頁「改關係」（登入後才有） | `tag-relations` |
| `/group/` | 標籤群組總表 | 只有群組頁的麵包屑與 `/method/` | `group` |
| `/group/[id]/` | 群組內標籤比較 | 標籤頁的分類膠囊 | `group-detail` |
| `/ranking/` | 關鍵字排行：熱門、正在發酵 | 頁首「關鍵字」 | `ranking`、`ranking-growth` |
| `/ranking/new/` | 新出現的關鍵字 | 排行的分頁 | `ranking-new` |
| `/media/` | 媒體總表 | 頁首「媒體」 | `media` |
| `/media/traffic/` | 流量與排名 | 媒體的分頁 | `media-traffic` |
| `/media/[media]/` | 單一媒體 | 媒體名稱 | `media-outlet` |
| `/media/[media]/references/` | 來源／引用關係 | 媒體頁的分頁 | `media-references` |
| `/similarity/` | 媒體關係圖、媒體總覽表、新聞對照 | 頁首「媒體關係」 | `similarity`、`similarity-evidence` |
| `/similarity/sources/` | 來源排行 | 關係圖的分頁 | `similarity-sources` |
| `/similarity/reposts/` | 轉載統計 | 同上 | `similarity-reposts` |
| `/similarity/about/` | 各媒體內文擷取狀態 | 同上 | `similarity-about` |
| `/byline/` | 新聞署名：記者、編輯部、機構、待辨識、全部 | 頁首「署名」 | `byline` |
| `/byline/[key]/` | 單一署名 | 署名表 | `byline-detail` |
| `/journalist/` | 記者總表（與 `/byline/` 預設分頁同內容） | 首頁「全部記者」 | `journalist` |
| `/journalist/[name]/` | 單一記者 | 記者表 | `journalist-person` |
| `/writing/` | 轉述社群貼文 | 頁首「寫法」 | `writing` |
| `/writing/titles/` | 標題用詞 | 寫法的分頁 | `writing-titles` |
| `/article/` | 最新文章 | 頁首「文章」 | `search` |
| `/article/[id]/` | 站內文章頁 | 各處標題 | `article`、`article-no-body` |
| `/article/query/` | 進階查詢 | 文章的分頁 | `article-query-invalid` |
| `/search/` | 搜尋結果；沒有 `q` 就轉到 `/article/` | 頁首搜尋框 | `search-results`、`search-none` |
| `/login/` | 登入頁（多半是登入失敗才會到） | 登入失敗的轉址 | `login-error` |
| `/my/` | 我的動態 | 帳號選單 | `my` |
| `/my/following/` | 追蹤清單 | 只有 `/my/` 的分頁 | `my-following` |
| `/my/saved/` | 收藏 | 帳號選單 | `my-saved` |
| `/my/reading/` | 閱讀報告 | 帳號選單 | `my-reading` |
| `/my/settings/` | 設定 | 帳號選單 | `my-settings` |
| `/observe/` | 本站流量 | 頁尾 | `observe` |
| `/observe/opt-out/` | 不計入統計 | `/my/settings/` 與方法說明 | `observe-opt-out` |
| `/crawlers/` | 新聞爬蟲狀態 | 頁尾「資料蒐集」 | `crawlers` |
| `/crawlers/traffic/` | 流量資料抓取狀態 | 資料蒐集的分頁 | `crawlers-traffic` |
| `/api/` | API 文件 | 頁尾 | `api-docs` |
| `/api/status/` | API 狀態 | API 的分頁 | `api-status-degraded` |
| `/method/` | 資料來源與計算方式全文 | 頁尾 | `method` |
| `/admin/` | 讀者回報 | 帳號選單（管理員） | `admin-reports`、`admin-denied` |
| `/admin/media/` | 媒體設定：總表與單一媒體 | 後台分頁、文章頁「編輯這篇」、書籤 | `admin-media`、`admin-media-editor` |
| `/admin/tags/` | 標籤管理：群組、關係投稿、文章關係、配圖 | 後台分頁 | `admin-tags`、`admin-tags-submissions`、`admin-tags-relations`、`admin-tags-pictures` |
| `/admin/accounts/` | 帳號與活動 | 後台分頁 | `admin-accounts` |
| `/admin/database/` | 資料庫入口 | 後台分頁 | `admin-database` |

### 1.3 只轉址的路由（13）

這些路由不會畫出自己的畫面，截圖只會得到目的地，所以沒有自己的 ★。要驗的是目的地與查詢字串有沒有保留。

| 路由 | 轉到 | 查詢字串 | 由哪個 ★ 代表 |
|---|---|---|---|
| `/demo/` | `/`（有 `q` 時 `/?q=`，前門再轉到 `/search/?q=`） | 只留 `q` | `home` |
| `/demo/compare/` | `/eve/<event>/`，沒有數字 `event` 就到 `/` | — | `eve` |
| `/readers/` | `/observe/#readers` | 不留 | `observe` |
| `/event/archive/` | `/event/?day=`，日期無效就到 `/event/` | 只留 `day` | `event` |
| `/cat/[type]/` | `/ranking/?category=<type>` | 不留 | `ranking` |
| `/media/crawlers/` | `/crawlers/` | 全部保留 | `crawlers` |
| `/media/sources/` | `/media/traffic/` | 全部保留 | `media-traffic` |
| `/media/[media]/articles/` | `/media/[media]/` | 保留閱讀參數 | `media-outlet` |
| `/similarity/daily/` | `/similarity/reposts/` | 全部保留 | `similarity-reposts` |
| `/admin/avatars/` | `/admin/tags/?view=pictures` | 保留（除了 `view`） | `admin-tags-pictures` |
| `/admin/tag-visuals/` | `/admin/tags/?view=pictures` | 同上 | `admin-tags-pictures` |
| `/admin/tag-groups/` | `/admin/tags/?view=groups` | 同上 | `admin-tags` |
| `/admin/writing/` | `/admin/tags/?view=relations` | 同上 | `admin-tags-relations` |

會畫面的路由裡也有條件式轉址：`/search/` 沒有 `q` → `/article/`；`/article/[id]/` 是專題 → `/feature/…`；`/topic/…/[id]/` 與 `/feature/…/[id]/` 依分類互轉；`/media/?category=` → 新的 `tag`／`camp` 篩選。

前門的舊網址轉址（`app/src/legacy-redirects.js`）：`/index.php`、`/tag.php`、`/cat/…`、`/event/<日期>/<時>/`、`/event.php`、`/eve.php`、`/news/<媒體>/…`、`/news_media.php`、`/topic/media.php`、`/liveboard/…`（到 `live.observe.tw`）、`/tag/X/<其他子頁>/`（回標籤頁）。首頁的舊查詢 `/?category=` 轉到排行，`/?q=` 轉到搜尋。

### 1.4 不是 Next 頁面、但人會看到的東西

| 介面 | 來源 | 人看到什麼 |
|---|---|---|
| 前門連不到 Next | `ui-proxy.js:79-85` | 白底英文 `UI temporarily unavailable`，503 |
| 圖片網域不在名單、網址不合法 | `ui-proxy.js:63`、`:66` | `image host not allowed`、`bad path`，400（正常瀏覽不會直接看到） |
| 每分鐘超過 1200 次 | `app.js` 的 rate limit | 英文 JSON，429 |
| 舊 PHP API | `legacy-redirects.js:74-84` | 英文 JSON，410 |
| 打錯的 `/api/…` | `app.js` 的 handler | 英文 JSON，404，附文件連結 |
| 資料庫（Adminer） `/admin/db/` | `admin/db-console.ts` | 管理員看到 Adminer 自己的介面；讀者看到英文 `admins only`；訪客被帶去 Google 登入 |
| Google 帳號選擇頁 | `/auth/google` | Google 的頁面，不是本站的 |
| 分享卡（1200×630） | 15 個 `opengraph-image.tsx` 加一張根目錄靜態圖 | 社群貼文的預覽：事件表、單一事件、標籤、排行、文章、議題、專題、媒體、流量、關係、記者、方法、API、爬蟲、本站流量。沒有自己卡片的頁面用根目錄那張 |
| RSS | `/feeds/events.xml`、`/feeds/tag/<tag>.xml`、`/feeds/u/<token>.xml` | 閱讀器裡的內容；瀏覽器直接開是 XML |
| PWA 安裝與捷徑 | `manifest.ts` | 圖示、名稱「新文易數」、四個捷徑（文章、事件、排行、議題） |
| `/event-evidence/[id]/`、`/internal/revalidate` | Next route handler | JSON，不是頁面；前者供事件頁「展開子事件」使用 |

## 2. 角色

程式只有三種角色：`訪客`（沒有工作階段）、`讀者`（`role: "reader"`）、`管理員`（`role: "admin"`）。管理員有兩個來源：伺服器設定檔（帳號頁標「管理員＊」，不能取消）與其他管理員授權。API 金鑰與服務權杖只影響請求額度，沒有自己的畫面。所有頁面先以訪客的樣子送出，瀏覽器讀到 `/auth/me` 後才補上登入後的部分。

`/auth/me` 還有一個狀態 `enabled: false`（沒有設定 Google 登入）：頁首沒有登入鈕，追蹤、收藏、回報鈕都不出現，`/my/`、`/login/`、`/admin/` 寫「登入功能尚未開放。」。讀取失敗時也會走到這裡（缺陷 4）。

| 路由 | 訪客 | 讀者多了什麼 | 管理員多了什麼 | 沒有權限的人看到 |
|---|---|---|---|---|
| 每一頁的頁首 | 「登入」 | 頭像與帳號選單 | 選單多「管理後台」 | — |
| `/eve/[id]/` | 「追蹤」「收藏」連到登入 | 可切換的按鈕 | 同讀者 | — |
| `/tag/[tag]/` | 「追蹤」連到登入 | 追蹤鈕、「換圖」、「改關係」 | 同讀者 | — |
| `/media/[media]/`、`/journalist/[name]/` | 「追蹤」連到登入 | 可切換的按鈕 | 同讀者 | — |
| `/article/[id]/`、`/feature/[media]/[id]/` | 「收藏」「回報錯誤」連到登入 | 收藏、回報對話框；開啟閱讀紀錄時會記下 | 「回報錯誤」換成「編輯這篇」；節錄換成全文 | — |
| `/tag/[tag]/picture/` | 一句「登入後可以投票…」，看不到候選圖 | 投票、上傳 | 選定、解除、更正人物／非人物 | 同左 |
| `/tag/[tag]/relations/` | 看得到題目與候選，回答要登入 | 回答、提案 | 「鎖定成立」「鎖定不成立」 | 同左 |
| `/media/traffic/` | 表格 | 同訪客 | 台灣占比旁的編輯鈕與對話框 | — |
| `/my/*` | 說明卡與「用 Google 帳號登入」 | 自己的資料 | 同讀者 | 同左 |
| `/login/` | 登入鈕 | 「你已經以 … 登入」 | 同讀者 | — |
| `/observe/opt-out/` | 設定存在這個瀏覽器 | 另外同步到帳號 | 同讀者 | — |
| `/admin/*` | 頁名、分頁與「請先以管理員帳號登入」 | 頁名、分頁與「這個頁面只開放給管理員。」 | 後台功能 | 同左，沒有返回連結 |
| `/admin/db/` | 轉到 Google 登入 | 英文純文字 `admins only`（403） | Adminer；沒有資料庫帳號的管理員會被拒絕 | 同左 |
| 其他頁面 | 三種角色完全相同 | — | — | — |

## 3. 每個路由在程式裡真的有的狀態

### 3.1 全站共通

| 狀態 | 實際行為 |
|---|---|
| 深色 | 每一頁都有。跟隨系統，或用頁首的月亮／太陽切換；登入者會同步到帳號 |
| 頁尾 | 「本頁的資料來源與計算方式」可展開；收錄數讀不到就整句不顯示；`@notes` 失敗時顯示「本頁補充說明暫時無法載入。」 |
| 點連結後的等待 | 頁首下緣一條進度線，最多 15 秒。只有 `/event/`、`/topic/`、`/ranking/`、`/search/`、`/similarity/` 與它們底下的頁面有骨架 |
| 404 | `NotFoundContent`：搜尋框加六個入口 |
| 未攔截的錯誤 | `ErrorState`：重新載入、返回、回報編號。首頁的版本沒有頁尾；`global-error` 連頁首都沒有 |
| 選單與浮層 | 手機導覽、帳號選單、搜尋建議、媒體預覽卡、手機 `title` 氣泡、`+N` 媒體浮層、關係圖的篩選浮層、原生 `<dialog>` 三種（安裝、回報錯誤、台灣占比） |
| 確認 | 只用瀏覽器內建的 `confirm()`，樣式不受網站控制，fixture 只能截到對話框之前的畫面 |
| 工作階段過期 | 重新整理後就是訪客。已打開的頁面不會知道，要等下一次請求回 401 |
| 被限流 | 公開 API 每分鐘 60 次（每個 IP）。瀏覽器端的建議清單、預覽卡、圖表「更早」會失敗；伺服器端渲染不受限 |
| 離線 | 沒有專屬畫面。已打開的頁面上，瀏覽器端請求失敗時走各自的錯誤文字；換頁則是瀏覽器的錯誤頁 |

### 3.2 各路由

「句子」表示失敗時整頁或整區只剩一句話、沒有按鈕；「錯誤頁」表示走 `ErrorState`。沒有列出的狀態就是程式到不了。

| 路由 | 空資料 | 載入中 | 失敗 | 找不到 | 篩選、部分、過期 | 互動與浮層 |
|---|---|---|---|---|---|---|
| `/` | 各區塊各自一句 | 各區塊「資料載入中…」 | 排行、焦點事件、新聞量、議題會自動重試並有按鈕；記者、關係圖只有「整理中」 | — | 事件分群延遲提示、標題對照部分來源失敗 | 新聞量的媒體清單「顯示更多」 |
| `/event/` 每日 | 說明卡與兩個按鈕 | 骨架 | 句子 | —（無效日期當成今天） | 今天不到 6 小時的提示、同一件事併在一起 | 日期選擇、各時段關鍵字展開 |
| `/event/` 每小時 | 「0 件事」 | 骨架 | 句子 | 沒有這個小時也顯示同一句「暫時無法取得」 | 分群延遲、存檔時段 | 前後一小時 |
| `/eve/[id]/` | 沒有帶主要標籤的報導 | 無（刻意） | 錯誤頁 | 404 | 報導分布取不到時退回快照標題；每日／每小時、依時間／藍綠／媒體、最新／最舊、只列前 80 篇 | 子事件：載入中、失敗、逾時 12 秒、部分、過期、沒有對應；只看有影議題 |
| `/eve/[id]/headlines/` | 一句說明 | 無 | 錯誤頁 | 404 | 沒有報導分布時用快照標題，全部算「其他媒體」 | 差異標示開關、各家其他標題展開 |
| `/topic/`、`/feature/` | 一句 | `/topic/` 有骨架，`/feature/` 沒有 | 句子 | — | 關鍵字、名稱篩選；篩選失敗；沒有符合；來源檢查延遲、部分、失敗的燈號 | 更多關鍵字、更新狀態詳情展開 |
| `/topic/[media]/`、`/feature/[media]/` | 一句 | 議題沿用議題表的骨架，專題沒有 | **顯示成 404** | 404 | 近期更新、已停更、時間不明 | — |
| `/topic/…/[id]/`、`/feature/…/[id]/` | 尚未取得清單；專題內文尚待擷取 | 議題沿用議題表的骨架，專題沒有 | **顯示成 404** | 404 | — | 顯示摘要 |
| `/tag/[tag]/` | 圖表、清單各自一句 | 無（刻意） | 錯誤頁（走勢失敗時）；清單失敗是句子；其餘區塊直接不顯示 | 從沒收錄過的標籤 404 | 24 小時／3 天／7 天、單一傾向、較早的頁、目前不在排行上 | 圖表往前載入的載入中／失敗／到底 |
| `/tag/[tag]/picture/` | 「還沒有任何圖」 | 「載入中…」 | 訊息＋「重新載入」 | — | 被管理員隱藏、鎖定 | 投票、取消、上傳中、轉素描中、逾時、太大、額度用完、不能投自己的圖 |
| `/tag/[tag]/relations/` | 沒有待判斷的問題 | 「載入中…」 | 只有訊息 | — | 都看過了 | 投票、跳過、提案的驗證與各種結果 |
| `/group/` | 「最近沒有標籤上新聞」 | 無 | **什麼都不顯示** | — | 1／7／30 天 | — |
| `/group/[id]/` | 一句 | 無 | **顯示成 404** | 404 | 1／7／30 天 | 表頭排序 |
| `/ranking/` | 依原因有七種句子 | 骨架 | 分類或媒體讀不到是錯誤頁；只有排行讀不到是句子 | — | 分類、門檻、模式、排序、顯示更多；資料不足 | 文字雲的卡片 |
| `/ranking/new/` | 只有「0 個關鍵字」 | 沿用排行的骨架 | 句子；媒體讀不到是錯誤頁 | — | 7／30／90 天、篇數門檻、單日高峰「計算中」 | — |
| `/media/` | 篩到沒有媒體時只剩表頭 | 無 | 句子 | — | 四組篩選、14 欄排序、收錄未滿 7 天 | 其他標籤展開 |
| `/media/traffic/` | 沒有符合條件的媒體 | 無 | 各來源分別標示失敗，表格仍在 | — | 搜尋、範圍、月份、變化／數值 | 管理員對話框：驗證、儲存中、失敗 |
| `/media/[media]/` | 依原因五種句子 | 媒體關係單獨串流 | 句子（整頁）；關鍵字、關係、流量各自一句或不顯示 | 404；沒有收錄但有引用的機構改顯示引用頁 | 期間、關鍵字、較早的頁 | 手機側欄展開、顯示摘要 |
| `/media/[media]/references/` | 一句 | 無 | 句子（兩種） | 404 | 方向、分頁 | — |
| `/similarity/` | 圖上沒有媒體；新聞對照沒有文章 | 骨架、圖的佔位動畫、新聞對照載入中 | 句子＋「重新載入」；新聞對照失敗會保留舊結果 | — | 期間、自訂日期（驗證）、媒體數、藍綠、標籤、關係、門檻等十多個篩選 | 全螢幕、選取媒體或連線、浮層 |
| `/similarity/sources/`、`/similarity/about/` | 一句／空表 | 骨架 | 句子；擷取狀態有重新載入連結 | — | 期間、名稱、地區；欄位排序 | — |
| `/similarity/reposts/` | 沒有媒體資料；還沒有比對資料 | 骨架、「載入每日統計中…」 | 句子＋「重試」 | — | 期間、比例／篇數、勾選媒體 | 沒有資料的媒體收合 |
| `/byline/`、`/journalist/` | 一句 | 無 | 句子 | — | 類型、期間、名字、媒體、進階篩選、分頁、顯示更多 | 進階篩選、詳細欄位 |
| `/byline/[key]/` | 一句 | 無 | 句子 | 404 | 期間、媒體、分頁 | — |
| `/journalist/[name]/` | 各區塊一句 | 無 | 句子 | 404 | 期間、尚待比對、只列前 20／100 篇 | 內文差異、共同片段展開 |
| `/writing/`、`/writing/titles/` | 一句 | 無 | 句子，清單另外顯示「沒有符合」 | — | 期間、角色、媒體、發言者、平台 | 表頭排序 |
| `/article/` | 一句 | 無 | 句子 | — | 期間、傾向、較早的頁 | — |
| `/search/` | 說明卡與三個按鈕 | 骨架 | 句子 | — | 期間、傾向、較早的頁、同名標籤卡、相關事件 | — |
| `/article/query/` | 一句 | 無（來源清單最多等 10 秒） | 句子 | — | 十個欄位；日期驗證兩種訊息 | 四個欄位有建議清單 |
| `/article/[id]/` | 沒有正文時依原因六種說明 | 無（刻意） | 句子 | 404；被下架的文章也是 404 | 原站只給摘要、相似報導尚待比對 | 收藏、回報對話框的驗證／送出中／成功／失敗 |
| `/login/` | — | 「載入中…」 | 四種登入失敗訊息 | — | 已登入 | — |
| `/my/` | 引導到追蹤清單 | 「載入中…」 | 只剩伺服器訊息 | — | 有追蹤但沒有報導、隱藏的媒體 | 收藏、隱藏這家 |
| `/my/following/` | 一句＋推薦 | 「載入中…」；清單失敗時**永遠停在這裡** | 更改失敗有訊息 | — | — | 搜尋建議、追蹤、取消追蹤 |
| `/my/saved/` | 說明卡與兩個按鈕 | 同上，失敗時**永遠停在這裡** | 更改失敗有訊息 | — | 文章或事件已不在本站 | 編輯註記、取消收藏 |
| `/my/reading/` | 開啟但沒有紀錄 | 「載入中…」 | **整頁換成錯誤訊息** | — | 關閉 | 兩個 `confirm()` |
| `/my/settings/` | 各區塊未建立 | 沒有載入文字，區塊是空的 | 私人 RSS 與金鑰有訊息；回報紀錄失敗顯示成「還沒有回報」 | — | 金鑰已滿就沒有表單 | 複製、三個 `confirm()`、新金鑰只顯示一次 |
| `/observe/` | 各區塊一句 | 無 | 句子 | — | 7／28／90 天、今天累計中 | — |
| `/observe/opt-out/` | — | 檢查設定中 | 瀏覽器不能儲存 | — | 六種原因 | 關閉、恢復 |
| `/crawlers/`、`/crawlers/traffic/` | 沒有符合條件 | 無 | 前者句子；後者表格仍在，標示來源狀態 | — | 搜尋、標籤篩選、排序 | 議題來源展開 |
| `/api/`、`/api/status/` | — | 無 | 句子加替代連結；狀態頁有重新整理 | — | 部分服務無法使用 | 回應欄位展開 |
| `/method/` | — | — | —（內容寫在程式裡） | — | — | 側邊目錄 |
| `/admin/` | 沒有待處理 | 「載入中…」 | 只剩訊息，之後切換也不消失 | — | 三種狀態 | 採納、不採納、套用標籤、改回 |
| `/admin/media/` | 認不出媒體；沒有收錄 | 辨認中、載入中 | 只剩訊息 | — | 標籤、收錄狀態、搜尋、排序 | 儲存、還原、重抓倒數、爬蟲工作進度、停用 AI 規則 |
| `/admin/tags/` | 各分頁一句 | 「載入中…」；群組標籤讀取失敗時**永遠停在這裡** | 投稿有「重新載入」，其餘只有訊息 | — | 狀態、種類、分頁 | 確認、移除、改名、排序、刪除（`confirm()`）、撤下要填理由、上傳 |
| `/admin/accounts/` | — | 「載入中…」 | **顯示成「共 0 個帳號」** | — | 排序；活動資料讀不到就少幾欄 | 設為／取消管理員（`confirm()`） |
| `/admin/database/` | — | 「載入中…」（等登入狀態） | — | — | — | 開啟 Adminer |

更正舊清單：`states.md` 寫「`my` 頁面沒有錯誤狀態：讀取失敗時與未登入相同」，這不正確。登入後讀取失敗時，追蹤清單與收藏會停在「載入中…」，我的動態與閱讀報告會只剩一句伺服器訊息。

## 4. 建議截圖狀態

### 4.1 重現方式的共同約定

- `data` 與 `session` 沿用 `tools/fixture-api.mjs`：`data empty`、`data error`（所有 `/api/*` 回 500）、API 25 秒才回。寫「覆寫」的狀態需要單一端點各自的回應，其他端點照常。
- 依我讀到的版本，fixture 還缺四件事，表中的狀態要用到：① `session admin`（同一位虛構使用者，`role: "admin"`）；② 單一端點覆寫（狀態碼、內容、延遲）；③ `/auth/me/*` 以外的 `/auth/*`（`/auth/admin/*`、`/auth/pictures/*`、`/auth/tags/*`、`/auth/users`）與寫入方法；④ front port 直接回答 `/event-evidence/:id/`，否則 Next 會連到 `youtube.observe.tw`。
- 帳號、Email、回報人、投稿人都用虛構資料。圖片上傳不要真的送。
- 時間從快照的時鐘起算；`/similarity/daily` 的日期與首頁重試的 3＋6＋12 秒都跟著瀏覽器時鐘走。
- 除非註明，每列截桌機與手機各一張。分享卡只有一張 1200×630；註明「只有 mobile」的不截桌機。

### 4.2 端點代碼

第 4.3 節每列的「端點」欄用下面的代碼。**每一頁都另外包含 `C0`**，有媒體名稱的頁面都可能觸發 `CARD`。

| 代碼 | 用在哪裡 | 伺服器端（Next → API） | 瀏覽器端 |
|---|---|---|---|
| C0 | 全站每頁 | `/api/v1/media-stats`（頁尾收錄數，4 秒逾時就不顯示） | `GET /auth/me`；`GET`／`POST /api/v1/reader-presence`（每 30 秒，看不到畫面，失敗不影響） |
| ME | 登入相關 | — | `GET /auth/me`；登入後另有 `GET /auth/me/prefs`（`PrefsSync`），切換深淺色時 `PUT /auth/me/prefs`；登出是表單 `POST /auth/logout`；登入連結是 `GET /auth/google?next=` |
| SUG | 頁首、404、進階查詢、媒體頁的搜尋框 | — | `/api/v1/tags/suggest?q=` |
| CARD | 媒體名稱預覽卡（多數頁面都有） | — | `/api/v1/media-stats`、`/api/v1/media/:media/keywords?hours=24` |
| HOME | 首頁 | `/api/v1/events?limit=24`、`?limit=30`；`/api/v1/events/threads`；`/api/v1/events/threads/:id/coverage`（最多 14 件）；`/api/v1/ranking`：`category=news&order=score&limit=16&trend=1`、`category=blue`／`green&order=score&limit=1`、`category=all&order=growth`／`score&limit=500&gate=all`；`/api/v1/media`、`/api/v1/tag-avatars`、`/api/v1/tag-visuals`、`/api/v1/journalists?hours=48&threshold=0.65&limit=6`、`/api/v1/similarity?hours=24&threshold=0.65`、`/api/v1/topics?limit=120&kind=topic`、`/api/v1/site-observation?days=7` | 取不到時才重試：`/api/v1/ranking?category=news&order=score&limit=8`、新聞量的 `news`／`blue`／`green` 排行、`/api/v1/topics?limit=120&kind=topic`；焦點事件用 `router.refresh()` |
| EVT | 事件表（每日） | `/api/v1/events/threads`（有 `day` 時加 `?day=`）、`/api/v1/media` | — |
| EVTH | 事件表（每小時） | `/api/v1/events?limit=30`（有 `at` 時加 `&at=`）、`/api/v1/media` | — |
| EVE | 單一事件 | `/api/v1/events/threads/:id`、`…/coverage`、`…/series`；相關事件另讀各自的 `/api/v1/events/threads/:id` | — |
| EVID | 子事件 | （Next 路由 `/event-evidence/:id/` 會連 `youtube.observe.tw`，fixture 必須在 front port 直接回答） | `/event-evidence/:id/` |
| EVEH | 標題比較 | `/api/v1/events/threads/:id`、`…/coverage` | — |
| TOP | 議題表 | `/api/v1/topics?limit=120&kind=topic`；篩選時加 `/api/v1/topics?kind=topic&tag=`／`&q=` | 名稱建議 `/api/v1/topics?kind=topic&q=` |
| FEA | 專題表 | 同 TOP，`kind=feature` | 同 TOP，`kind=feature` |
| TOPM | 單一媒體的議題／專題 | `/api/v1/topics?media=:media&limit=200&kind=topic｜feature` | — |
| TOPS | 單一議題／專題 | `/api/v1/topics/:id/stories`；專題另有 `/api/v1/articles/:articleId/content` | — |
| TAG | 標籤頁 | `/api/v1/tags/:tag/` 的 `series?category=all&hours=`、`status`、`flow?hours=&span=`、`person`、`groups`、`visual`、`relations`、`articles?hours=&limit=80`（metadata）；`/api/v1/articles?tag=&hours=&limit=30&facets=1`（有 `camp` 時分成兩個請求）；`/api/v1/articles?q=&hours=&limit=1&facets=1`；`/api/v1/media` | 「← 更早」：`/api/v1/tags/:tag/series?…`、`…/flow?…` |
| PIC | 標籤的圖 | — | `GET /auth/pictures/:tag`、`PUT …/vote`、`PUT …/lock`、`PUT …/kind`、`POST …/upload`、`GET /auth/pictures/jobs/:id`、候選圖 `/auth/pictures/:tag/candidates/:rank` |
| REL | 標籤的關係 | — | `GET /auth/tags/:tag/relations/candidates`、`GET /api/v1/tags/:tag/relations`、`PUT /auth/tags/:tag/relations/vote`、`POST /auth/tags/:tag/relations`、`GET /api/v1/tag-groups`、`/api/v1/tags/suggest?q=`；管理員 `PUT /auth/admin/tag-submissions/:id` |
| GRP | 標籤群組 | `/api/v1/tag-groups/overview?days=`；單一群組 `/api/v1/tag-groups/:id/ranking?days=` | — |
| RANK | 關鍵字排行 | `/api/v1/categories`、`/api/v1/media`、`/api/v1/ranking?category=&order=&limit=50&trend=1&related=1&gate=&signals=1&archive=1`、`…&order=score｜growth&limit=500&gate=`（文字雲）、每個分類一個 `…&order=burst&limit=1&gate=all` | — |
| NEW | 新出現的關鍵字 | `/api/v1/keywords/new?days=&min=&sort=&dir=&limit=100&media=1`、`…&sort=count&dir=desc&limit=300`、`/api/v1/media` | — |
| MED | 媒體總表 | `/api/v1/media-stats`，加 TRA 的伺服器端點 | — |
| OUT | 單一媒體 | `/api/v1/media/:media/content?limit=60`（可加 `hours`、`q`、`cursor`）、`/api/v1/media-stats`、`/api/v1/media/:media/keywords?hours=168`、`/api/v1/media/:media/writing?days=90`、`/api/v1/similarity?hours=168&threshold=0.65`，加 TRA 的四個流量端點 | — |
| REF | 來源／引用關係 | `/api/v1/similarity?hours=&threshold=`、`/api/v1/similarity/evidence?mode=citation&node=&direction=&page=…` | — |
| TRA | 流量與排名 | `/api/v1/media-traffic-comparison`、`/api/v1/media-traffic-live`、`/api/v1/media-radar`、`/api/v1/media-taiwan-shares`、`/api/v1/media-stats`、`/api/v1/media-output` | 管理員：`PUT /auth/admin/media/:media/taiwan-share` |
| SIM | 關係圖 | `/api/v1/similarity?hours=48&threshold=0.65`、`/api/v1/categories`，加 TRA | `/api/v1/similarity/evidence?…`（一開頁就會讀） |
| SEV | 新聞對照 | — | `/api/v1/similarity/evidence?mode=&direction=&page=&scope=&node=…` |
| SRC | 來源排行、擷取狀態 | `/api/v1/similarity?hours=&threshold=` | — |
| REP | 轉載統計 | — | `/api/v1/similarity/daily?from=&to=&threshold=`（日期由瀏覽器時鐘決定，預設 30 天） |
| BYL | 署名（非記者分頁） | `/api/v1/bylines?hours=48&kind=&page=0`；單一署名 `/api/v1/bylines/:key?hours=` | `/api/v1/bylines?q=` |
| JOU | 記者 | `/api/v1/journalists?hours=48&threshold=0.65&limit=3000`；單人 `/api/v1/journalists/:name?hours=168&threshold=0.65` | — |
| WRI | 看寫法 | `/api/v1/writing?days=30`、`/api/v1/writing/articles?days=30&limit=30`（可加 `role`、`media`、`poster`、`platform`、`tag`、`before`） | — |
| LST | 最新文章 | `/api/v1/articles?hours=24&limit=30&settled=1&facets=1`、`/api/v1/events/threads/period?days=1&limit=7`、`/api/v1/media` | — |
| SEA | 搜尋 | `/api/v1/articles?q=&hours=744&limit=30&facets=1`、`/api/v1/articles?tag=&hours=744&limit=1&facets=1`、`/api/v1/events?limit=30`、`/api/v1/tags/:q/status`、`/api/v1/tags/:q/series?category=all&hours=72`、`/api/v1/media` | — |
| QRY | 進階查詢 | `/api/v1/articles?hours=168&limit=30&facets=1`（加各欄位）、`/api/v1/similarity?hours=168&threshold=0.65`（最多等 10 秒）、`/api/v1/media` | `/api/v1/tags/suggest?q=`、`/api/v1/bylines?q=&hours=` |
| ART | 文章 | `/api/v1/articles/:id/content`、`…/similarity?threshold=0.65`、`…/related`、`…/writing` | 登入且開啟紀錄：`POST /auth/me/history`；管理員：`GET /auth/admin/articles/:id/body` |
| FOL | 追蹤 | — | `GET`／`PUT /auth/me/follows` |
| SAV | 收藏 | — | `GET`／`PUT /auth/me/saves` |
| FEED | 我的動態、推薦 | — | `GET /auth/me/feed`、`GET /auth/me/suggestions`、`GET`／`PUT /auth/me/prefs` |
| FSUG | 追蹤搜尋 | — | `/api/v1/media`、`/api/v1/tags/suggest?q=`、`/api/v1/bylines?q=&kind=person&hours=168`、`/api/v1/events/threads/suggest?q=&limit=3` |
| READ | 閱讀報告 | — | `GET /auth/me/history/report`、`DELETE /auth/me/history`、`GET`／`PUT /auth/me/prefs` |
| SET | 設定 | — | `GET`／`POST`／`DELETE /auth/me/feed-token`、`GET`／`POST /auth/me/api-keys`、`DELETE /auth/me/api-keys/:id`、`GET /auth/me/reports`、`GET`／`PUT /auth/me/prefs`、`/api/v1/media` |
| RPT | 回報錯誤 | — | `POST /auth/me/reports` |
| ADM-R | 讀者回報 | — | `GET /auth/admin/reports?status=`、`PUT /auth/admin/reports/:id`、`PUT /auth/admin/articles/:id/tags` |
| ADM-M | 媒體設定 | — | `GET /auth/admin/media`、`/api/v1/media-stats`、`GET /auth/admin/media/:media`、`GET /auth/admin/lookup?url=`、`PUT …/:media/categories`、`POST …/:media/refetch`、`POST …/:media/crawl`、`GET /auth/admin/jobs/:id`、`POST …/:media/generated-rules/reject`、`PUT /auth/admin/articles/:id/tags`、`…/authors`、`GET /auth/admin/reports/:id` |
| ADM-G | 分類與群組 | — | `GET /auth/admin/tag-submissions/summary`（標籤管理四個分頁都讀）、`GET`／`POST /auth/admin/tag-groups`、`GET`／`PATCH`／`DELETE …/:id`、`PUT …/order`、`GET …/tags/:tag`、`PUT …/:id/tags/:tag` |
| ADM-S | 讀者投稿 | — | `GET /auth/admin/tag-submissions?status=&kind=`、`PUT …/:id`、圖片 `…/:id/image`、`…/summary` |
| ADM-W | 文章關係 | — | `GET /auth/admin/tags/:tag/articles`、`GET /auth/admin/writing/people`、`…/tag-submissions/summary` |
| ADM-P | 標籤配圖 | — | `GET /auth/admin/avatars?status=&offset=`、`PUT …/:tag`、`POST …/:tag/photo`、`GET …/jobs/:id`；`GET /auth/admin/tag-visuals?…`、`PUT …/:tag`、`POST …/:tag/logo`；兩者的候選圖 |
| ADM-A | 帳號 | — | `GET /auth/users`、`PUT /auth/users/:id/role`、`GET /auth/admin/user-activity` |
| API | API 文件 | `/api/v1/openapi.json`、`/api/v1` | — |
| STA | API 狀態 | `/api/status`（要求 JSON） | — |
| CRA | 新聞爬蟲 | `/api/v1/media-stats` | — |
| TRC | 流量資料 | `/api/v1/media-traffic-comparison`、`…-live`、`/api/v1/media-radar`、`/api/v1/media-taiwan-shares` | — |
| OBS | 本站流量 | `/api/v1/site-observation?days=28` | — |

### 4.3 狀態表（201 列，★ 91 列）

★ 的選法：每個會畫出畫面的路由至少一列；例外狀態同一種樣子只選一個代表（例如「只剩一句話」選 `event-error`，`ErrorState` 選 `eve-error` 與 `ranking-error`）。沿用舊 ID 但 ★ 有改的：`home-signed-in`、`ranking-dark`、`ranking-blue`、`similarity-daily`、`media-outlet-dark` 改為非 ★，`event-error` 改為 ★。`similarity-daily` 一直和 `similarity-reposts` 是同一張圖，前幾輪評審每次都把它當成產品問題。

### 全站外框、非頁面介面

| ID | 路由＋查詢 | 角色 | 狀態 | 怎麼重現 | 端點 | 評審集 |
|---|---|---|---|---|---|---|
| `nav-open` | `/` | 訪客 | 手機導覽選單打開（只有 mobile；桌機沒有這顆按鈕） | 點「開啟導覽選單」 | HOME | ★ |
| `search-suggest` | `/` | 訪客 | 頁首搜尋的關鍵字建議清單打開 | 頁首搜尋框輸入「黃仁勳」；`/api/v1/tags/suggest?q=` 回 8 筆。手機先點「搜尋新聞」 | HOME、SUG | ★ |
| `account-menu` | `/` | 讀者 | 帳號選單打開 | session in；點「帳號：林小美」 | HOME、ME | ★ |
| `account-menu-admin` | `/` | 管理員 | 帳號選單打開，多一列「管理後台」 | session admin；同上 | HOME、ME |  |
| `media-card` | `/event/` | 訪客 | 媒體名稱的預覽卡打開（桌機 hover；手機點一下，卡片多「前往…媒體頁」） | hover／tap 事件卡上的媒體圖示 | EVT、CARD | ★ |
| `media-card-error` | `/event/` | 訪客 | 預覽卡：篇數、關鍵字都取不到 | 覆寫瀏覽器端 `/api/v1/media-stats`、`/api/v1/media/*/keywords` → 429 | EVT、CARD |  |
| `touch-hint` | `/event/` | 訪客 | 手機點有 `title` 的非互動元素，出現說明氣泡（只有 mobile） | tap「上榜 N 小時」 | EVT |  |
| `footer-method` | `/ranking/` | 訪客 | 頁尾「本頁的資料來源與計算方式」展開 | 點頁尾的 summary 後捲到該處 | RANK | ★ |
| `install-dialog` | `/` | 訪客 | 「安裝 Web App」步驟對話框 | 沒有 `beforeinstallprompt` 時點頁尾「安裝 Web App」（`window.__installPrompt=null`） | HOME | ★ |
| `pwa-standalone` | `/` | 訪客 | 安裝後的獨立視窗；頁尾改成「已安裝 Web App」 | 以 `display-mode: standalone` 開啟（Chromium `--app=`） | HOME |  |
| `not-found` | `/no-such-page/` | 訪客 | 404，有搜尋框與六個入口 | 直接開 | C0 | ★ |
| `gateway-down` | 任何頁面 | 訪客 | Next 沒有回應時，前門回純文字 `UI temporarily unavailable`（503） | front port 對頁面請求回 503 `text/plain`（文字同 `app/src/ui-proxy.js:82`） | — | ★ |
| `gateway-limited` | 任何頁面 | 訪客 | 超過每分鐘 1200 次，瀏覽器直接顯示英文 JSON（429） | front port 回 429 JSON | — |  |
| `og-event` | `/event/opengraph-image…` | 訪客 | 分享卡：事件表（1200×630，只有一張） | 從 `/event/` 的 `og:image` 取網址後直接開 | `/api/v1/events?limit=4` | ★ |
| `og-eve` | `/eve/4128/opengraph-image…` | 訪客 | 分享卡：單一事件標題 | 同上，頁面換成 `/eve/4128/` | `/api/v1/events/threads/4128` |  |
| `og-empty` | `/event/opengraph-image…` | 訪客 | 分享卡：API 沒資料時的空版 | data error | `/api/v1/events?limit=4` |  |

### 首頁

| ID | 路由＋查詢 | 角色 | 狀態 | 怎麼重現 | 端點 | 評審集 |
|---|---|---|---|---|---|---|
| `home` | `/` | 訪客 | 有資料 | — | HOME | ★ |
| `home-dark` | `/` | 訪客 | 深色 | `prefers-color-scheme: dark` | HOME | ★ |
| `home-signed-in` | `/` | 讀者 | 登入後的頁首，只截視窗（`account-menu` 已涵蓋，改為非 ★） | session in | HOME、ME |  |
| `home-empty` | `/` | 訪客 | 空資料 | data empty；ISR，先請求一次再截 | HOME |  |
| `home-recovery` | `/` | 訪客 | 各區塊取不到資料：排行、焦點事件、新聞量、議題的自動重試用完後的文字與按鈕 | data error，請求一次讓 ISR 重建後再開；等 25 秒（3＋6＋12 秒的重試） | HOME | ★ |

### 事件

| ID | 路由＋查詢 | 角色 | 狀態 | 怎麼重現 | 端點 | 評審集 |
|---|---|---|---|---|---|---|
| `event` | `/event/` | 訪客 | 今日事件 | — | EVT | ★ |
| `event-dark` | `/event/` | 訪客 | 深色 | `prefers-color-scheme: dark` | EVT |  |
| `event-day` | `/event/?day=<快照前一天>` | 訪客 | 過去某一天 | — | EVT |  |
| `event-hours-open` | `/event/` | 訪客 | 「各時段關鍵字」展開 | 點「各時段關鍵字」 | EVT |  |
| `event-hour` | `/event/?view=hour` | 訪客 | 單一小時快照 | — | EVTH | ★ |
| `event-hour-stale` | `/event/?view=hour` | 訪客 | 分群延遲（「分群排程延遲，顯示上次結果」） | 覆寫 `/api/v1/events` 的 `stale: true` | EVTH |  |
| `event-hour-missing` | `/event/?at=2020-01-01T00:00:00Z` | 訪客 | 沒有這個小時的快照，畫面卻寫「暫時無法取得」 | `/api/v1/events?limit=30&at=…` → 404 | EVTH |  |
| `event-empty` | `/event/` | 訪客 | 空資料 | data empty | EVT | ★ |
| `event-loading` | `/event/` | 訪客 | 載入中（3 秒） | API 25 秒才回 | EVT | ★ |
| `event-error` | `/event/` | 訪客 | 載入錯誤：只有標題與一句話，不是 `ErrorState` | data error | EVT | ★ |
| `eve` | `/eve/4128/` | 訪客 | 有資料 | — | EVE | ★ |
| `eve-dark` | `/eve/4128/` | 訪客 | 深色 | `prefers-color-scheme: dark` | EVE | ★ |
| `eve-evidence` | `/eve/4128/` | 訪客 | 「同一事件，各家新聞與 YouTube 怎麼說？」展開：子事件切換與時間線 | 點「展開子事件」；front port 自己回答 `/event-evidence/4128/` | EVE、EVID | ★ |
| `eve-evidence-partial` | `/eve/4128/` | 訪客 | 子事件展開，有影議題不完整或過期 | 同上，`status: "partial"`、`stale: true` | EVE、EVID |  |
| `eve-evidence-error` | `/eve/4128/` | 訪客 | 子事件載入失敗 | 同上，回 503 | EVE、EVID |  |
| `eve-camps` | `/eve/4128/?view=camps#headlines` | 訪客 | 標題對照改成藍綠三欄 | 從 `#headlines` 起截 | EVE | ★ |
| `eve-outlets` | `/eve/4128/?view=outlets#headlines` | 訪客 | 標題對照依媒體 | 從 `#headlines` 起截 | EVE |  |
| `eve-partial` | `/eve/4128/` | 訪客 | 報導分布與走勢缺漏，只剩快照標題 | 覆寫 `/coverage`、`/series` → 500 | EVE |  |
| `eve-error` | `/eve/4128/` | 訪客 | 載入錯誤（`ErrorState`） | data error | EVE | ★ |
| `eve-signed-in` | `/eve/4128/` | 讀者 | 「已追蹤」「已收藏」 | session in（follows、saves 含 4128） | EVE、ME、FOL、SAV |  |
| `eve-headlines` | `/eve/4128/headlines/` | 訪客 | 各媒體標題比較（三欄、差異標示） | — | EVEH | ★ |
| `eve-headlines-empty` | `/eve/4128/headlines/` | 訪客 | 沒有可比較的標題 | 覆寫 coverage 為空、thread 的 `hours[].news` 為空 | EVEH |  |

### 議題與專題

| ID | 路由＋查詢 | 角色 | 狀態 | 怎麼重現 | 端點 | 評審集 |
|---|---|---|---|---|---|---|
| `topic` | `/topic/` | 訪客 | 有資料 | — | TOP | ★ |
| `topic-tag` | `/topic/?tag=<快照中的議題關鍵字>` | 訪客 | 關鍵字篩選：各家開始時間的先後 | — | TOP | ★ |
| `topic-none` | `/topic/?q=zzqxv` | 訪客 | 名稱搜尋沒有結果 | `/api/v1/topics?kind=topic&q=zzqxv` → total 0 | TOP |  |
| `topic-empty` | `/topic/` | 訪客 | 空資料 | data empty | TOP |  |
| `topic-loading` | `/topic/` | 訪客 | 載入中 | API 25 秒才回 | TOP |  |
| `topic-error` | `/topic/` | 訪客 | 載入錯誤：只有一句「議題資料目前無法取得。」 | data error | TOP |  |
| `topic-media` | `/topic/setn/` | 訪客 | 單一媒體的議題（近期更新、已停更、時間不明） | — | TOPM | ★ |
| `topic-media-error` | `/topic/setn/` | 訪客 | API 暫時失敗卻顯示 404（缺陷 3） | `/api/v1/topics?media=setn…` → 500 | TOPM |  |
| `topic-story` | `/topic/setn/3656074/` | 訪客 | 有資料 | — | TOPS | ★ |
| `topic-story-empty` | `/topic/setn/3656074/` | 訪客 | 還沒有新聞清單 | 覆寫 `stories: []` | TOPS |  |
| `feature` | `/feature/` | 訪客 | 專題總表，有資料 | — | FEA | ★ |
| `feature-media` | `/feature/<media>/` | 訪客 | 單一媒體的專題 | 取 `/feature/` 第一個有專題的媒體 | TOPM | ★ |
| `feature-story` | `/feature/<media>/<id>/` | 訪客 | 單一專題（文章版面＋專題相關新聞） | 取有 `articleId` 的專題 | TOPS、ART | ★ |
| `feature-story-pending` | `/feature/<media>/<id>/` | 訪客 | 專題內文尚待擷取 | 同上，`articleId: null` | TOPS |  |

### 標籤與標籤群組

| ID | 路由＋查詢 | 角色 | 狀態 | 怎麼重現 | 端點 | 評審集 |
|---|---|---|---|---|---|---|
| `tag` | `/tag/黃仁勳/` | 訪客 | 有資料 | — | TAG | ★ |
| `tag-dark` | `/tag/黃仁勳/` | 訪客 | 深色 | `prefers-color-scheme: dark` | TAG |  |
| `tag-camp` | `/tag/黃仁勳/?camp=green` | 訪客 | 篩選綠營媒體 | — | TAG | ★ |
| `tag-hour` | `/tag/黃仁勳/?hours=24&flow=hour` | 訪客 | 24 小時、關鍵字變化改每小時 | — | TAG |  |
| `tag-empty` | `/tag/黃仁勳/` | 訪客 | 空資料 | data empty | TAG |  |
| `tag-history-error` | `/tag/黃仁勳/` | 訪客 | 圖表「← 更早」載入失敗，按鈕變「重試載入」 | 點「← 更早」；瀏覽器端 `/series?…`、`/flow?…` → 500 | TAG |  |
| `tag-error` | `/tag/黃仁勳/` | 訪客 | 載入錯誤（`ErrorState`） | data error | TAG |  |
| `tag-signed-in` | `/tag/黃仁勳/` | 讀者 | 多「換圖」「改關係」，追蹤鈕為「已追蹤」 | session in | TAG、ME、FOL |  |
| `tag-follow-error` | `/tag/黃仁勳/` | 讀者 | 按追蹤失敗，畫面沒有變化（缺陷 2） | session in；`PUT /auth/me/follows` → 500，點追蹤鈕 | TAG、ME、FOL |  |
| `tag-picture-out` | `/tag/黃仁勳/picture/` | 訪客 | 登入前只有一句話 | session out | PIC |  |
| `tag-picture` | `/tag/黃仁勳/picture/` | 讀者 | 候選圖投票與上傳 | session in；`/auth/pictures/黃仁勳` 回 3–4 張候選，其中一張自己投過、一張自己上傳 | PIC、ME | ★ |
| `tag-picture-empty` | `/tag/黃仁勳/picture/` | 讀者 | 沒有候選、今天上傳額度用完 | `candidates: []`、`uploadsLeft: 0` | PIC、ME |  |
| `tag-picture-admin` | `/tag/黃仁勳/picture/` | 管理員 | 多「管理員選定」「這不是人物」「解除選定」 | `admin: true, locked: true` | PIC、ME |  |
| `tag-picture-error` | `/tag/黃仁勳/picture/` | 讀者 | 載入失敗，有「重新載入」 | `GET /auth/pictures/黃仁勳` → 500 | PIC、ME |  |
| `tag-relations-out` | `/tag/黃仁勳/relations/` | 訪客 | 登入前可看題目，按鈕是「登入後回答」 | session out；candidates 回 `signedIn: false` | REL |  |
| `tag-relations` | `/tag/黃仁勳/relations/` | 讀者 | 逐題判斷、候選清單展開、提案表單 | session in；點「全部候選與你的回答」 | REL、ME | ★ |
| `tag-relations-done` | `/tag/黃仁勳/relations/` | 讀者 | 沒有待判斷的問題 | `candidates: []` | REL、ME |  |
| `tag-relations-error` | `/tag/黃仁勳/relations/` | 讀者 | 載入失敗，只有一句話 | candidates → 500 | REL、ME |  |
| `group` | `/group/` | 訪客 | 標籤群組總表 | — | GRP | ★ |
| `group-error` | `/group/` | 訪客 | API 失敗：兩個標題下面全空（缺陷 16） | `/api/v1/tag-groups/overview?days=7` → 500 | GRP |  |
| `group-detail` | `/group/<id>/` | 訪客 | 群組內標籤比較表 | 取快照中有子群組的群組 | GRP | ★ |
| `group-detail-empty` | `/group/<id>/?days=1` | 訪客 | 這段期間沒有標籤上榜 | `ranking: []` | GRP |  |

### 關鍵字排行

| ID | 路由＋查詢 | 角色 | 狀態 | 怎麼重現 | 端點 | 評審集 |
|---|---|---|---|---|---|---|
| `ranking` | `/ranking/` | 訪客 | 有資料 | — | RANK | ★ |
| `ranking-dark` | `/ranking/` | 訪客 | 深色 | `prefers-color-scheme: dark` | RANK |  |
| `ranking-blue` | `/ranking/?category=blue` | 訪客 | 藍營分類 | — | RANK |  |
| `ranking-growth` | `/ranking/?order=growth&gate=broad` | 訪客 | 正在發酵＋多家跟進，下方出現提示與「顯示此分類全部升溫關鍵字」 | — | RANK | ★ |
| `ranking-empty` | `/ranking/` | 訪客 | 空資料 | data empty | RANK |  |
| `ranking-unavailable` | `/ranking/` | 訪客 | 基準媒體資料不足，暫不提供排行 | `snapshot.available: false` | RANK |  |
| `ranking-loading` | `/ranking/` | 訪客 | 載入中 | API 25 秒才回 | RANK |  |
| `ranking-error` | `/ranking/` | 訪客 | 載入錯誤（`ErrorState`） | data error | RANK | ★ |
| `ranking-new` | `/ranking/new/` | 訪客 | 新出現的關鍵字 | — | NEW | ★ |
| `ranking-new-none` | `/ranking/new/?days=7&min=30` | 訪客 | 0 個關鍵字，沒有說明也沒有下一步 | `total: 0, keywords: []` | NEW |  |

### 媒體

| ID | 路由＋查詢 | 角色 | 狀態 | 怎麼重現 | 端點 | 評審集 |
|---|---|---|---|---|---|---|
| `media` | `/media/` | 訪客 | 有資料 | — | MED | ★ |
| `media-camp` | `/media/?camp=green` | 訪客 | 篩選綠營 | — | MED |  |
| `media-none` | `/media/?camp=green&scope=cn` | 訪客 | 篩選組合沒有媒體：只剩表頭（缺陷 12） | — | MED | ★ |
| `media-error` | `/media/` | 訪客 | 載入錯誤：只有一句「媒體統計目前無法取得。」 | data error | MED |  |
| `media-outlet` | `/media/udn/` | 訪客 | 有資料 | — | OUT | ★ |
| `media-outlet-dark` | `/media/udn/` | 訪客 | 深色 | `prefers-color-scheme: dark` | OUT |  |
| `media-outlet-sidebar` | `/media/udn/` | 訪客 | 手機「媒體資料、流量與媒體關係」展開（只有 mobile） | 點該列 | OUT |  |
| `media-outlet-none` | `/media/udn/?q=zzqxv` | 訪客 | 媒體內搜尋沒有結果 | content → `count: 0` | OUT |  |
| `media-outlet-error` | `/media/udn/` | 訪客 | 載入錯誤：整頁只剩一句話 | `/api/v1/media/udn/content…` → 500 | OUT |  |
| `media-references` | `/media/udn/references/` | 訪客 | 來源／引用關係 | — | REF | ★ |
| `media-references-error` | `/media/udn/references/` | 訪客 | 關係圖或引用文章取不到 | `/api/v1/similarity…` → 500 | REF |  |
| `media-traffic` | `/media/traffic/` | 訪客 | 流量與排名 | — | TRA | ★ |
| `media-traffic-none` | `/media/traffic/?q=zzqxv` | 訪客 | 沒有符合條件的媒體 | — | TRA |  |
| `media-traffic-admin` | `/media/traffic/` | 管理員 | 修正台灣占比的對話框 | session admin；點台灣占比欄的編輯鈕 | TRA、ME |  |

### 媒體關係

| ID | 路由＋查詢 | 角色 | 狀態 | 怎麼重現 | 端點 | 評審集 |
|---|---|---|---|---|---|---|
| `similarity` | `/similarity/` | 訪客 | 關係圖 | 等 `aria-busy=false` | SIM | ★ |
| `similarity-table` | `/similarity/?view=media#graph-browser` | 訪客 | 各家媒體關係表 | 捲到 `#graph-browser` | SIM |  |
| `similarity-evidence` | `/similarity/?view=evidence&node=udn#graph-browser` | 訪客 | 新聞對照：篩選列與兩篇差異 | 捲到 `#graph-browser`；`/api/v1/similarity/evidence?…` 回兩種關係各一 | SIM、SEV | ★ |
| `similarity-evidence-none` | 同上加 `&q=zzqxv` | 訪客 | 篩選沒有符合的文章 | evidence → `total: 0` | SIM、SEV |  |
| `similarity-evidence-error` | `/similarity/?view=evidence#graph-browser` | 訪客 | 新聞對照載入失敗，有「重新載入」 | evidence → 500 | SIM、SEV |  |
| `similarity-full` | `/similarity/` | 訪客 | 全螢幕（或整個視窗） | 點「全螢幕」 | SIM |  |
| `similarity-error` | `/similarity/` | 訪客 | 取不到分析資料：只有標題與「重新載入」連結 | `/api/v1/similarity…` → 500 | SIM |  |
| `similarity-sources` | `/similarity/sources/` | 訪客 | 來源排行 | — | SRC | ★ |
| `similarity-sources-none` | `/similarity/sources/?sourceQ=zzqxv` | 訪客 | 沒有符合篩選的來源 | — | SRC |  |
| `similarity-daily` | `/similarity/daily/` | 訪客 | 轉址到 `/similarity/reposts/`，畫面相同（改為非 ★，避免評審看到兩張一樣的圖） | — | REP |  |
| `similarity-daily-empty` | `/similarity/daily/` | 訪客 | 空資料（同樣轉址） | data empty | REP |  |
| `similarity-reposts` | `/similarity/reposts/` | 訪客 | 有資料 | 等圖表畫完 | REP | ★ |
| `similarity-reposts-dark` | `/similarity/reposts/` | 訪客 | 深色 | `prefers-color-scheme: dark` | REP |  |
| `similarity-reposts-error` | `/similarity/reposts/` | 訪客 | 取不到每日統計，有「重試」 | `/api/v1/similarity/daily?…` → 500 | REP |  |
| `similarity-about` | `/similarity/about/` | 訪客 | 擷取狀態 | — | SRC | ★ |

### 署名與記者

| ID | 路由＋查詢 | 角色 | 狀態 | 怎麼重現 | 端點 | 評審集 |
|---|---|---|---|---|---|---|
| `byline` | `/byline/?kind=desk` | 訪客 | 編輯部／團隊署名 | — | BYL | ★ |
| `byline-none` | `/byline/?kind=desk&q=zzqxv` | 訪客 | 沒有符合篩選的署名 | `total: 0, bylines: []` | BYL |  |
| `byline-error` | `/byline/?kind=desk` | 訪客 | 取不到署名資料 | data error | BYL |  |
| `byline-detail` | `/byline/<key>/` | 訪客 | 單一署名的文章與原文角色 | 取快照第一個 desk key | BYL | ★ |
| `journalist` | `/journalist/` | 訪客 | 記者總表（與 `/byline/` 預設分頁同一元件） | — | JOU | ★ |
| `journalist-filters` | `/journalist/` | 訪客 | 進階篩選展開、詳細欄位打開 | 點「進階篩選」，勾「詳細欄位」 | JOU |  |
| `journalist-empty` | `/journalist/` | 訪客 | 空資料 | data empty | JOU |  |
| `journalist-person` | `/journalist/廖賢龍/` | 訪客 | 有資料 | — | JOU | ★ |
| `journalist-person-error` | `/journalist/廖賢龍/` | 訪客 | 取不到資料：整頁只剩一句話 | `/api/v1/journalists/廖賢龍…` → 500 | JOU |  |

### 看寫法

| ID | 路由＋查詢 | 角色 | 狀態 | 怎麼重現 | 端點 | 評審集 |
|---|---|---|---|---|---|---|
| `writing` | `/writing/` | 訪客 | 轉述社群貼文 | — | WRI | ★ |
| `writing-filtered` | `/writing/?role=公職政治#articles` | 訪客 | 篩選中，有「清除條件」 | 捲到 `#articles` | WRI |  |
| `writing-error` | `/writing/` | 訪客 | 取不到統計，下方清單又寫「沒有符合條件的報導」 | data error | WRI |  |
| `writing-titles` | `/writing/titles/` | 訪客 | 標題用詞 | — | WRI | ★ |

### 文章與搜尋

| ID | 路由＋查詢 | 角色 | 狀態 | 怎麼重現 | 端點 | 評審集 |
|---|---|---|---|---|---|---|
| `search` | `/search/` → `/article/` | 訪客 | 還沒輸入搜尋字，轉到最新文章（代表 `/article/`） | — | LST | ★ |
| `article-list-error` | `/article/` | 訪客 | 文章列表取不到 | data error | LST |  |
| `search-results` | `/search/?q=黃仁勳` | 訪客 | 有結果 | — | SEA | ★ |
| `search-none` | `/search/?q=zzqxv` | 訪客 | 沒有結果 | — | SEA | ★ |
| `search-loading` | `/search/?q=黃仁勳` | 訪客 | 載入中 | API 25 秒才回 | SEA |  |
| `search-error` | `/search/?q=黃仁勳` | 訪客 | 載入錯誤：只有一句話 | data error | SEA |  |
| `article-query` | `/article/query/` | 訪客 | 進階查詢，預設近 7 天 | — | QRY |  |
| `article-query-invalid` | `/article/query/?from=2026-11-01&to=2026-12-31` | 訪客 | 表單驗證：「日期範圍最多 31 天。」 | — | QRY | ★ |
| `article-query-none` | `/article/query/?q=zzqxv` | 訪客 | 沒有符合的文章 | articles → 0 筆 | QRY |  |
| `article` | `/article/103767383/` | 訪客 | 有擷取正文 | — | ART | ★ |
| `article-dark` | `/article/103767383/` | 訪客 | 深色 | `prefers-color-scheme: dark` | ART |  |
| `article-no-body` | `/article/<id>/` | 訪客 | 沒有正文：只有內文狀態與原站連結 | 覆寫 content：`body: null`、`summary: null`、`status` 為失敗類 | ART | ★ |
| `article-error` | `/article/103767383/` | 訪客 | 載入錯誤：整頁只剩一句話 | `/api/v1/articles/103767383/content` → 500 | ART |  |
| `article-signed-in` | `/article/103767383/` | 讀者 | 登入後（收藏按鈕），只截視窗 | session in | ART、ME、SAV |  |
| `article-report` | `/article/103767383/` | 讀者 | 「回報這篇的錯誤」對話框 | session in；點「回報錯誤」 | ART、ME、SAV、RPT | ★ |
| `article-report-error` | `/article/103767383/` | 讀者 | 回報送出失敗 | `POST /auth/me/reports` → 409「每天最多回報 N 次」 | ART、ME、RPT |  |
| `article-report-sent` | `/article/103767383/` | 讀者 | 回報送出成功 | POST → 200 | ART、ME、RPT |  |
| `article-admin` | `/article/103767383/` | 管理員 | 全文（管理員限定）與「編輯這篇」 | session admin；`/auth/admin/articles/103767383/body` 回全文 | ART、ME、SAV | ★ |

### 我的新文易數與登入

| ID | 路由＋查詢 | 角色 | 狀態 | 怎麼重現 | 端點 | 評審集 |
|---|---|---|---|---|---|---|
| `my-saved-out` | `/my/saved/` | 訪客 | 登入前（五個 `/my/` 分頁共用同一張卡） | session out | ME | ★ |
| `my-unavailable` | `/my/` | 訪客 | `/auth/me` 失敗時寫「登入功能尚未開放。」，頁首登入鈕也消失（缺陷 4） | `GET /auth/me` → 500 | ME |  |
| `my` | `/my/` | 讀者 | 我的動態，有事件、報導與「換個角度看」 | session in；feed 含 1 個事件、6 篇報導；suggestions 含 `reading.otherSide` | ME、FEED、SAV | ★ |
| `my-empty` | `/my/` | 讀者 | 還沒有追蹤任何東西 | feed `follows: []` | ME、FEED |  |
| `my-expired` | `/my/` | 讀者 | 打開頁面後工作階段到期，整頁只剩英文 `sign in first`（缺陷 5） | `/auth/me` 回已登入，`/auth/me/feed` → 401 `{"error":"sign in first"}` | ME、FEED | ★ |
| `my-saved` | `/my/saved/` | 讀者 | 登入後有收藏 | session in | ME、SAV | ★ |
| `my-saved-edit` | `/my/saved/` | 讀者 | 編輯註記 | 點「修改註記」 | ME、SAV |  |
| `my-saved-empty` | `/my/saved/` | 讀者 | 登入後沒有收藏 | session in、data empty | ME、SAV | ★ |
| `my-saved-stuck` | `/my/saved/` | 讀者 | 清單讀取失敗，永遠停在「載入中…」（缺陷 1） | `GET /auth/me/saves` → 500 | ME、SAV | ★ |
| `my-following` | `/my/following/` | 讀者 | 登入後有追蹤 | session in | ME、FOL、FEED | ★ |
| `my-following-suggest` | `/my/following/` | 讀者 | 搜尋可追蹤項目的建議清單 | 輸入「黃」；三個 suggest 端點各回幾筆 | ME、FOL、FSUG |  |
| `my-following-dark` | `/my/following/` | 讀者 | 深色 | session in | ME、FOL、FEED |  |
| `my-following-empty` | `/my/following/` | 讀者 | 登入後沒有追蹤 | session in、data empty | ME、FOL、FEED |  |
| `my-reading-off` | `/my/reading/` | 讀者 | 閱讀紀錄關閉，說明與開啟按鈕 | `prefs.history: false`；report `total: 0` | ME、READ |  |
| `my-reading` | `/my/reading/` | 讀者 | 閱讀報告有資料 | `prefs.history: true`；report 有媒體、陣營、主題、最近讀過 | ME、READ | ★ |
| `my-reading-error` | `/my/reading/` | 讀者 | 開啟失敗，整頁被錯誤訊息取代 | 點「開啟閱讀紀錄」；`PUT /auth/me/prefs` → 500 | ME、READ |  |
| `my-settings` | `/my/settings/` | 讀者 | 設定：私人 RSS、隱藏的媒體、金鑰、回報紀錄都有資料 | session in，五個端點都有值 | ME、SET | ★ |
| `my-settings-key` | `/my/settings/` | 讀者 | 剛建立的金鑰只顯示一次 | 填名稱後按「建立金鑰」；POST 回假的 `key` | ME、SET |  |
| `my-settings-empty` | `/my/settings/` | 讀者 | 都還沒建立 | url null、keys []、reports []、hiddenMedia [] | ME、SET |  |
| `login` | `/login/` | 訪客 | 登入頁 | session out | ME |  |
| `login-error` | `/login/?error=cancelled` | 訪客 | 取消或失敗後回到登入頁 | session out | ME | ★ |
| `login-signed-in` | `/login/` | 讀者 | 已經登入 | session in | ME |  |

### 管理後台

| ID | 路由＋查詢 | 角色 | 狀態 | 怎麼重現 | 端點 | 評審集 |
|---|---|---|---|---|---|---|
| `admin-out` | `/admin/` | 訪客 | 登入前：說明與登入連結 | session out | ME |  |
| `admin-denied` | `/admin/` | 讀者 | 沒有權限：「這個頁面只開放給管理員。」 | session in（role reader） | ME | ★ |
| `admin-reports` | `/admin/` | 管理員 | 讀者回報，待處理 | session admin；reports 含標籤增減與一般留言 | ME、ADM-R | ★ |
| `admin-reports-empty` | `/admin/` | 管理員 | 沒有待處理的回報 | `reports: []` | ME、ADM-R |  |
| `admin-reports-error` | `/admin/` | 管理員 | 讀取失敗；切到別的狀態也一直顯示錯誤（缺陷 7） | 第一次 → 500，之後正常；再點「已採納」 | ME、ADM-R |  |
| `admin-media` | `/admin/media/` | 管理員 | 所有媒體總表 | session admin | ME、ADM-M | ★ |
| `admin-media-editor` | `/admin/media/?media=udn&url=<文章網址>` | 管理員 | 單一媒體：標籤、這篇文章、爬蟲、AI 規則、robots、修改紀錄 | session admin | ME、ADM-M | ★ |
| `admin-media-unknown` | `/admin/media/?url=https://example.com/a` | 管理員 | 認不出是哪家媒體 | lookup `candidates: []` | ME、ADM-M |  |
| `admin-media-refetch` | `/admin/media/?media=udn&url=<文章網址>` | 管理員 | 重抓中／失敗的進度文字 | 點「重抓這一篇」；POST 延遲後回 `failed: 1` | ME、ADM-M |  |
| `admin-tags` | `/admin/tags/` | 管理員 | 分類與群組，已選一個群組 | 點一個群組 | ME、ADM-G | ★ |
| `admin-tags-submissions` | `/admin/tags/?view=submissions` | 管理員 | 關係投稿 | submissions 有 pending | ME、ADM-S | ★ |
| `admin-tags-relations` | `/admin/tags/?view=relations&tag=沈政男` | 管理員 | 文章關係 | — | ME、ADM-W | ★ |
| `admin-tags-pictures` | `/admin/tags/?view=pictures` | 管理員 | 標籤配圖（投稿、人物、其他） | — | ME、ADM-S、ADM-P | ★ |
| `admin-accounts` | `/admin/accounts/` | 管理員 | 帳號與活動 | 假帳號 5 筆，含設定檔管理員、授權管理員、讀者 | ME、ADM-A | ★ |
| `admin-accounts-error` | `/admin/accounts/` | 管理員 | 讀取失敗卻顯示「共 0 個帳號」（缺陷 7） | `/auth/users` → 500 | ME、ADM-A |  |
| `admin-database` | `/admin/database/` | 管理員 | 資料庫入口 | session admin | ME | ★ |

### API、資料蒐集、本站流量、方法

| ID | 路由＋查詢 | 角色 | 狀態 | 怎麼重現 | 端點 | 評審集 |
|---|---|---|---|---|---|---|
| `api-docs` | `/api/` | 訪客 | API 文件 | — | API | ★ |
| `api-docs-error` | `/api/` | 訪客 | 規格讀不到，改列連結 | data error | API |  |
| `api-status` | `/api/status/` | 訪客 | 全部正常 | `/api/status` 回 `ok` | STA |  |
| `api-status-degraded` | `/api/status/` | 訪客 | 部分服務無法使用 | `status: "degraded"`，Nearline `unavailable` | STA | ★ |
| `api-status-error` | `/api/status/` | 訪客 | 取不到狀態 | `/api/status` → 500 | STA |  |
| `crawlers` | `/crawlers/` | 訪客 | 新聞爬蟲 | — | CRA | ★ |
| `crawlers-none` | `/crawlers/?q=zzqxv` | 訪客 | 沒有符合條件的媒體 | — | CRA |  |
| `crawlers-error` | `/crawlers/` | 訪客 | 爬蟲資訊取不到 | data error | CRA |  |
| `crawlers-traffic` | `/crawlers/traffic/` | 訪客 | 流量資料抓取狀態 | — | TRC | ★ |
| `observe` | `/observe/` | 訪客 | 本站流量，近 28 天 | — | OBS | ★ |
| `observe-empty` | `/observe/` | 訪客 | 各區塊都沒有資料 | traffic、search、vitals 為 null，content、pages 為 [] | OBS |  |
| `observe-error` | `/observe/` | 訪客 | 觀測資料取不到 | data error | OBS |  |
| `observe-opt-out` | `/observe/opt-out/` | 訪客 | 不計入統計；已關閉後的狀態與「恢復計入統計」 | 點「關閉這個瀏覽器的統計」 | C0 | ★ |
| `method` | `/method/` | 訪客 | 完整的資料來源與計算方式 | — | C0 | ★ |

### 4.4 程式有寫、但 fixture 很難拍到的

- `global-error.tsx`、`app/error.tsx`：要讓根版面或首頁本身丟出例外；首頁的 API 失敗都已經接住。
- `/admin/db/`（Adminer）與 Google 帳號選擇頁：不是本站畫的。
- 瀏覽器內建的 `confirm()`。
- `/topic/`、`/media/`、`/search/`、`/article/`、`/event/` 的 `error.tsx`：API 失敗時頁面自己先接住，實際上不會走到（缺陷 8）。

## 5. 使用者看得到、但從程式碼就能確定有問題

> **處理情形（2026-12-24）**：這份清單是改版前的盤點，內文保留原樣。5.1 的 1–10、5.2 的 11–23 與 5.3 的 24–40 都已處理，只有兩處刻意不同：第 22 條，換圖頁的候選圖仍要登入才看得到，因為裡面有讀者上傳的圖，未登入時改顯示目前使用的圖；第 6 條，復原收藏後「收藏時間」會是復原的當下，因為伺服器重新建立那一筆。另外改了一條分類規則：公司的「執行長」不再被當成公職而歸入政治人物（`app/src/tag-groups/rules.ts`）。這條**沒有本人授權，合併前待決**，見 PR #54。

由嚴重到輕微。路徑省略 `web/src/`；`(site)` 是 `app/(site)`。每一條都對過程式碼；「建議」只是方向。

### 5.1 會讓人卡住、誤解或遺失資料

1. **收藏、追蹤清單讀取失敗時永遠停在「載入中…」** —— `lib/reader.ts:74-82` 把錯誤吞掉，值一直是 `undefined`；`(site)/my/saved/Saved.tsx:12`、`(site)/my/following/Following.tsx:138`、`(site)/my/reading/Reading.tsx:59` 都把 `undefined` 當載入中。工作階段在開著頁面時過期（401）、伺服器 500、斷線都會遇到，只能自己想到要重新整理。各頁的追蹤、收藏鈕也會一直反灰。建議：store 保留錯誤狀態，顯示原因與「重新載入」；401 顯示登入卡。
2. **追蹤、收藏失敗沒有任何看得見的回饋** —— 錯誤只放在 `title` 與 `sr-only`（`components/reader/SaveButton.tsx:29,45`、`FollowButton.tsx:36,52`）；手機沒有 hover，`TouchTitleHint` 又略過按鈕。推薦膠囊直接丟掉錯誤（`(site)/my/Suggestions.tsx:52`）。例如追蹤已達上限時，按了像沒反應。建議：按鈕旁或通知列顯示原因。
3. **暫時失敗被說成「找不到這個頁面」** —— `components/TopicMediaView.tsx:28`、`components/TopicStoriesView.tsx:15`、`(site)/feature/[media]/[id]/page.tsx:21`、`(site)/group/[id]/page.tsx:14,33` 把「讀取失敗」與「不存在」都當成 `null` 後 `notFound()`。讀者會以為議題或群組被刪了，也沒有重試。單一事件頁已經分開處理（`lib/event-thread-api.ts:33-36`），這四處沒有。建議：比照事件頁，只有 404 才 `notFound()`。另外 `(site)/topic/loading.tsx:3` 的註解說底下沒有頁面會 `notFound()`，其實兩個議題子頁都會，所以真的不存在時會先閃一次骨架。
4. **`/auth/me` 一次失敗，全站變成「登入功能尚未開放」** —— `lib/session.ts:14-15` 把任何失敗當成沒有開放登入，而且整個頁面生命週期只問一次。已登入的人會看到帳號、追蹤、收藏鈕全部消失，`/my/`、`/admin/` 說功能沒開放。建議：分出「暫時無法確認登入狀態」並重試。
5. **我的動態與閱讀報告出錯時，整頁只剩一句伺服器訊息，常是英文** —— `(site)/my/MyFeed.tsx:60`、`(site)/my/reading/Reading.tsx:58`。會看到 `sign in first`、`HTTP 500`；閱讀報告連「開啟紀錄」按失敗都會把整頁換掉，沒有重試或登入。建議：保留原內容，錯誤放在動作旁，附重試；401 引導登入。
6. **取消收藏會直接刪掉自己寫的註記** —— `(site)/my/saved/Saved.tsx:112` 與文章頁的「已收藏」（`SaveButton.tsx:34`）都立刻刪除整筆（伺服器 `app/src/reader/routes.ts:234`），不確認也不能復原。閱讀紀錄、金鑰、RSS 都有確認，只有這裡沒有。建議：有註記時提供「復原」。
7. **後台與設定頁把讀取失敗說成別的事實** —— 帳號頁失敗顯示「共 0 個帳號，管理員 0 個」（`(site)/admin/accounts/Accounts.tsx:67`）；群組標籤失敗永遠「載入中…」（`(site)/admin/tag-groups/TagGroupEditor.tsx:265,311`）；讀者回報一旦失敗，切到其他狀態仍一直顯示舊錯誤，因為成功時沒有清掉（`(site)/admin/Reports.tsx:35-39,53`）。設定頁的「我的回報」失敗時也寫成「還沒有回報。」（`(site)/my/settings/Settings.tsx:245`）。建議：失敗、空、載入分開。
8. **同樣是讀取失敗，兩種待遇** —— 單一事件、標籤、排行有 `ErrorState`（重新載入、返回、編號）；事件表、媒體總表、單一媒體、文章、最新文章、搜尋、記者、署名、議題表、寫法、本站流量、爬蟲只剩一句「請稍後重新整理」，沒有按鈕（例 `(site)/event/page.tsx:54-60`、`(site)/media/page.tsx:207-213`、`(site)/media/[media]/page.tsx:102`、`(site)/article/[id]/page.tsx:32`、`(site)/search/page.tsx:71`）。裝成 App 後沒有網址列的重新整理鈕，等於死路。這些路由的 `error.tsx` 因此幾乎不會出現。建議：全部用同一個錯誤元件。
9. **首頁失敗時說出不正確的話** —— 事件資料全部讀不到時，藍綠溫差寫「今天沒有藍綠落差明顯的事件。」（`app/page.tsx:85-86`）；記者與關係圖失敗寫「整理中」，不會重試（`:120`、`:177`）；焦點事件放棄重試後標題仍是「焦點事件載入中」（`:381`）。同一頁的排行、新聞量、議題卻有重試鈕。建議：沿用同一套重試區塊。
10. **登入取消或失敗後，回不到原本的頁面** —— 前門只帶 `?error=`（`app/src/auth/google-login.ts:153`），`(site)/login/page.tsx:27` 拿不到 `next`，重新登入後落在首頁。另外追蹤、收藏、回報的登入連結只帶路徑（`FollowButton.tsx:26`、`SaveButton.tsx:19`、`ReportButton.tsx:46`），篩選、頁碼會不見；頁首的登入鈕則有保留。建議：失敗轉址帶回 `next`，四處用同一個函式。

### 5.2 資訊不一致、找不到路

11. **從署名頁點過去，期間悄悄變了** —— `(site)/byline/[key]/page.tsx:43` 送 `days=2` 或 `30`，進階查詢只認 1、3、7、31，其他一律變 7 天；`:81` 送 `hours=48`，記者頁不認 48，變成 7 天（`(site)/journalist/[name]/page.tsx:31`）。預設就是 48 小時，所以幾乎每次都會遇到，兩頁篇數對不起來。建議：對應到最接近的選項，或補上這些選項。
12. **媒體總表篩到沒有媒體時只剩表頭** —— `(site)/media/page.tsx:406` 直接 `rows.map`，沒有空狀態；四組篩選可以疊加，很容易遇到。流量、爬蟲、署名的表格都有「沒有符合」。建議：寫明目前條件並提供「清除篩選」。
13. **標籤頁換期間會丟掉其他選擇** —— `(site)/tag/[tag]/page.tsx:168` 自己組網址，換 24 小時／3 天／7 天時，綠營或藍營篩選與「每小時」都被清掉；同頁其他連結用 `link()` 會保留。建議：改用同一個函式。
14. **進到細節頁後，導覽不亮** —— `lib/site-nav.ts:27,37` 沒有把 `/eve/` 算進「事件」、`/tag/` 與 `/group/` 算進「關鍵字」，搜尋頁也沒有歸到「文章」。讀者最常待的兩種頁面看不出自己在哪一區。「署名」已經用 `also` 處理記者頁。建議：同樣補上 `also`。
15. **紅、綠的意思各頁相反，又撞到陣營色** —— 首頁排行上升是綠色（`app/_home/home.module.css:191`），標籤群組下降是綠色（`(site)/group/page.tsx:24`、`(site)/group/[id]/GroupRankingTable.tsx:81`），排行頁與標籤頁上升是玫瑰紅、下降是灰（`(site)/ranking/page.tsx:432-433`）。程式註解自己寫綠與藍只代表陣營。建議：統一成排行頁的規則。
16. **標籤群組總表失敗時是一片空白，而且幾乎走不到** —— `(site)/group/page.tsx:77` 把失敗變成空陣列，畫面只剩「身分／類型」「主題大類」兩個標題。站內只有群組頁麵包屑與方法頁連過來。建議：加錯誤狀態，並從關鍵字排行給入口。
17. **「各媒體標題比較」是孤兒頁** —— `/eve/[id]/headlines/` 在站內、RSS、sitemap 都沒有連結，讀者找不到。標題點下去直接離開本站，沒有外連圖示（`HeadlineComparison.tsx:55`），和其他列表相反；開關寫著「Highlight 差異」（`:79`）。建議：從事件頁「標題對照」連過去，或併入 `?view=camps`。
18. **沒有這個小時的事件表，說成暫時故障** —— `(site)/event/page.tsx:94-96`：`?at=` 指向沒有快照的時段（舊網址會轉到這裡）時，API 回 404，畫面寫「暫時無法取得，請稍後重新整理」，連日期列都沒有。建議：說明沒有這個時段，給當天與最新的連結。
19. **日期欄一改就送出** —— `components/EventDayNav.tsx:120`：用鍵盤改日或月時，第一個數字就可能構成有效日期，頁面立刻跳走。備用的「前往」鈕是 `sr-only`，Tab 會停在看不見的地方（`:124`）。建議：離開欄位或按 Enter 再送出，按鈕取得焦點時要看得見。
20. **五個主要頁面沒有頁名** —— `/article/`、`/article/query/`、`/byline/`、`/journalist/`、`/similarity/sources/` 沒有 `h1`，一進去就是分頁與篩選；同組的其他頁都有。讀螢幕軟體的人也沒有標題可跳。建議：補上與導覽一致的頁名。
21. **同一個地方有好幾個名字** —— 導覽「媒體」、分頁「收錄概況」、頁名「媒體與文章數」、麵包屑「媒體」；選單「我的收藏」、分頁「收藏」；回報成功說去「我的設定」，實際叫「設定」（`ReportButton.tsx:89`）。帳號選單也漏了「追蹤清單」（`AccountMenu.tsx:10-15`），我的分頁卻有。建議：選單、分頁、頁名用同一張表。
22. **換圖與改關係兩個姊妹頁行為不同** —— 沒登入時，關係頁看得到題目，換圖頁只有一句話、看不到候選圖（`PictureVote.tsx:64`）；讀取失敗時，換圖頁有「重新載入」，關係頁只有訊息（`RelationVote.tsx:109`）。建議：兩頁都先給看、再請登入，錯誤都可重試。
23. **寫法頁失敗時，清單說沒有符合的報導** —— `(site)/writing/page.tsx:204`、`(site)/writing/titles/page.tsx:104` 把讀取失敗當成空清單，上面卻寫「暫時無法取得統計」。

### 5.3 回饋、文案、操作細節

24. **伺服器的英文錯誤直接給讀者看** —— 例如 `no such article`、`no such event`、`label: name the key…`、`message: say what is wrong`、`HTTP 500`（`app/src/reader/routes.ts:273-335`、`app/src/reader/validate.ts:61-179`、`lib/reader.ts:43`），出現在回報、追蹤、收藏、設定。前門故障也是英文純文字（`app/src/ui-proxy.js:82`）。建議：前端依代碼翻成中文；故障頁做成最小的中文頁。
25. **「隱藏這家」與「取消隱藏」失敗沒有反應** —— `(site)/my/MyFeed.tsx:73`、`(site)/my/settings/Settings.tsx:106` 沒有接住錯誤，也沒有處理中的樣子。隱藏成功後文章直接消失，沒有復原。
26. **追蹤搜尋打太快就會失靈** —— `(site)/my/following/Following.tsx:162` 停頓 60 毫秒就送三個請求，公開 API 每分鐘只有 60 次，連打二十個字左右就被擋，建議清單會安靜地變空。頁首搜尋也共用同一個額度。建議：拉長間隔，被限流時說明。
27. **進階查詢可能要等十秒** —— `(site)/article/query/page.tsx:52-55` 為了來源建議清單等整份關係圖，而這頁沒有骨架，只有頁首一條細線。建議：來源清單改成瀏覽器端再讀。
28. **手機的點擊範圍偏小（44 px 以下）** —— 篩選膠囊 32 px（`FilterChips.tsx:6`）、分頁 36 px（`SectionTabs.tsx:14`）、追蹤與收藏 32 px（`FollowButton.tsx:9`）、深淺色 34 px（`ThemeToggle.tsx:27`）、搜尋鈕寬 32 px（`SiteHeader.tsx:98`）、頁尾連結 32 px、「隱藏這家」28 px（`MyFeed.tsx:137`）、投票鈕約 26 px（`PictureVote.tsx:232`）、「看更多欄」約 22 px（`TableScroller.tsx:111`）、文章列的原站圖示高 20 px（`ArticleResults.tsx:190`）。`+N` 媒體鈕已經用 `pointer-coarse:min-h-11`，可以照做。
29. **有些新聞列沒有印出原始網址** —— 專案規則要求每列都印。沒有做到的：最新文章與搜尋結果只有圖示（`ArticleResults.tsx:190`）、署名文章（`(site)/byline/[key]/page.tsx:140`）、記者的署名文章（`(site)/journalist/[name]/page.tsx:347`）、引用文章（`SourceProfile.tsx:178`）、首頁標題對照（`HeadlineSidebar.tsx:53`）只有「原站」；延伸閱讀與相似報導完全沒有連到原站。
30. **來源排行與署名表沒有用共用表格的功能** —— `(site)/similarity/sources/page.tsx:103` 自己寫捲動容器，手機沒有固定首欄、沒有「可左右滑動」提示、也不能排序；署名表（`(site)/byline/page.tsx:78`）不能排序。同組的表格都可以。
31. **陣營小圓點只靠顏色** —— `components/EventCampDot.tsx:11`、`components/EventCard.tsx:219` 的圓點是 `aria-hidden`，旁邊只有媒體名稱沒有「偏藍／偏綠」；事件卡與標題對照列都是這樣。最新文章的列有文字標籤，可以照用。
32. **內部用語** —— 「媒體 tag」（`SimilarityGraph.tsx:436`、`SimilarityExplorer.tsx:688`）、「Nearline」（`(site)/api/status/page.tsx:41,59`）、「開始追蹤前已上架」（`TopicCard.tsx:81`）、「更新時間不明（追蹤前已上架）」（`TopicIndex.tsx:257`）、「跑 index」（`MediaEditor.tsx:849`）、「TAG_ADMIN_EMAILS」（`(site)/admin/accounts/page.tsx:16`）。讀者關注直接列「事件 #4128」（`app/src/v1/site-observation.ts:49`）。
33. **設定頁載入時是空的，複製也沒有失敗回饋** —— 私人 RSS、金鑰在讀取完成前只有說明、沒有「載入中」（`Settings.tsx:49,186`）；`navigator.clipboard` 被擋時按「複製」沒有反應，成功後「已複製」也不會變回來（`:23`）。
34. **新出現的關鍵字篩到 0 個沒有下一步** —— `(site)/ranking/new/page.tsx:115-117` 只剩「符合條件 0 個關鍵字」。
35. **「我的」頁面在手機每頁都接一張說明卡** —— `(site)/my/layout.tsx:15`，r10 已指出，還在。建議手機收合，或只在空狀態顯示。
36. **非管理員打開後台沒有出路** —— 仍看得到五個後台分頁，每頁都只有「這個頁面只開放給管理員。」（`AdminGate.tsx:25`），沒有返回連結，也沒說目前是哪個帳號。
37. **停用 AI 規則不用確認** —— `MediaEditor.tsx:909` 按下立即生效；同一套後台的刪除群組、改權限都會問。
38. **少數文字對比不足** —— 淺色下的 `text-zinc-400` 約 2.6:1：新關鍵字的「計算中」（`(site)/ranking/new/page.tsx:177`）、轉載統計的「%」排序鈕（`DailyTrend.tsx:415`）、後台表格的「—」。「無近期文章」的黃色 `#b7860b` 約 3.3:1，但只用在圖示（`(site)/media/page.tsx:97`），旁邊有文字，不影響閱讀。
39. **文字雲的鍵盤焦點很淡** —— `components/WordCloudView.module.css:1-6` 拿掉外框，只留淺灰底。
40. **帳號選單宣告成 `role="menu"`，但沒有方向鍵，Esc 關閉後焦點不回到頭像** —— `AccountMenu.tsx:27-29,71`。導覽選單有處理焦點。

### 5.4 前兩輪評審留下的問題

| 來源 | 問題 | 現在的程式 |
|---|---|---|
| r10 #1 | 記者、議題等表格的表頭與次要資訊是 11–12 px | 還在，表頭與次要文字多為 `text-xs` |
| r10 #2 | 排行桌機的媒體圖示在格子右緣被切 | 還在：格子裡是可橫向捲動的小列，沒有任何提示（`MediaIconsView.tsx:11`） |
| r10 #3、r9 | 每日相似與轉載統計畫面相同 | 本來就是轉址，不是產品問題；已移出 ★ |
| r10 #4 | 我的頁面手機說明卡太長 | 還在（缺陷 35） |
| r10 #5 | 我的收藏桌機兩欄起點不齊 | 版面沒有改過，要看圖確認 |
| r9 #1 | 排行、轉載表在 1440 px 超出容器 | 排行已把首次出現、相似稿移到 1536 px 以上才顯示；轉載表要看圖確認 |
| r9 #2 | 「事件 #N」出現在讀者關注、麵包屑 | 麵包屑已改用關鍵字；讀者關注還在（缺陷 32） |
| r9 #3 | 關鍵字變化用藍色深淺 | 已改成灰階加橘色 |
| r9 #4 | 原始網址在手機斷成兩行 | 專案規則要求印出，保留 |
| r9 #5 | 文章摘要與正文開頭重複 | 已加說明；「+N」與家數不符已修 |
| r9 #5 | 首頁文字雲「新加坡」破圖 | 程式看不出來，要看圖確認 |
