import type { ReactNode } from 'react';

/** Every list of reports or topics: one column of rows, two once the column it sits in is wide enough
 *  (.news-list in globals.css). Rows are <li>s and draw their own content only. */
export default function NewsList({ children, className = '', label }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <div className={`news-list-box ${className}`}>
      <ul className="news-list" aria-label={label}>
        {children}
      </ul>
    </div>
  );
}
