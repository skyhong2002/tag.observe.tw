import { Suspense } from 'react';
import { API_ORIGIN } from '@/lib/api';
import styles from './home.module.css';

// The first thing a reader sees: what the site does, in one sentence, with the
// day's live outlet count (the number the footer prints, from the same request).

async function OutletCount() {
  const response = await fetch(`${API_ORIGIN}/api/v1/media-stats`, { next: { revalidate: 300 }, signal: AbortSignal.timeout(4000) }).catch(
    () => null,
  );
  const totals: { publishingMedia24h?: number } | undefined = response?.ok ? (await response.json().catch(() => null))?.totals : undefined;
  if (!totals?.publishingMedia24h) return null;
  return (
    <>
      過去 24 小時有 <strong>{totals.publishingMedia24h}</strong> 家媒體發稿。
    </>
  );
}

export default function HomeIntro({ edition }: { edition: string }) {
  return (
    <header className={styles.intro}>
      <h1>同一件事，各家怎麼說</h1>
      <p>
        把台灣與部分國際媒體的標題放在一起，比較偏綠、偏藍與其他媒體怎麼報同一件事。
        <Suspense fallback={null}>
          <OutletCount />
        </Suspense>
        <span className={styles.edition}>{edition}</span>
      </p>
    </header>
  );
}
