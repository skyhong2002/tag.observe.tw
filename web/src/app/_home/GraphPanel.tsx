import MediaHoverLink from '@/components/MediaHoverLink';
import type { GraphOutlet, GraphSummary } from '@/lib/home-graph.mts';
import styles from './home.module.css';

function OutletList({ caption, rows, verb }: { caption: string; rows: GraphOutlet[]; verb: string }) {
  const max = rows[0]?.count ?? 1;
  return (
    <div>
      <p className={styles.panelCaption}>{caption}</p>
      <ol className={styles.pairList}>
        {rows.map((r) => (
          <li key={r.media}>
            <span className={styles.shareRow}>
              <span className={styles.pairNames}>
                <MediaHoverLink media={r.media} icon={14} className="hover:underline">
                  {r.name}
                </MediaHoverLink>
                {r.partnerName && (
                  <small>
                    {verb}
                    {r.partnerName}
                  </small>
                )}
              </span>
              <span className={styles.shareTrack} aria-hidden="true">
                <span style={{ width: `${Math.round((r.count / max) * 100)}%` }} />
              </span>
            </span>
            <span className={styles.pairCount}>{r.count.toLocaleString()} 篇</span>
          </li>
        ))}
        {rows.length === 0 && <li className={styles.muted}>目前沒有紀錄。</li>}
      </ol>
    </div>
  );
}

export default function GraphPanel({ graph }: { graph: GraphSummary }) {
  return (
    <div className={styles.graphBody}>
      <OutletList caption="文字相近，標示刊登較早" rows={graph.earliest} verb="相近對象：" />
      <OutletList caption="文字相近，標示刊登較晚" rows={graph.later} verb="相近對象：" />
      <OutletList caption="被他家明示引用" rows={graph.cited} verb="多被引用：" />
      <OutletList caption="明示引用他家" rows={graph.citing} verb="多引用：" />
      {/* What the columns mean is in the footer's 資料來源與計算方式 (HomeMethod). */}
      <p className={styles.panelFoot}>
        過去 {graph.hours} 小時比對 {graph.analyzed.toLocaleString()} 篇正文、{graph.citations.toLocaleString()} 筆明示引用 ·{' '}
        <a href="#method" className={styles.campShareMethod}>
          本頁的資料來源與計算方式 ⓘ
        </a>
      </p>
    </div>
  );
}
