import Link from 'next/link';
import { inlineLink, methodHeading, methodList, methodTerm } from './styles';

// 新聞總覽 (the home page, web/src/app/page.tsx). Its panels come from
// web/src/lib/demo.ts: the event table's first 24 events (12 stories), today's
// event archive (3 per 藍綠溫差 column), the news ranking by 分數 (8 shown), the all-outlet
// 正在發酵 cloud around the masthead (_home/MastheadCloud.tsx, top 30 rising terms), journalists of the
// past 48 hours (6 shown) and the similarity graph of the past 24 hours at
// 0.65 (outlets with at least 20 analysed articles, 5 per column). 同題不同標
// pairs are chosen in lib/compare-data.ts and lib/headline-compare.mts;
// topic coverage (近 3 天, capped at 500) in app/src/jobs/topic-related.ts.

/** Values from the page's own data; without them (the /method/ page) the text stays general. */
export function HomeMethod({
  basisCount,
  journalistHours,
  graphHours,
}: {
  basisCount?: number;
  journalistHours?: number;
  graphHours?: number;
}) {
  return (
    <>
      <h3 className={methodHeading}>新聞總覽</h3>
      {/* What the site is, for a first visit; it sits here, folded with the rest of the page's notes, not on the first screen. */}
      <p>
        新文易數收集台灣與部分國際新聞媒體的公開報導，把同一件事放在一起，比較各家標題、藍綠分布與誰先報。
        <Link prefetch={false} href="/event/" className={`${inlineLink} ml-1`}>
          看今天的事件 →
        </Link>
      </p>
      <p>
        頁面下方的「新聞媒體的篇數占比」為過去 24
        小時新聞類媒體有標籤的文章數，依媒體所屬陣營加總，並非逐篇判斷立場。展開後列出各段包含的媒體，淡色表示該媒體過去 24 小時沒有文章。
      </p>
      <dl className={methodList}>
        <dt className={methodTerm}>焦點事件</dt>
        <dd>
          今天（台北時間）每日事件表的前 12
          件，依全天熱度排列，同一件事的多條事件串只列一次；今天還沒有事件時改用本小時事件表。卡片上的「事件
          #編號」與後面的關鍵字是事件的固定名稱：關鍵字取這件事整段期間的主要標籤，各頁都相同；標題則是某一家媒體的，每小時可能換。第一件的藍綠標題取事件表精選報導中第一則偏綠與第一則偏藍的報導，沒有時會註明。上榜時間與名次走勢（當天各小時的名次）的意思同事件表（見下方「事件表」的「每日與每小時」）。
        </dd>
        <dt className={methodTerm}>報導分布</dt>
        <dd>
          藍綠分布以整個事件分群計算，並非單篇新聞的報導分布，占比算的是媒體家數，不是篇數，綠、藍指媒體傾向，不是單篇立場：數的是過去 24
          小時寫過該事件主要關鍵字的媒體家數。只有差距明顯時才標示：「盲點」表示其中一營幾乎沒有報導，「重點」表示其中一營報導得比平常多很多；門檻見下方「事件表」的重點與盲點。
        </dd>
        <dt className={methodTerm}>熱門關鍵字</dt>
        <dd>
          新聞類
          <Link href="/ranking/?category=news" className={inlineLink}>
            關鍵字排行
          </Link>
          依分數的前 8 名，右側數字為分數。▲▼ 是名次與 24 小時前相比，「新」表示 24
          小時前不在榜上，「－」為名次不變或沒有可比較的快照。小圖是最近 48 小時每小時新聞篇數的 24 小時移動平均。
        </dd>
        <dt className={methodTerm}>正在發酵</dt>
        <dd>
          與
          <Link href="/ranking/?category=all&order=growth&gate=all" className={inlineLink}>
            關鍵字排行的「正在發酵」
          </Link>
          相同：所有媒體、不限跨媒體門檻，取升溫量（爆發力－分數）為正的前 30 個關鍵字，圍繞在標誌四周，字越大升溫量越高。升溫的關鍵字不足
          30 個時，以當天分數最高的關鍵字補足，顯示為灰字且比所有橘字小。點關鍵字可看該詞的報導。
        </dd>
        <dt className={methodTerm}>記者動態</dt>
        <dd>
          過去 {journalistHours ?? 48} 小時署名文章最多的 6 位記者，圖示為刊登篇數最多的前三家媒體，「N
          家刊登」是期間內刊出這個署名的媒體數；同名不一定是同一人，算法見
          <Link href="/journalist/" className={inlineLink}>
            記者
          </Link>
          頁的說明。
        </dd>
        <dt className={methodTerm}>藍綠溫差</dt>
        <dd>
          今天出現在事件表上的所有事件、各自過去 24
          小時的報導中，哪一邊的媒體特別在寫、哪一邊幾乎沒報（以同期藍綠各自的發稿家數為基準）。每欄列出該營重點或對方盲點的事件，盲點在前，其餘依偏離基準的程度排序，最多
          3 件。
        </dd>
        <dt className={methodTerm}>同題不同標</dt>
        <dd>
          政治事件精選：從事件表前 30
          件中，挑主要標籤、標籤或標題提到政黨、立法院、行政院、總統、市長、選舉、兩岸、國防部等政治詞的事件（主要標籤提到的優先，其餘依名次），各找一則偏綠與一則偏藍媒體的標題並排：兩則刊登相隔
          12 小時內，標題彼此相近，也與事件的代表標題相近。最多列 3
          件。底線標出兩則標題最不一樣的地方：以詞為單位，每則最多兩處、約三分之一以內（短標題最多 4 個字）；沒有底線不代表用字相同。
        </dd>
        <dt className={methodTerm}>媒體關係圖</dt>
        <dd>
          取
          <Link href="/similarity/" className={inlineLink}>
            媒體關係圖
          </Link>
          過去 {graphHours ?? 24} 小時的比對結果，四欄都是篇數、各取前 5 家。「相近」以正文片段重疊度計算，門檻
          0.65；只以直接相似配對的標示刊登時間計較早、較晚；同署名、有明示來源、同一分鐘或時間未確認的配對不計先後。刊登先後不代表稿源。「引用」為文中明示引用其他媒體的紀錄：被引用的來源可能是本站未收錄的外媒（如通訊社），引用他家的只計本站收錄的媒體。括號內是該媒體這類連線最多的對象。
        </dd>
        <dt className={methodTerm}>最近更新的議題</dt>
        <dd>
          各媒體官方
          <Link href="/topic/" className={inlineLink}>
            議題
          </Link>
          入口中最近更新的 5 則，每家媒體只取最新一則（最後更新的定義見議題表）。「近 3 天 N 篇相關」是本站近 3
          天從各家媒體收錄、帶有這個議題全部對應標籤的報導數，最多計 500 篇，達上限時標「+」。
        </dd>
        <dt className={methodTerm}>讀者關注</dt>
        <dd>
          近 7 天本站讀者瀏覽最多的事件、標籤、議題、專題與文章頁，依 Google Analytics 每小時更新；不是媒體報導量。定義見
          <Link href="/observe/" className={inlineLink}>
            本站流量
          </Link>
          。
        </dd>
      </dl>
      <p id="basis">
        {basisCount != null ? `熱門關鍵字與「${basisCount} 家」篇數的媒體範圍：` : '熱門關鍵字與篇數的媒體範圍：'}
        這是「新聞」類別中符合收錄條件的固定名單，並非預先設定家數，也不是依媒體品質或公信力評選。
      </p>
      <p>
        本版名單選取已啟用、非僅供探索的來源：在名單凍結前至少 72 小時已成功取得非空新聞列表，且凍結前最近 3
        小時內也有成功紀錄。固定同一批媒體，讓不同時間的議題熱度能在相同範圍內比較。當天未發稿的媒體仍保留，新來源待下一版基準再納入。
      </p>
      <p>篇數只計算這批媒體過去 24 小時已收錄的報導，不是全站總量；抓取失敗或補抓仍可能影響數字。</p>
    </>
  );
}
