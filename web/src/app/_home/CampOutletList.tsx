import { type campOutlets, DEMO_CAMPS } from '@/lib/camp-outlets.mts';
import CampOutletIcon from './CampOutletIcon';
import CampOutlets from './CampOutlets';
import styles from './home.module.css';

export default function CampOutletList({ groups }: { groups: ReturnType<typeof campOutlets> }) {
  const total = Object.values(groups).reduce((count, outlets) => count + outlets.length, 0);
  return (
    <CampOutlets total={total} columns={DEMO_CAMPS.map((c) => `minmax(128px, ${Math.max(1, groups[c.key].length)}fr)`).join(' ')}>
      {DEMO_CAMPS.map((c) => (
        <div key={c.key} className={styles.campOutletGroup}>
          <p>
            <i className={styles[c.key]} aria-hidden="true" />
            {c.label} <span>{groups[c.key].length} 家</span>
          </p>
          <ul>
            {groups[c.key].map((outlet) => (
              <li key={outlet.media}>
                <CampOutletIcon outlet={outlet} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </CampOutlets>
  );
}
