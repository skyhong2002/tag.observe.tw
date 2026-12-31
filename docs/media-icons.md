# 媒體圖示

## 跨站後端取圖

以聯合新聞網為例，先 GET [識別資料](https://tag.observe.tw/api/v1/media/udn/identity)。使用 `media` 對應代碼，`name` 是媒體名稱，`shortName` 未收錄簡稱時沿用名稱。此介面不需要立場分類。沒有獨立的文字標誌時 `wordmark` 為 `null`，可直接排印名稱。

1. 把 `icon.url` 接在 `https://tag.observe.tw` 後取得 PNG。只接受 HTTP 200、`image/png`、PNG 檔頭、192 × 192 尺寸且檔案 SHA-256 前 12 碼符合 `icon.revision` 的圖檔。不要把 HTML 驗證頁當成圖片。
2. 未收錄圖示時 `icon` 為 `null`。未知或移除的代碼回 404。舊版圖示若回 404，帶上請求標頭 `Cache-Control: no-cache` 重新驗證識別資料一次。版本不變或新圖仍無法使用時改用簡稱，避免重複請求。遇 503、驗證頁或檔案不符時改用簡稱，保留站點防護。
3. 一般公開請求每個 IP 每分鐘共 60 次，含圖檔。429 時等候重設。遵守回應的 Cache-Control，未帶憑證的識別資料或未指定版本的圖示可快取一小時，含版本的圖示可快取一年。更新時先比較版本，只重抓有變的圖。
4. 深色背景依 `icon.dark` 處理，`original` 保留原色，`invert` 用於單色圖反相，`outline` 加淡色描邊。原圖出處與抓取日見 `icon.source`、`icon.fetchedAt`。

品牌與圖像權利歸各權利人。本站用圖辨識報導來源，提供下載介面不代表授權跨站呈現或重製。其他網站須確認來源與使用條件，製作可供下載、轉傳的圖卡須另確認重製與散布權。無法確認時請使用文字名稱。

## 圖檔與來源

本地圖示儲存於 `web/public/favicons/`。輸出統一為 192 × 192 PNG，保留比例與原有透明度，供關係圖、媒體列表和文章頁共用。

來源與人工挑選結果記錄在 `app/data/favicon-local.json`：

- `source`、`fetchedAt`：實際下載網址與日期。
- `sourceWidth`、`sourceHeight`：原圖尺寸；輸出為 192px 不代表小原圖增加了細節。
- `transparent`：來源圖本身是否透明。優先選擇原生透明標誌，保留品牌原有色塊；沒有以色鍵去背刪除標誌內的白色。
- `curated`：已人工比對的來源。更新工具會固定使用此網址，下載失敗或尺寸下降時保留舊檔，不自動改用其他 favicon。
- `revision`：PNG 內容的 SHA-256 前 12 碼。API 與前端以此更新圖片 URL，避免舊快取。
- `dark`：`invert` 僅用於經檢查的單色深色標誌；`outline` 在深色背景替深色筆畫加淡描邊，維持彩色標誌的原色。原始圖檔維持原色與透明度。
- `note`：特殊選擇原因及原圖解析度限制。

原生透明素材包括華視新聞、聯合新聞網、工商時報、國家地理、硬是要學等。BBC 改用帶字母的標誌，Everyday Object 改用官網的 EO 標誌，避免原 favicon 的黑塊。蘋果仁目前官方宣告的圖示就是藍色人像，採用其 512px 原檔，未臆造替代商標。

少數標誌來自維基媒體，來源頁如下；品牌權利仍屬各媒體：

- [BBC Logo 2021](https://commons.wikimedia.org/wiki/File:BBC_Logo_2021.svg)
- [中央通訊社](https://zh.wikipedia.org/wiki/File:Central_News_Agency_logo.svg)
- [中視新聞](https://zh.wikipedia.org/wiki/File:CTV_News_logo.png)

部分網站封鎖自動下載或沒有發布較大的獨立標誌。目前仍有 57 個點陣來源小於 64px，已在 `note` 標示；日後取得更佳素材時更新來源再重新下載。SVG 的原始 viewport 尺寸不代表點陣解析度限制。新增但尚未人工檢查的媒體仍使用既有的圖示 fallback。

```sh
node tools/fetch-favicons.ts bbc cts udn  # 更新指定來源
node tools/fetch-favicons.ts --all       # 更新全部；保留人工選擇
npx vitest run app/test/media-icons.spec.ts
```

更換來源後應同時檢查 24px、64px 在白底與深色底的顯示效果；不要只依網址中的尺寸或有無 alpha channel 判斷品質。資料抓取的頁首也可能包含合作方、社群平台、廣告或紀念活動標誌，須先人工確認品牌。

## 媒體品牌色表

媒體趨勢圖依媒體代碼讀取 `web/src/lib/media-colors.json`，每組色碼依序用於淺色、深色背景。折線、圖例、線尾沿用同一組色，相近色以線型區分。這些色碼只供圖表辨識，並非官方品牌規範。依立場分組的圖表另用原有陣營色。

更新圖示或校色後，在專案根目錄執行以下指令。

```sh
node tools/gen-media-colors.ts
node tools/review-media-colors.ts
npx vitest run app/test/media-colors.spec.ts app/test/media-icons.spec.ts web/test/media-trend.spec.ts
```

開啟 `artifacts/media-colors.html`，按名稱或代碼搜尋。可篩選人工校色、自動取色和中性備援，對照 Logo、兩種底色的線條、色碼及對比值。此檔內嵌縮圖，僅供離線檢查，不提交或部署。

- 自動取色會略過透明和接近灰階的像素，將相近色分組，以像素數和色彩鮮明度選出主色。沒有彩色或查無代碼時使用中性灰。產生器會確認最終線條對白底與深底（`#0a0a0a`）的對比均至少為 3∶1。
- [Color Thief](https://github.com/lokesh/color-thief) 以 OKLCH 分群，提供另一組候選色供核對。圓點依像素數從多到少排列，點選圓點可讀取色碼。大面積底色有時會蓋過圖案，例如壹蘋新聞網的藍底與紅蘋果。只有離線檢查工具需要 Color Thief。
- 如需校色，在 `app/data/media-color-overrides.json` 以代碼記錄圖示 `revision`、主色 `color` 和 `reason`。主色會自動調整亮度。若淺色背景需要不同色調，可另填 `light`。圖示版本不符時會中止產生，請重新檢視圖示並更新紀錄或移除該筆，然後重跑上述指令。請一併提交校色紀錄和產出的 JSON。

## 歷史整理紀錄（非目前清單）

當時共 283 個本地圖示，其中 195 個來源具有原生透明度。含原有 142 個圖示的品質整理，以及新增媒體來源的 141 個圖示。

### 2026-10-03 透明背景續整

檢查前一批仍不透明的 110 個來源，這次將其中 22 個圖示換成官網提供的原生透明標誌：

- 中天新聞：`cti`、`ctit`、`ctitv`，三個來源共用相同圖檔。
- 報新聞、CTWANT、大愛、大紀元、鋒燦傳媒、遠見、電腦王阿達、L.DOPE、Marie Claire、鏡週刊、墨新聞、瘋先生、Newtalk、民報、風傳媒、很角色傳媒、慈善新聞網、TechCrunch、VOA 中文。

來源網址、原始尺寸、更新日期與新快取版本均記錄於 `app/data/favicon-local.json`，沿用 `curated` 固定來源機制。這批直接使用官方 PNG、WebP 或 SVG，未重繪商標；採用橫式標誌的圖示保留完整字樣與原始比例。已檢視 24px、64px 在白底與深色底的效果，含深色筆畫的彩色標誌使用 `outline`；L.DOPE 保留紅點，不套用整張反色。

剩餘 88 個來源尚未改為透明版，其中包含品牌原有色塊、僅提供白字版、找不到合適透明素材或網站無法下載的情形。官網內的空白延遲載入佔位圖、活動與合作方標誌均不採用；只含透明邊角的圖片也不能據此認定已去除底色。

當時下列 8 個已登錄來源尚未取得可確認的品牌圖示，保留既有文字備援；不以其他媒體或平台圖示代替。

| 來源 | 狀態 |
| --- | --- |
| 蘋果日報 (`apple`) | 已檢查官網、宣告圖示及圖示快取，未取得可驗證的媒體標誌。 |
| tnews 大台灣新聞 (`tnews`) | 已檢查官網、宣告圖示及圖示快取，未取得可驗證的媒體標誌。 |
| 台灣海外網 / 20 (`taiwanus`) | 已檢查官網、宣告圖示及圖示快取，未取得可驗證的媒體標誌。 |
| 中華鱻傳媒 ccsn0405 (`ccsn0405`) | 官網只提供 Blogger 通用圖示；保留名稱備援。 |
| 恆春半島 jdanews.com (`jdanews`) | 已檢查官網、宣告圖示及圖示快取，未取得可驗證的媒體標誌。 |
| 自立晚報 idn.com.tw (`idn`) | 已檢查官網、宣告圖示及圖示快取，未取得可驗證的媒體標誌。 |
| amm新聞 ammtw.com (`ammtw`) | 已檢查官網、宣告圖示及圖示快取，未取得可驗證的媒體標誌。 |
