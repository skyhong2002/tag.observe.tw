import Link from 'next/link';
import type { ReactNode } from 'react';
import styles from './home.module.css';

/** A home section's heading: its name and the way to the full page. What it counts is in the page's method notes. */
export default function SectionHead({
  title,
  href,
  link,
  later = false,
}: {
  title: string;
  href?: string;
  link?: ReactNode;
  /** Not the first heading of its column. */
  later?: boolean;
}) {
  return (
    <div className={`${styles.sectionHeading} ${later ? styles.sectionHeadingLater : ''}`}>
      <h2>{title}</h2>
      {href && (
        <Link prefetch={false} href={href}>
          {link} <span aria-hidden="true">→</span>
        </Link>
      )}
    </div>
  );
}
