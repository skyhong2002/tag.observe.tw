import Link from 'next/link';
import MediaIcon from '@/components/MediaIcon';
import type { JournalistBrief } from '@/lib/home-journalists.mts';
import { journalistHref } from '@/lib/journalists';
import { count } from '@/lib/numbers';
import styles from './home.module.css';

export default function JournalistPanel({ brief }: { brief: JournalistBrief }) {
  if (!brief.top.length) return <p className={styles.notice}>過去 {brief.hours} 小時沒有辨識到署名的記者。</p>;
  return (
    <ol className={styles.journalists}>
      {brief.top.map((j) => (
        <li key={j.name}>
          <Link prefetch={false} href={journalistHref(j.name)}>
            <span className={styles.journalistName}>{j.name}</span>
            <span className={styles.journalistOutlets} title={j.media.map((m) => `${m.name} ${count(m.count)} 篇`).join('、')}>
              {j.media.slice(0, 3).map((m) => (
                <MediaIcon key={m.media} media={m.media} title={m.name} size={14} />
              ))}
              {j.media.length > 3 && <small>+{j.media.length - 3}</small>}
            </span>
            <span className={styles.journalistCount}>
              {count(j.articles)} 篇{j.similar.articles > 0 && <small>相近 {count(j.similar.articles)}</small>}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
