# 新文易數 UI／UX：201 個狀態的 Before／After

左邊是改版前（`97c935d6`），右邊是改版後（`4e3f6b6c`）。前後用同一份去識別的離線資料、同一時間、同一尺寸；新聞縮圖換成示意圖，記者、讀者與帳號都是假的。長頁面只取上段。★ 也內嵌在 PR 內文。

## 全站外框、非頁面介面

### `nav-open` ★

`/`　訪客　手機導覽選單打開

![手機](m/nav-open.webp)

### `search-suggest` ★

`/`　訪客　頁首搜尋的關鍵字建議清單打開

![桌機](d/search-suggest.webp)
![手機](m/search-suggest.webp)

### `account-menu` ★

`/`　讀者　帳號選單打開

![桌機](d/account-menu.webp)
![手機](m/account-menu.webp)

### `account-menu-admin`

`/`　管理員　帳號選單打開，多一列「管理後台」

![桌機](d/account-menu-admin.webp)
![手機](m/account-menu-admin.webp)

### `media-card` ★

`/event/`　訪客　媒體名稱的預覽卡打開

![桌機](d/media-card.webp)
![手機](m/media-card.webp)

### `media-card-error`

`/event/`　訪客　預覽卡：篇數、關鍵字都取不到

![桌機](d/media-card-error.webp)
![手機](m/media-card-error.webp)

### `touch-hint`

`/event/`　訪客　手機點有 title 的非互動元素，出現說明氣泡

![手機](m/touch-hint.webp)

### `footer-method` ★

`/ranking/`　訪客　頁尾「本頁的資料來源與計算方式」展開

![桌機](d/footer-method.webp)
![手機](m/footer-method.webp)

### `install-dialog` ★

`/`　訪客　「安裝 Web App」步驟對話框

![桌機](d/install-dialog.webp)
![手機](m/install-dialog.webp)

### `pwa-standalone`

`/`　訪客　安裝後的獨立視窗；頁尾改成「已安裝 Web App」

![桌機](d/pwa-standalone.webp)
![手機](m/pwa-standalone.webp)

### `not-found` ★

`/no-such-page/`　訪客　404，有搜尋框與六個入口

![桌機](d/not-found.webp)
![手機](m/not-found.webp)

### `gateway-down` ★

任何頁面　訪客　Next 沒有回應時，前門回純文字 UI temporarily unavailable

![桌機](d/gateway-down.webp)
![手機](m/gateway-down.webp)

### `gateway-limited`

任何頁面　訪客　超過每分鐘 1200 次，瀏覽器直接顯示英文 JSON

![桌機](d/gateway-limited.webp)
![手機](m/gateway-limited.webp)

### `og-event` ★

`/event/opengraph-image…`　訪客　分享卡：事件表

![分享卡](c/og-event.webp)

### `og-eve`

`/eve/4128/opengraph-image…`　訪客　分享卡：單一事件標題

![分享卡](c/og-eve.webp)

### `og-empty`

`/event/opengraph-image…`　訪客　分享卡：API 沒資料時的空版

![分享卡](c/og-empty.webp)

## 首頁

### `home` ★

`/`　訪客　有資料

![桌機](d/home.webp)
![手機](m/home.webp)

### `home-dark` ★

`/`　訪客　深色

![桌機](d/home-dark.webp)
![手機](m/home-dark.webp)

### `home-signed-in`

`/`　讀者　登入後的頁首，只截視窗

![桌機](d/home-signed-in.webp)
![手機](m/home-signed-in.webp)

### `home-empty`

`/`　訪客　空資料

![桌機](d/home-empty.webp)
![手機](m/home-empty.webp)

### `home-recovery` ★

`/`　訪客　各區塊取不到資料：排行、焦點事件、新聞量、議題的自動重試用完後的文字與按鈕

![桌機](d/home-recovery.webp)
![手機](m/home-recovery.webp)

## 事件

### `event` ★

`/event/`　訪客　今日事件

![桌機](d/event.webp)
![手機](m/event.webp)

### `event-dark`

`/event/`　訪客　深色

![桌機](d/event-dark.webp)
![手機](m/event-dark.webp)

### `event-day`

`/event/?day=<快照前一天>`　訪客　過去某一天

![桌機](d/event-day.webp)
![手機](m/event-day.webp)

### `event-hours-open`

`/event/`　訪客　「各時段關鍵字」展開

![桌機](d/event-hours-open.webp)
![手機](m/event-hours-open.webp)

### `event-hour` ★

`/event/?view=hour`　訪客　單一小時快照

![桌機](d/event-hour.webp)
![手機](m/event-hour.webp)

### `event-hour-stale`

`/event/?view=hour`　訪客　分群延遲

![桌機](d/event-hour-stale.webp)
![手機](m/event-hour-stale.webp)

### `event-hour-missing`

`/event/?at=2020-01-01T00:00:00Z`　訪客　沒有這個小時的快照，畫面卻寫「暫時無法取得」

![桌機](d/event-hour-missing.webp)
![手機](m/event-hour-missing.webp)

### `event-empty` ★

`/event/`　訪客　空資料

![桌機](d/event-empty.webp)
![手機](m/event-empty.webp)

### `event-loading` ★

`/event/`　訪客　載入中

![桌機](d/event-loading.webp)
![手機](m/event-loading.webp)

### `event-error` ★

`/event/`　訪客　載入錯誤：只有標題與一句話，不是 ErrorState

![桌機](d/event-error.webp)
![手機](m/event-error.webp)

### `eve` ★

`/eve/4128/`　訪客　有資料

![桌機](d/eve.webp)
![手機](m/eve.webp)

### `eve-dark` ★

`/eve/4128/`　訪客　深色

![桌機](d/eve-dark.webp)
![手機](m/eve-dark.webp)

### `eve-evidence` ★

`/eve/4128/`　訪客　「同一事件，各家新聞與 YouTube 怎麼說？」展開：子事件切換與時間線

![桌機](d/eve-evidence.webp)
![手機](m/eve-evidence.webp)

### `eve-evidence-partial`

`/eve/4128/`　訪客　子事件展開，有影議題不完整或過期

![桌機](d/eve-evidence-partial.webp)
![手機](m/eve-evidence-partial.webp)

### `eve-evidence-error`

`/eve/4128/`　訪客　子事件載入失敗

![桌機](d/eve-evidence-error.webp)
![手機](m/eve-evidence-error.webp)

### `eve-camps` ★

`/eve/4128/?view=camps#headlines`　訪客　標題對照改成藍綠三欄

![桌機](d/eve-camps.webp)
![手機](m/eve-camps.webp)

### `eve-outlets`

`/eve/4128/?view=outlets#headlines`　訪客　標題對照依媒體

![桌機](d/eve-outlets.webp)
![手機](m/eve-outlets.webp)

### `eve-partial`

`/eve/4128/`　訪客　報導分布與走勢缺漏，只剩快照標題

![桌機](d/eve-partial.webp)
![手機](m/eve-partial.webp)

### `eve-error` ★

`/eve/4128/`　訪客　載入錯誤

![桌機](d/eve-error.webp)
![手機](m/eve-error.webp)

### `eve-signed-in`

`/eve/4128/`　讀者　「已追蹤」「已收藏」

![桌機](d/eve-signed-in.webp)
![手機](m/eve-signed-in.webp)

### `eve-headlines` ★

`/eve/4128/headlines/`　訪客　各媒體標題比較

![桌機](d/eve-headlines.webp)
![手機](m/eve-headlines.webp)

### `eve-headlines-empty`

`/eve/4128/headlines/`　訪客　沒有可比較的標題

![桌機](d/eve-headlines-empty.webp)
![手機](m/eve-headlines-empty.webp)

## 議題與專題

### `topic` ★

`/topic/`　訪客　有資料

![桌機](d/topic.webp)
![手機](m/topic.webp)

### `topic-tag` ★

`/topic/?tag=<快照中的議題關鍵字>`　訪客　關鍵字篩選：各家開始時間的先後

![桌機](d/topic-tag.webp)
![手機](m/topic-tag.webp)

### `topic-none`

`/topic/?q=zzqxv`　訪客　名稱搜尋沒有結果

![桌機](d/topic-none.webp)
![手機](m/topic-none.webp)

### `topic-empty`

`/topic/`　訪客　空資料

![桌機](d/topic-empty.webp)
![手機](m/topic-empty.webp)

### `topic-loading`

`/topic/`　訪客　載入中

![桌機](d/topic-loading.webp)
![手機](m/topic-loading.webp)

### `topic-error`

`/topic/`　訪客　載入錯誤：只有一句「議題資料目前無法取得。」

![桌機](d/topic-error.webp)
![手機](m/topic-error.webp)

### `topic-media` ★

`/topic/setn/`　訪客　單一媒體的議題

![桌機](d/topic-media.webp)
![手機](m/topic-media.webp)

### `topic-media-error`

`/topic/setn/`　訪客　API 暫時失敗卻顯示 404

![桌機](d/topic-media-error.webp)
![手機](m/topic-media-error.webp)

### `topic-story` ★

`/topic/setn/3656074/`　訪客　有資料

![桌機](d/topic-story.webp)
![手機](m/topic-story.webp)

### `topic-story-empty`

`/topic/setn/3656074/`　訪客　還沒有新聞清單

![桌機](d/topic-story-empty.webp)
![手機](m/topic-story-empty.webp)

### `feature` ★

`/feature/`　訪客　專題總表，有資料

![桌機](d/feature.webp)
![手機](m/feature.webp)

### `feature-media` ★

`/feature/<media>/`　訪客　單一媒體的專題

![桌機](d/feature-media.webp)
![手機](m/feature-media.webp)

### `feature-story` ★

`/feature/<media>/<id>/`　訪客　單一專題

![桌機](d/feature-story.webp)
![手機](m/feature-story.webp)

### `feature-story-pending`

`/feature/<media>/<id>/`　訪客　專題內文尚待擷取

![桌機](d/feature-story-pending.webp)
![手機](m/feature-story-pending.webp)

## 標籤與標籤群組

### `tag` ★

`/tag/黃仁勳/`　訪客　有資料

![桌機](d/tag.webp)
![手機](m/tag.webp)

### `tag-dark`

`/tag/黃仁勳/`　訪客　深色

![桌機](d/tag-dark.webp)
![手機](m/tag-dark.webp)

### `tag-camp` ★

`/tag/黃仁勳/?camp=green`　訪客　篩選綠營媒體

![桌機](d/tag-camp.webp)
![手機](m/tag-camp.webp)

### `tag-hour`

`/tag/黃仁勳/?hours=24&flow=hour`　訪客　24 小時、關鍵字變化改每小時

![桌機](d/tag-hour.webp)
![手機](m/tag-hour.webp)

### `tag-empty`

`/tag/黃仁勳/`　訪客　空資料

![桌機](d/tag-empty.webp)
![手機](m/tag-empty.webp)

### `tag-history-error`

`/tag/黃仁勳/`　訪客　圖表「← 更早」載入失敗，按鈕變「重試載入」

![桌機](d/tag-history-error.webp)
![手機](m/tag-history-error.webp)

### `tag-error`

`/tag/黃仁勳/`　訪客　載入錯誤

![桌機](d/tag-error.webp)
![手機](m/tag-error.webp)

### `tag-signed-in`

`/tag/黃仁勳/`　讀者　多「換圖」「改關係」，追蹤鈕為「已追蹤」

![桌機](d/tag-signed-in.webp)
![手機](m/tag-signed-in.webp)

### `tag-follow-error`

`/tag/黃仁勳/`　讀者　按追蹤失敗，畫面沒有變化

![桌機](d/tag-follow-error.webp)
![手機](m/tag-follow-error.webp)

### `tag-picture-out`

`/tag/黃仁勳/picture/`　訪客　登入前只有一句話

![桌機](d/tag-picture-out.webp)
![手機](m/tag-picture-out.webp)

### `tag-picture` ★

`/tag/黃仁勳/picture/`　讀者　候選圖投票與上傳

![桌機](d/tag-picture.webp)
![手機](m/tag-picture.webp)

### `tag-picture-empty`

`/tag/黃仁勳/picture/`　讀者　沒有候選、今天上傳額度用完

![桌機](d/tag-picture-empty.webp)
![手機](m/tag-picture-empty.webp)

### `tag-picture-admin`

`/tag/黃仁勳/picture/`　管理員　多「管理員選定」「這不是人物」「解除選定」

![桌機](d/tag-picture-admin.webp)
![手機](m/tag-picture-admin.webp)

### `tag-picture-error`

`/tag/黃仁勳/picture/`　讀者　載入失敗，有「重新載入」

![桌機](d/tag-picture-error.webp)
![手機](m/tag-picture-error.webp)

### `tag-relations-out`

`/tag/黃仁勳/relations/`　訪客　登入前可看題目，按鈕是「登入後回答」

![桌機](d/tag-relations-out.webp)
![手機](m/tag-relations-out.webp)

### `tag-relations` ★

`/tag/黃仁勳/relations/`　讀者　逐題判斷、候選清單展開、提案表單

![桌機](d/tag-relations.webp)
![手機](m/tag-relations.webp)

### `tag-relations-done`

`/tag/黃仁勳/relations/`　讀者　沒有待判斷的問題

![桌機](d/tag-relations-done.webp)
![手機](m/tag-relations-done.webp)

### `tag-relations-error`

`/tag/黃仁勳/relations/`　讀者　載入失敗，只有一句話

![桌機](d/tag-relations-error.webp)
![手機](m/tag-relations-error.webp)

### `group` ★

`/group/`　訪客　標籤群組總表

![桌機](d/group.webp)
![手機](m/group.webp)

### `group-error`

`/group/`　訪客　API 失敗：兩個標題下面全空

![桌機](d/group-error.webp)
![手機](m/group-error.webp)

### `group-detail` ★

`/group/<id>/`　訪客　群組內標籤比較表

![桌機](d/group-detail.webp)
![手機](m/group-detail.webp)

### `group-detail-empty`

`/group/<id>/?days=1`　訪客　這段期間沒有標籤上榜

![桌機](d/group-detail-empty.webp)
![手機](m/group-detail-empty.webp)

## 關鍵字排行

### `ranking` ★

`/ranking/`　訪客　有資料

![桌機](d/ranking.webp)
![手機](m/ranking.webp)

### `ranking-dark`

`/ranking/`　訪客　深色

![桌機](d/ranking-dark.webp)
![手機](m/ranking-dark.webp)

### `ranking-blue`

`/ranking/?category=blue`　訪客　藍營分類

![桌機](d/ranking-blue.webp)
![手機](m/ranking-blue.webp)

### `ranking-growth` ★

`/ranking/?order=growth&gate=broad`　訪客　正在發酵＋多家跟進，下方出現提示與「顯示此分類全部升溫關鍵字」

![桌機](d/ranking-growth.webp)
![手機](m/ranking-growth.webp)

### `ranking-empty`

`/ranking/`　訪客　空資料

![桌機](d/ranking-empty.webp)
![手機](m/ranking-empty.webp)

### `ranking-unavailable`

`/ranking/`　訪客　基準媒體資料不足，暫不提供排行

![桌機](d/ranking-unavailable.webp)
![手機](m/ranking-unavailable.webp)

### `ranking-loading`

`/ranking/`　訪客　載入中

![桌機](d/ranking-loading.webp)
![手機](m/ranking-loading.webp)

### `ranking-error` ★

`/ranking/`　訪客　載入錯誤

![桌機](d/ranking-error.webp)
![手機](m/ranking-error.webp)

### `ranking-new` ★

`/ranking/new/`　訪客　新出現的關鍵字

![桌機](d/ranking-new.webp)
![手機](m/ranking-new.webp)

### `ranking-new-none`

`/ranking/new/?days=7&min=30`　訪客　0 個關鍵字，沒有說明也沒有下一步

![桌機](d/ranking-new-none.webp)
![手機](m/ranking-new-none.webp)

## 媒體

### `media` ★

`/media/`　訪客　有資料

![桌機](d/media.webp)
![手機](m/media.webp)

### `media-camp`

`/media/?camp=green`　訪客　篩選綠營

![桌機](d/media-camp.webp)
![手機](m/media-camp.webp)

### `media-none` ★

`/media/?camp=green&scope=cn`　訪客　篩選組合沒有媒體：只剩表頭

![桌機](d/media-none.webp)
![手機](m/media-none.webp)

### `media-error`

`/media/`　訪客　載入錯誤：只有一句「媒體統計目前無法取得。」

![桌機](d/media-error.webp)
![手機](m/media-error.webp)

### `media-outlet` ★

`/media/udn/`　訪客　有資料

![桌機](d/media-outlet.webp)
![手機](m/media-outlet.webp)

### `media-outlet-dark`

`/media/udn/`　訪客　深色

![桌機](d/media-outlet-dark.webp)
![手機](m/media-outlet-dark.webp)

### `media-outlet-sidebar`

`/media/udn/`　訪客　手機「媒體資料、流量與媒體關係」展開

![手機](m/media-outlet-sidebar.webp)

### `media-outlet-none`

`/media/udn/?q=zzqxv`　訪客　媒體內搜尋沒有結果

![桌機](d/media-outlet-none.webp)
![手機](m/media-outlet-none.webp)

### `media-outlet-error`

`/media/udn/`　訪客　載入錯誤：整頁只剩一句話

![桌機](d/media-outlet-error.webp)
![手機](m/media-outlet-error.webp)

### `media-references` ★

`/media/udn/references/`　訪客　來源／引用關係

![桌機](d/media-references.webp)
![手機](m/media-references.webp)

### `media-references-error`

`/media/udn/references/`　訪客　關係圖或引用文章取不到

![桌機](d/media-references-error.webp)
![手機](m/media-references-error.webp)

### `media-traffic` ★

`/media/traffic/`　訪客　流量與排名

![桌機](d/media-traffic.webp)
![手機](m/media-traffic.webp)

### `media-traffic-none`

`/media/traffic/?q=zzqxv`　訪客　沒有符合條件的媒體

![桌機](d/media-traffic-none.webp)
![手機](m/media-traffic-none.webp)

### `media-traffic-admin`

`/media/traffic/`　管理員　修正台灣占比的對話框

![桌機](d/media-traffic-admin.webp)
![手機](m/media-traffic-admin.webp)

## 媒體關係

### `similarity` ★

`/similarity/`　訪客　關係圖

![桌機](d/similarity.webp)
![手機](m/similarity.webp)

### `similarity-table`

`/similarity/?view=media#graph-browser`　訪客　各家媒體關係表

![桌機](d/similarity-table.webp)
![手機](m/similarity-table.webp)

### `similarity-evidence` ★

`/similarity/?view=evidence&node=udn#graph-browser`　訪客　新聞對照：篩選列與兩篇差異

![桌機](d/similarity-evidence.webp)
![手機](m/similarity-evidence.webp)

### `similarity-evidence-none`

同上加 `&q=zzqxv`　訪客　篩選沒有符合的文章

![桌機](d/similarity-evidence-none.webp)
![手機](m/similarity-evidence-none.webp)

### `similarity-evidence-error`

`/similarity/?view=evidence#graph-browser`　訪客　新聞對照載入失敗，有「重新載入」

![桌機](d/similarity-evidence-error.webp)
![手機](m/similarity-evidence-error.webp)

### `similarity-full`

`/similarity/`　訪客　全螢幕

![桌機](d/similarity-full.webp)
![手機](m/similarity-full.webp)

### `similarity-error`

`/similarity/`　訪客　取不到分析資料：只有標題與「重新載入」連結

![桌機](d/similarity-error.webp)
![手機](m/similarity-error.webp)

### `similarity-sources` ★

`/similarity/sources/`　訪客　來源排行

![桌機](d/similarity-sources.webp)
![手機](m/similarity-sources.webp)

### `similarity-sources-none`

`/similarity/sources/?sourceQ=zzqxv`　訪客　沒有符合篩選的來源

![桌機](d/similarity-sources-none.webp)
![手機](m/similarity-sources-none.webp)

### `similarity-daily`

`/similarity/daily/`　訪客　轉址到 /similarity/reposts/，畫面相同

![桌機](d/similarity-daily.webp)
![手機](m/similarity-daily.webp)

### `similarity-daily-empty`

`/similarity/daily/`　訪客　空資料

![桌機](d/similarity-daily-empty.webp)
![手機](m/similarity-daily-empty.webp)

### `similarity-reposts` ★

`/similarity/reposts/`　訪客　有資料

![桌機](d/similarity-reposts.webp)
![手機](m/similarity-reposts.webp)

### `similarity-reposts-dark`

`/similarity/reposts/`　訪客　深色

![桌機](d/similarity-reposts-dark.webp)
![手機](m/similarity-reposts-dark.webp)

### `similarity-reposts-error`

`/similarity/reposts/`　訪客　取不到每日統計，有「重試」

![桌機](d/similarity-reposts-error.webp)
![手機](m/similarity-reposts-error.webp)

### `similarity-about` ★

`/similarity/about/`　訪客　擷取狀態

![桌機](d/similarity-about.webp)
![手機](m/similarity-about.webp)

## 署名與記者

### `byline` ★

`/byline/?kind=desk`　訪客　編輯部／團隊署名

![桌機](d/byline.webp)
![手機](m/byline.webp)

### `byline-none`

`/byline/?kind=desk&q=zzqxv`　訪客　沒有符合篩選的署名

![桌機](d/byline-none.webp)
![手機](m/byline-none.webp)

### `byline-error`

`/byline/?kind=desk`　訪客　取不到署名資料

![桌機](d/byline-error.webp)
![手機](m/byline-error.webp)

### `byline-detail` ★

`/byline/<key>/`　訪客　單一署名的文章與原文角色

![桌機](d/byline-detail.webp)
![手機](m/byline-detail.webp)

### `journalist` ★

`/journalist/`　訪客　記者總表

![桌機](d/journalist.webp)
![手機](m/journalist.webp)

### `journalist-filters`

`/journalist/`　訪客　進階篩選展開、詳細欄位打開

![桌機](d/journalist-filters.webp)
![手機](m/journalist-filters.webp)

### `journalist-empty`

`/journalist/`　訪客　空資料

![桌機](d/journalist-empty.webp)
![手機](m/journalist-empty.webp)

### `journalist-person` ★

`/journalist/廖賢龍/`　訪客　有資料

![桌機](d/journalist-person.webp)
![手機](m/journalist-person.webp)

### `journalist-person-error`

`/journalist/廖賢龍/`　訪客　取不到資料：整頁只剩一句話

![桌機](d/journalist-person-error.webp)
![手機](m/journalist-person-error.webp)

## 看寫法

### `writing` ★

`/writing/`　訪客　轉述社群貼文

![桌機](d/writing.webp)
![手機](m/writing.webp)

### `writing-filtered`

`/writing/?role=公職政治#articles`　訪客　篩選中，有「清除條件」

![桌機](d/writing-filtered.webp)
![手機](m/writing-filtered.webp)

### `writing-error`

`/writing/`　訪客　取不到統計，下方清單又寫「沒有符合條件的報導」

![桌機](d/writing-error.webp)
![手機](m/writing-error.webp)

### `writing-titles` ★

`/writing/titles/`　訪客　標題用詞

![桌機](d/writing-titles.webp)
![手機](m/writing-titles.webp)

## 文章與搜尋

### `search` ★

`/search/` → `/article/`　訪客　還沒輸入搜尋字，轉到最新文章

![桌機](d/search.webp)
![手機](m/search.webp)

### `article-list-error`

`/article/`　訪客　文章列表取不到

![桌機](d/article-list-error.webp)
![手機](m/article-list-error.webp)

### `search-results` ★

`/search/?q=黃仁勳`　訪客　有結果

![桌機](d/search-results.webp)
![手機](m/search-results.webp)

### `search-none` ★

`/search/?q=zzqxv`　訪客　沒有結果

![桌機](d/search-none.webp)
![手機](m/search-none.webp)

### `search-loading`

`/search/?q=黃仁勳`　訪客　載入中

![桌機](d/search-loading.webp)
![手機](m/search-loading.webp)

### `search-error`

`/search/?q=黃仁勳`　訪客　載入錯誤：只有一句話

![桌機](d/search-error.webp)
![手機](m/search-error.webp)

### `article-query`

`/article/query/`　訪客　進階查詢，預設近 7 天

![桌機](d/article-query.webp)
![手機](m/article-query.webp)

### `article-query-invalid` ★

`/article/query/?from=2026-11-01&to=2026-12-31`　訪客　表單驗證：「日期範圍最多 31 天。」

![桌機](d/article-query-invalid.webp)
![手機](m/article-query-invalid.webp)

### `article-query-none`

`/article/query/?q=zzqxv`　訪客　沒有符合的文章

![桌機](d/article-query-none.webp)
![手機](m/article-query-none.webp)

### `article` ★

`/article/103767383/`　訪客　有擷取正文

![桌機](d/article.webp)
![手機](m/article.webp)

### `article-dark`

`/article/103767383/`　訪客　深色

![桌機](d/article-dark.webp)
![手機](m/article-dark.webp)

### `article-no-body` ★

`/article/<id>/`　訪客　沒有正文：只有內文狀態與原站連結

![桌機](d/article-no-body.webp)
![手機](m/article-no-body.webp)

### `article-error`

`/article/103767383/`　訪客　載入錯誤：整頁只剩一句話

![桌機](d/article-error.webp)
![手機](m/article-error.webp)

### `article-signed-in`

`/article/103767383/`　讀者　登入後，只截視窗

![桌機](d/article-signed-in.webp)
![手機](m/article-signed-in.webp)

### `article-report` ★

`/article/103767383/`　讀者　「回報這篇的錯誤」對話框

![桌機](d/article-report.webp)
![手機](m/article-report.webp)

### `article-report-error`

`/article/103767383/`　讀者　回報送出失敗

![桌機](d/article-report-error.webp)
![手機](m/article-report-error.webp)

### `article-report-sent`

`/article/103767383/`　讀者　回報送出成功

![桌機](d/article-report-sent.webp)
![手機](m/article-report-sent.webp)

### `article-admin` ★

`/article/103767383/`　管理員　全文與「編輯這篇」

![桌機](d/article-admin.webp)
![手機](m/article-admin.webp)

## 我的新文易數與登入

### `my-saved-out` ★

`/my/saved/`　訪客　登入前

![桌機](d/my-saved-out.webp)
![手機](m/my-saved-out.webp)

### `my-unavailable`

`/my/`　訪客　/auth/me 失敗時寫「登入功能尚未開放。」，頁首登入鈕也消失

![桌機](d/my-unavailable.webp)
![手機](m/my-unavailable.webp)

### `my` ★

`/my/`　讀者　我的動態，有事件、報導與「換個角度看」

![桌機](d/my.webp)
![手機](m/my.webp)

### `my-empty`

`/my/`　讀者　還沒有追蹤任何東西

![桌機](d/my-empty.webp)
![手機](m/my-empty.webp)

### `my-expired` ★

`/my/`　讀者　打開頁面後工作階段到期，整頁只剩英文 sign in first

![桌機](d/my-expired.webp)
![手機](m/my-expired.webp)

### `my-saved` ★

`/my/saved/`　讀者　登入後有收藏

![桌機](d/my-saved.webp)
![手機](m/my-saved.webp)

### `my-saved-edit`

`/my/saved/`　讀者　編輯註記

![桌機](d/my-saved-edit.webp)
![手機](m/my-saved-edit.webp)

### `my-saved-empty` ★

`/my/saved/`　讀者　登入後沒有收藏

![桌機](d/my-saved-empty.webp)
![手機](m/my-saved-empty.webp)

### `my-saved-stuck` ★

`/my/saved/`　讀者　清單讀取失敗，永遠停在「載入中…」

![桌機](d/my-saved-stuck.webp)
![手機](m/my-saved-stuck.webp)

### `my-following` ★

`/my/following/`　讀者　登入後有追蹤

![桌機](d/my-following.webp)
![手機](m/my-following.webp)

### `my-following-suggest`

`/my/following/`　讀者　搜尋可追蹤項目的建議清單

![桌機](d/my-following-suggest.webp)
![手機](m/my-following-suggest.webp)

### `my-following-dark`

`/my/following/`　讀者　深色

![桌機](d/my-following-dark.webp)
![手機](m/my-following-dark.webp)

### `my-following-empty`

`/my/following/`　讀者　登入後沒有追蹤

![桌機](d/my-following-empty.webp)
![手機](m/my-following-empty.webp)

### `my-reading-off`

`/my/reading/`　讀者　閱讀紀錄關閉，說明與開啟按鈕

![桌機](d/my-reading-off.webp)
![手機](m/my-reading-off.webp)

### `my-reading` ★

`/my/reading/`　讀者　閱讀報告有資料

![桌機](d/my-reading.webp)
![手機](m/my-reading.webp)

### `my-reading-error`

`/my/reading/`　讀者　開啟失敗，整頁被錯誤訊息取代

![桌機](d/my-reading-error.webp)
![手機](m/my-reading-error.webp)

### `my-settings` ★

`/my/settings/`　讀者　設定：私人 RSS、隱藏的媒體、金鑰、回報紀錄都有資料

![桌機](d/my-settings.webp)
![手機](m/my-settings.webp)

### `my-settings-key`

`/my/settings/`　讀者　剛建立的金鑰只顯示一次

![桌機](d/my-settings-key.webp)
![手機](m/my-settings-key.webp)

### `my-settings-empty`

`/my/settings/`　讀者　都還沒建立

![桌機](d/my-settings-empty.webp)
![手機](m/my-settings-empty.webp)

### `login`

`/login/`　訪客　登入頁

![桌機](d/login.webp)
![手機](m/login.webp)

### `login-error` ★

`/login/?error=cancelled`　訪客　取消或失敗後回到登入頁

![桌機](d/login-error.webp)
![手機](m/login-error.webp)

### `login-signed-in`

`/login/`　讀者　已經登入

![桌機](d/login-signed-in.webp)
![手機](m/login-signed-in.webp)

## 管理後台

### `admin-out`

`/admin/`　訪客　登入前：說明與登入連結

![桌機](d/admin-out.webp)
![手機](m/admin-out.webp)

### `admin-denied` ★

`/admin/`　讀者　沒有權限：「這個頁面只開放給管理員。」

![桌機](d/admin-denied.webp)
![手機](m/admin-denied.webp)

### `admin-reports` ★

`/admin/`　管理員　讀者回報，待處理

![桌機](d/admin-reports.webp)
![手機](m/admin-reports.webp)

### `admin-reports-empty`

`/admin/`　管理員　沒有待處理的回報

![桌機](d/admin-reports-empty.webp)
![手機](m/admin-reports-empty.webp)

### `admin-reports-error`

`/admin/`　管理員　讀取失敗；切到別的狀態也一直顯示錯誤

![桌機](d/admin-reports-error.webp)
![手機](m/admin-reports-error.webp)

### `admin-media` ★

`/admin/media/`　管理員　所有媒體總表

![桌機](d/admin-media.webp)
![手機](m/admin-media.webp)

### `admin-media-editor` ★

`/admin/media/?media=udn&url=<文章網址>`　管理員　單一媒體：標籤、這篇文章、爬蟲、AI 規則、robots、修改紀錄

![桌機](d/admin-media-editor.webp)
![手機](m/admin-media-editor.webp)

### `admin-media-unknown`

`/admin/media/?url=https://example.com/a`　管理員　認不出是哪家媒體

![桌機](d/admin-media-unknown.webp)
![手機](m/admin-media-unknown.webp)

### `admin-media-refetch`

`/admin/media/?media=udn&url=<文章網址>`　管理員　重抓中／失敗的進度文字

![桌機](d/admin-media-refetch.webp)
![手機](m/admin-media-refetch.webp)

### `admin-tags` ★

`/admin/tags/`　管理員　分類與群組，已選一個群組

![桌機](d/admin-tags.webp)
![手機](m/admin-tags.webp)

### `admin-tags-submissions` ★

`/admin/tags/?view=submissions`　管理員　關係投稿

![桌機](d/admin-tags-submissions.webp)
![手機](m/admin-tags-submissions.webp)

### `admin-tags-relations` ★

`/admin/tags/?view=relations&tag=沈政男`　管理員　文章關係

![桌機](d/admin-tags-relations.webp)
![手機](m/admin-tags-relations.webp)

### `admin-tags-pictures` ★

`/admin/tags/?view=pictures`　管理員　標籤配圖

![桌機](d/admin-tags-pictures.webp)
![手機](m/admin-tags-pictures.webp)

### `admin-accounts` ★

`/admin/accounts/`　管理員　帳號與活動

![桌機](d/admin-accounts.webp)
![手機](m/admin-accounts.webp)

### `admin-accounts-error`

`/admin/accounts/`　管理員　讀取失敗卻顯示「共 0 個帳號」

![桌機](d/admin-accounts-error.webp)
![手機](m/admin-accounts-error.webp)

### `admin-database` ★

`/admin/database/`　管理員　資料庫入口

![桌機](d/admin-database.webp)
![手機](m/admin-database.webp)

## API、資料蒐集、本站流量、方法

### `api-docs` ★

`/api/`　訪客　API 文件

![桌機](d/api-docs.webp)
![手機](m/api-docs.webp)

### `api-docs-error`

`/api/`　訪客　規格讀不到，改列連結

![桌機](d/api-docs-error.webp)
![手機](m/api-docs-error.webp)

### `api-status`

`/api/status/`　訪客　全部正常

![桌機](d/api-status.webp)
![手機](m/api-status.webp)

### `api-status-degraded` ★

`/api/status/`　訪客　部分服務無法使用

![桌機](d/api-status-degraded.webp)
![手機](m/api-status-degraded.webp)

### `api-status-error`

`/api/status/`　訪客　取不到狀態

![桌機](d/api-status-error.webp)
![手機](m/api-status-error.webp)

### `crawlers` ★

`/crawlers/`　訪客　新聞爬蟲

![桌機](d/crawlers.webp)
![手機](m/crawlers.webp)

### `crawlers-none`

`/crawlers/?q=zzqxv`　訪客　沒有符合條件的媒體

![桌機](d/crawlers-none.webp)
![手機](m/crawlers-none.webp)

### `crawlers-error`

`/crawlers/`　訪客　爬蟲資訊取不到

![桌機](d/crawlers-error.webp)
![手機](m/crawlers-error.webp)

### `crawlers-traffic` ★

`/crawlers/traffic/`　訪客　流量資料抓取狀態

![桌機](d/crawlers-traffic.webp)
![手機](m/crawlers-traffic.webp)

### `observe` ★

`/observe/`　訪客　本站流量，近 28 天

![桌機](d/observe.webp)
![手機](m/observe.webp)

### `observe-empty`

`/observe/`　訪客　各區塊都沒有資料

![桌機](d/observe-empty.webp)
![手機](m/observe-empty.webp)

### `observe-error`

`/observe/`　訪客　觀測資料取不到

![桌機](d/observe-error.webp)
![手機](m/observe-error.webp)

### `observe-opt-out` ★

`/observe/opt-out/`　訪客　不計入統計；已關閉後的狀態與「恢復計入統計」

![桌機](d/observe-opt-out.webp)
![手機](m/observe-opt-out.webp)

### `method` ★

`/method/`　訪客　完整的資料來源與計算方式

![桌機](d/method.webp)
![手機](m/method.webp)
