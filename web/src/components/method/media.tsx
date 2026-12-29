import Link from 'next/link';
import { dayText } from '@/lib/taipei-time';
import { type ComparisonData, sourceStatusLabels } from '@/lib/traffic-comparison.mts';
import { CampBasis } from './events';
import { inlineLink, methodHeading, methodList, methodTerm } from './styles';

// 媒體 (/media/), one outlet (/media/[media]/), 流量與排名 (/media/traffic/)
// and 資料蒐集 (/crawlers/, /crawlers/traffic/). Statuses and counts come from
// app/src/v1/media-stats.ts (stale after 6 h for news, 24 h otherwise; failing
// when every index run of the last 3 h failed); news outlets are crawled every
// 9 minutes, the rest hourly. The outlet page asks the similarity index for the
// cloud's period at 0.65 (media/[media]/page.tsx). Keyword colours:
// compareKeywords in app/src/v1/media-keywords.ts. Monthly counts for Similar
// Web: app/src/v1/media-traffic-comparison.ts and lib/traffic-comparison.mts.

/** 收錄概況 (/media/). `camp: false` leaves out the camp basis where another block already states it. */
export function MediaOverviewMethod({ camp = true }: { camp?: boolean }) {
  return (
    <>
      <h3 className={methodHeading}>媒體收錄概況</h3>
      <p>
        「媒體收錄概況」列出所有已登錄媒體與文章發現來源，包含尚未啟用抓取與僅作為引用來源的媒體；新聞類媒體每 9
        分鐘、其他媒體每小時抓取一次，每輪從最久沒抓的媒體開始，剛抓過的先跳過。「今日」從台北時間 00:00
        起算。文章數以發布時間計；列表沒有提供發布時間的文章，會在抓取內文後才計入，在那之前列為「發布時間待確認」。
      </p>
      <dl className={methodList}>
        <dt className={methodTerm}>國家／地區</dt>
        <dd>依媒體營運或在地發行版本標示，不是新聞發生地或母公司國籍；跨國團隊與待確認項目另行標示。</dd>
        <dt className={methodTerm}>標籤</dt>
        <dd>
          媒體標籤來自{' '}
          <a href="https://site.observe.tw/" className={inlineLink}>
            網站雷達
          </a>
          ，以網域為單位；同一家媒體有好幾個網域時，合併各網域目前顯示的標籤。標籤可在網站雷達
          的網站頁登入投票或提議新增。政治傾向不是標籤，見下方「藍綠」。
        </dd>
        <dt className={methodTerm}>發現來源</dt>
        <dd>「發現來源」的篇數是經該平台發現的原媒體文章；上方全站文章總數、有發稿的媒體與有標籤的文章只按原媒體計算，不重複加總。</dd>
        <dt className={methodTerm}>24 小時</dt>
        <dd>長條以目前列表中 24 小時篇數最多的媒體為滿格。</dd>
        <dt className={methodTerm}>7 天</dt>
        <dd>7 天欄數字後註明「（M/D 起）」的媒體，是新系統開始抓它還不滿一週，數字只涵蓋那幾天，不能和其他媒體直接比較。</dd>
        <dt className={methodTerm}>標籤率</dt>
        <dd>24 小時內的文章中帶有標籤的比例。</dd>
        <dt className={methodTerm}>台灣月造訪</dt>
        <dd>
          估算方式與「流量與排名」相同，以 Similarweb
          最新一期整站月造訪量乘以台灣占比（有人工修正時用修正值），估算的造訪次數可能包含非新聞流量，不代表不重複讀者人數。台灣不在前五大來源國家時只知道上限，顯示為「&lt;
          N」。與其他媒體共用網域或沒有流量資料時顯示「—」。按本欄排序時，上限與缺值同組，升序排在數值前，降序排在數值後。
        </dd>
        <dt className={methodTerm}>每篇分攤造訪</dt>
        <dd>
          台灣月造訪次數除以媒體當月在同一個網域上的發稿量，單位是次／篇。這是相對指數，不是每篇的讀者數：造訪包含首頁、分類頁、影音等非文章頁，也包含舊文章，而且一次造訪常看好幾頁。發稿量每天取兩個數字中較大的：媒體
          Google News sitemap 標示的前一天發布篇數（近 7 天平均；sitemap 最多 1,000 筆，大站可能偏少），以及本站近 7
          天收錄、網址在該網域上的篇數 ÷
          7；兩者都只會少算，取大的較接近實際，再乘以當月天數。造訪量要和篇數量同一批頁面：文章放在新聞子網域的媒體（如壹蘋
          news.nextapple.com、鉅亨 news.cnyes.com）流量改量該子網域；本站近 7 天收錄的文章不到三分之二在流量網域上的（例如從 LINE
          TODAY、YouTube 收錄的媒體）不計算，游標移上去可看到原因。開始收錄未滿 7 天、也沒有 sitemap 的媒體不計算。
        </dd>
        <dt className={methodTerm}>狀態</dt>
        <dd>
          正常＝最近有新文章；無近期文章＝新聞類 6 小時、其他 24 小時內沒有新文章（來源可能暫停發稿）；抓取失敗＝近 3
          小時的抓取全部失敗；未啟用＝尚未啟用定期抓取、已停用或僅作為引用來源。各媒體頁標頭的狀態依同一規則，寫作持續收錄、近期無新文章、暫時無法更新、已停止收錄。
        </dd>
        <dt className={methodTerm}>藍綠</dt>
        <dd>「偏藍」「偏綠」的標示與篩選，和首頁的篇數占比、事件頁的藍綠對照用同一份名單，由本站維護，不屬於網站雷達的標籤。</dd>
      </dl>
      {camp && <CampBasis />}
    </>
  );
}

/** One outlet's page (/media/[media]/). */
export function MediaMethod() {
  return (
    <>
      <h3 className={methodHeading}>媒體頁</h3>
      <p>
        各媒體頁的收錄量為本站抓取的報導，非媒體全部發稿量；標頭的今日收錄、近 24 小時、近 7
        天與狀態，和「媒體收錄概況」依同一規則計算。「報導關鍵字」統計期間內文章的標籤與標題關鍵詞，排除新聞分類詞，每篇每詞計一次，最多取最新
        2,000 篇；字越大，出現在越多篇報導，顏色的意思見下方。「媒體關係」取自媒體關係圖同一期間的比對結果（相似度門檻
        0.65），依文章去重計數：同組指直接比對的內文相近報導，不以刊登先後推定來源；引用指內文明示引用的媒體。沒有列出關係，不代表沒有相關新聞，只是比對未達門檻。報導關鍵字與媒體關係依文章列表選的期間計算，選「全部」時為近
        7 天。「整站月造訪」以該網域最近有資料的月份為準，Similarweb 的估算值可能包含非新聞流量。
      </p>
      <dl className={methodList}>
        <dt className={methodTerm}>關鍵字顏色</dt>
        <dd>
          橘字是這家媒體特別常報導的詞：同一期間內，本站用到這個詞的報導比例，達到同類媒體合計比例的 3 倍以上，且至少 3
          篇。同類媒體是關鍵字排行榜同一分類的基準媒體（新聞媒體為 44
          家，科技、女性等分類各自比較），不含本站；沒有基準的分類和新聞媒體比較。白字代表報導比例和同類媒體差不多，或篇數太少，不表示不重要。滑鼠停留或點一下可看本站比例與同類媒體比例。橘字只說明各家報導重心不同，不代表立場或報導品質；同一件事各家用詞不同（例如「2026九合一」與「2026九合一選舉」）時，少見的寫法也會被標成橘字。同類比較每
          10 分鐘更新一次；系統更新後第一次載入、比較尚未算好時，會暫時全部顯示白字。
        </dd>
      </dl>
      <p>Google 新聞、動態網等發現來源的頁面，列出經該來源發現的文章，依原始刊登媒體收錄；點選標題可在本站閱讀，刊登時間保留原文日期。</p>
    </>
  );
}

/** What the footer states about each source's latest fetch; omitted where the page data is unavailable. */
export type MediaSourcesStatus = Pick<
  ComparisonData,
  'liveTrafficStatus' | 'liveTrafficCheckedAt' | 'liveTrafficError' | 'radarStatus' | 'radarCheckedAt' | 'radarError'
>;

const httpCode = (error: string | null) => error?.match(/HTTP \d+/)?.[0];
function fetchState(status: keyof typeof sourceStatusLabels | null, checkedAt: string | null, error: string | null) {
  const code = httpCode(error);
  return `${status ? sourceStatusLabels[status] : '尚未抓取'}${code ? `（${code}）` : ''}${checkedAt ? `，最近檢查 ${dayText(checkedAt)}` : ''}${
    status && !['ok', 'pending'].includes(status) ? '；已有數值保留上次成功資料' : ''
  }。`;
}

/** 流量與排名 (/media/traffic/). `sheet` is the GeneHong traffic sheet
 *  (app/data/media-traffic.json) and `status` the page's own load, both passed
 *  in by the server so the client-side footer never bundles them. */
export function MediaSourcesMethod({
  sheet,
  status,
  camp = true,
}: {
  sheet?: { sourceUrl: string; retrievedAt: string };
  status?: MediaSourcesStatus | null;
  camp?: boolean;
}) {
  return (
    <>
      <h3 className={methodHeading}>媒體流量與排名</h3>
      <p>
        本站收錄篇數、Similarweb 估算月造訪量與 Cloudflare Radar 排名分欄並列，不合計，都不是精確 page views，也不能推算成每篇文章的閱讀量。
      </p>
      {status && (
        <p>
          目前狀態：Similarweb {fetchState(status.liveTrafficStatus, status.liveTrafficCheckedAt, status.liveTrafficError)}
          Cloudflare Radar {fetchState(status.radarStatus, status.radarCheckedAt, status.radarError)}
          各網域的抓取進度見
          <Link href="/crawlers/traffic/" className={inlineLink}>
            資料蒐集：流量資料
          </Link>
          。
        </p>
      )}
      <dl className={methodList}>
        <dt className={methodTerm}>Similarweb</dt>
        <dd>
          按表列網域估算整站月造訪次數，包含該網域下的非新聞流量，無法按路徑拆分。主網域與子網域的數字不能互換。預設顯示有資料的最新月份，各站涵蓋月份可能不同。
          「月變化」比較前一期，前一期未滿 10
          萬次的標「基數小」，少量增減就會有很大的百分比；走勢線左舊右新，游標移到點上或手機點一下顯示該月數值。每小時分批更新，每個網域約每週重抓；Similarweb
          每次只回最近三個月，本站保存每個月份，月份會一直累積。本站開始抓取前（2026 年 6 月以前）部分媒體的月份取自 GeneHong 試算表（即
          Similarweb 以百萬計、取到小數兩位），只收和 Similarweb
          重疊月份數字一致、網域相同、沒有人工除數的媒體，游標提示會標明；同一月份一律以 Similarweb 為準。
        </dd>
        <dt className={methodTerm}>台灣占比與導流</dt>
        <dd>
          同一份 Similarweb
          資料另有最近一期的前五大來源國家、導流來源（直接造訪、搜尋、社群、其他網站連入等）、跳出率、每次造訪頁數、平均停留時間與排名，每月保存一份。「台灣占比」是台灣訪客占整個網域造訪次數的比例。若來源清單未列出台灣，就用清單內最低的占比當上限，顯示「&lt;
          N%」。按占比排序時，上限依大小排列，升序通常排在已知占比前，降序通常排在已知占比後。上限為 100% 時與已知的 0%
          同順位。缺值一律排在最後。「台灣月造訪」是台灣估算造訪次數（所選月份的造訪量 × 台灣占比）。只有上限時顯示「&lt;
          N」。按台灣月造訪排序時，不比較上限大小。上限與缺值同組，升降序都排在數值後。Similarweb
          的占比是整個網域的估算，全球共用網域或小網站會失準，管理員可以逐家修正：修正值標「人工」或「人工校訂」，取代所有月份的 Similarweb
          數字，游標移上去可看到原本的數字與修正理由。各媒體頁另列完整的國家與導流分布。「7 天」是本站近 7
          天收錄篇數；「每篇分攤造訪」是所選月份的台灣月造訪除以推估的當月發稿量，算法與「媒體收錄概況」頁相同。
        </dd>
        <dt className={methodTerm}>Cloudflare Radar</dt>
        <dd>
          官方 API 的全球熱門網域排名，依 1.1.1.1 DNS 觀測，每日更新。前 100 名有精確名次，其餘只有「前 N
          名」級距，排序時同級距視為同名；「未入前 N 名」表示排在更後面。排名不能換算為造訪次數。
        </dd>
        <dt className={methodTerm}>共用網域</dt>
        <dd>
          兩個來源都只量整個網域。多個媒體共用同一網域時（例如 BBC 中文與
          BBC），數字只列在網址位於網站根目錄的媒體，其他列顯示「—」。透過其他平台收錄、自己另有官網的媒體（例如經蕃新聞收錄的三星傳媒、經
          LINE TODAY 收錄的路透社）改量自己的官網。
        </dd>
        <dt className={methodTerm}>本站收錄</dt>
        <dd>依真實發布月份（台北時間）統計已收錄篇數，並非該媒體完整發稿量；本月資料持續累積中。</dd>
        <dt className={methodTerm}>缺值與失敗</dt>
        <dd>缺值顯示「—」，不補零。抓取失敗時保留上次成功的資料與日期。</dd>
      </dl>
      <p>
        {sheet ? (
          <a href={sheet.sourceUrl} target="_blank" rel="noreferrer" className={inlineLink}>
            GeneHong 原始流量表單
          </a>
        ) : (
          'GeneHong 原始流量表單'
        )}
        （由 Gene Hong 維護{sheet ? `，${dayText(sheet.retrievedAt)} 匯入` : ''}）的流量欄經逐筆比對，就是 Similarweb
        的估算月造訪量以百萬為單位，因此本頁不另列。表單另有人工標記的分類欄，本站基準名單媒體的藍綠即依此標記（見下）；這不是 Similarweb
        的政治傾向評分。
      </p>
      {camp && <CampBasis />}
    </>
  );
}

/** 資料蒐集：流量資料 (/crawlers/traffic/). */
export function TrafficCollectionMethod() {
  return (
    <>
      <h3 className={methodHeading}>流量資料蒐集</h3>
      <p>
        「流量資料」列出
        <Link href="/media/traffic/" className={inlineLink}>
          流量與排名
        </Link>
        用到的每個媒體網域，在 Similarweb 與 Cloudflare Radar 的抓取狀態：「已取得」附最近成功日期，Similarweb
        另附國家與導流資料的月份，Radar 附資料期末；「無資料」表示抓取成功但 Similarweb
        沒有這個網域的數字，一天後重試；「等待抓取」表示還沒輪到；「共用網域」表示數字列在同網域的主站媒體。
      </p>
      <p>
        Similarweb 每小時分批抓取，先抓等待中與最舊的網域，每個網域約每週重抓；連續請求過多會被拒絕（HTTP
        403），此時整批停止，下一輪接著抓。Cloudflare Radar 透過官方 API
        每日抓取一次，同樣先抓等待中與最舊的網域，單批五分鐘內抓不完時隔天接著抓。
      </p>
    </>
  );
}

/** 資料蒐集：新聞爬蟲 (/crawlers/). */
export function CrawlerMethod() {
  return (
    <>
      <h3 className={methodHeading}>資料收錄狀況</h3>
      <p>
        「收錄狀況」列出各媒體近 24 小時收錄是否正常；抓取方式、下載工具與程式碼在「顯示技術細節」。收錄篇數見
        <Link href="/media/" className={inlineLink}>
          媒體收錄概況
        </Link>
        。新聞類媒體每 9
        分鐘、其他媒體每小時抓取一次；每輪依上次抓取時間由舊到新排序，距上次不到週期八成的媒體跳過，所以抓取中斷後下一輪會接著沒輪到的媒體繼續。
      </p>
      <dl className={methodList}>
        <dt className={methodTerm}>抓取方式</dt>
        <dd>
          多數網站直接下載網頁（Undici、curl），要執行程式才有內容的用瀏覽器載入（Playwright、Chromium）。HTML
          解析是下載網頁後擷取內容；JSON 是讀取公開結構化資料。自動探索會依站點選用 RSS、Sitemap 或
          HTML；最近驗證方式不代表每次都採用相同路徑。標籤提示保留完整抓取說明與最近驗證方式。
        </dd>
        <dt className={methodTerm}>內容</dt>
        <dd>正文擷取仍需逐篇驗證；標題、摘要與影片資料依來源提供，並非每篇皆具備。</dd>
        <dt className={methodTerm}>摘要</dt>
        <dd>
          「收錄內容」列出爬蟲收錄的內容；有取得摘要的媒體會顯示「摘要」標籤。摘要是網站提供的文章簡介或導言，本站不自行生成。上方的摘要統計以近
          7 天已出版且日期已確認的本站文章為範圍，包含後續補抓的摘要；沒有摘要標籤不代表網站不提供摘要。
        </dd>
        <dt className={methodTerm}>篩選與排序</dt>
        <dd>標籤可多選；同組符合任一標籤，不同組交叉篩選。點欄名可切換升冪／降冪。</dd>
        <dt className={methodTerm}>欄位</dt>
        <dd>
          執行頻率按媒體個別設定；「下次更新」是最早允許巡查的時間（台北），實際開始仍受佇列影響。「近 24
          小時」計巡查與內文抓取的次數，部分失敗也算：全部成功是「正常」，不到一半失敗是「偶有失敗」，一半以上是「常失敗」；累計收錄是本站爬蟲儲存的歷史紀錄（含專題頁，不含歷史匯入），探索平台計發現紀錄。
        </dd>
        <dt className={methodTerm}>議題／專題</dt>
        <dd>
          列出各家官方入口：議題是持續新增報導的新聞串，專題是一次性的新聞包；各家用詞不一，入口未宣告類型時（自動判定）依報導是否持續增加來分類。數字是累計收錄的議題與專題數；綠點表示最近一次檢查正常，橘點表示有入口未能更新，展開可看各入口的結果。
        </dd>
      </dl>
    </>
  );
}
