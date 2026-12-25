'use client';

import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { quietAction, secondaryAction } from '@/lib/action-styles';

type ScrollX = 'none' | 'start' | 'middle' | 'end';

/** Phone rows reuse the real cells and heading controls (including URL sorts).
 * Grouped headings may span the two outer columns, as on the accounts page. */
function leafHeaders(head: HTMLTableSectionElement) {
  const first = Array.from(head.rows[0].cells);
  if (head.rows.length === 1) return first;
  const second = Array.from(head.rows[1].cells);
  return first.flatMap((cell) => (cell.rowSpan > 1 ? [cell] : second.splice(0, cell.colSpan)));
}

/** The one button that opens the rest of a row: its folded fields on a phone and its .row-extra block.
 *  `always` keeps it on wide screens too, for rows whose extra text has no column of its own. */
export function RowDetails({ name, always = false }: { name: string; always?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <button
      type="button"
      className={`row-details ${always ? 'row-details-always' : ''}`}
      aria-expanded={open}
      aria-label={`${open ? '收合' : '展開'}${name}的其他欄位`}
      onClick={() => setOpen(!open)}
    >
      <span aria-hidden="true">{open ? '−' : '＋'}</span>
    </button>
  );
}

/** Tables opened since the page was loaded, by label: coming back finds them as they were left. */
const openedTables = new Set<string>();
/** Fewer waiting rows than this are not worth a button. */
const WORTH_FOLDING = 10;

type Column = { label: string; sort: string | null; trigger: HTMLElement | null };

/**
 * Horizontal scroll container for wide tables. Marks where the table is
 * scrolled to (data-scroll-x) so the sticky lead column can cast a shadow and
 * the right edge fades while more columns are hidden. `card` draws the usual
 * rounded border and switches the colour tokens to the card tone.
 *
 * The header row follows the page down a long table. CSS sticky cannot do it
 * (a sideways scroller is a vertical scroll container too), so the header is
 * translated by a scroll-driven animation on the page's own scroll timeline:
 * the compositor moves it, so it keeps up with however fast the page scrolls.
 * Script only measures where the table sits; browsers without scroll timelines
 * fall back to moving the header on scroll events. */
export default function TableScroller({
  children,
  card = false,
  label = '可左右捲動的表格',
  className = '',
  footer,
  startAtEnd = false,
  compact,
  phoneRows,
  unit = '列',
}: {
  children: ReactNode;
  card?: boolean;
  label?: string;
  className?: string;
  /** Rendered inside the card below the scrolling area, e.g. a "show more" link. */
  footer?: ReactNode;
  /** Open scrolled to the right edge, for time axes whose newest columns are last. */
  startAtEnd?: boolean;
  /** Preferred secondary columns, zero-based. The first cell holds the name
   * and optional RowDetails; a rank column before it stays a wide-screen one.
   * The sorted cell is always visible. */
  compact?: number[];
  /** With `compact`, for a long table without pages: phones show this many rows and open the rest on request.
   * Sorting and filtering choose among all of them, since every row stays in the table. */
  phoneRows?: number;
  /** What a row is, for the button: 家, 個. */
  unit?: string;
}) {
  const ref = useRef<HTMLElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const measured = useRef(false);
  /** What the page was opened at, when that is below this table. */
  const anchor = useRef<HTMLElement | null>(null);
  const [columns, setColumns] = useState<Column[]>([]);
  const [waiting, setWaiting] = useState(0);
  const [open, setOpen] = useState(() => openedTables.has(label));
  const active = columns.findIndex((col) => col.sort === 'ascending' || col.sort === 'descending');
  useLayoutEffect(() => {
    const table = ref.current?.querySelector('table');
    const head = table?.tHead;
    if (!compact || !table || !head) return;
    const phone = window.matchMedia('(width < 40rem)');
    if (!measured.current) {
      measured.current = true;
      const below = phone.matches && location.hash ? document.getElementById(location.hash.slice(1)) : null;
      if (below && table.compareDocumentPosition(below) & Node.DOCUMENT_POSITION_FOLLOWING) {
        // Where the browser puts it: under the sticky header, by both of these.
        const px = (value: string) => Number.parseFloat(value) || 0;
        const rest = px(getComputedStyle(document.documentElement).scrollPaddingTop) + px(getComputedStyle(below).scrollMarginTop);
        if (Math.abs(below.getBoundingClientRect().top - rest) <= 40) anchor.current = below;
      }
    }
    // Enhance only after hydration. Without script, the complete scrolling table remains available.
    const sync = () => {
      if (!phone.matches) {
        setColumns((current) => (current.length ? [] : current));
        setWaiting(0);
        return;
      }
      const next = leafHeaders(head).map((th) => ({
        label: th.dataset.label ?? th.textContent?.replace(/[▼▲↕]/g, '').trim() ?? '',
        sort: th.getAttribute('aria-sort'),
        trigger: th.querySelector<HTMLElement>('a,button'),
      }));
      const sorted = next.findIndex((col) => col.sort === 'ascending' || col.sort === 'descending');
      const name = Math.max(
        0,
        leafHeaders(head).findIndex((th) => th.classList.contains('table-lead')),
      );
      const main = sorted > name ? sorted : compact[0];
      const secondary = compact.filter((index) => index !== main).slice(0, Math.max(1, compact.length - 1));
      for (const section of [...table.tBodies, table.tFoot]) {
        if (!section) continue;
        for (const row of section.rows) {
          if (row.cells.length !== next.length) continue;
          for (const cell of row.cells) {
            const i = cell.cellIndex;
            if (i < name) continue;
            cell.dataset.field = i === name ? 'name' : i === main ? 'main' : secondary.includes(i) ? 'secondary' : 'detail';
            cell.dataset.column = next[i].label;
          }
        }
      }
      if (phoneRows) {
        // A row that spans the table belongs to the one above it and waits with it.
        const rows = [...table.tBodies].flatMap((body) => [...body.rows]);
        const total = rows.filter((row) => row.cells.length === next.length).length;
        const fold = total >= phoneRows + WORTH_FOLDING;
        let seen = 0;
        for (const row of rows) {
          if (row.cells.length === next.length) seen++;
          row.toggleAttribute('data-waiting', fold && seen > phoneRows);
        }
        if (!fold) anchor.current = null;
        setWaiting(fold ? total - phoneRows : 0);
      }
      setColumns(next);
    };
    sync();
    phone.addEventListener('change', sync);
    const changes = new MutationObserver(sync);
    changes.observe(head, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['aria-sort', 'data-label'],
    });
    for (const body of table.tBodies) changes.observe(body, { childList: true });
    return () => {
      phone.removeEventListener('change', sync);
      changes.disconnect();
    };
  }, [compact, phoneRows]);
  const pressed = useRef(false);
  // The table shrinks as it folds the first time: a page opened at an address below it (/writing/#articles)
  // stays there. Someone who has scrolled on, or folds it again later by a filter, is left where they are.
  const folds = waiting > 0 && !open;
  useLayoutEffect(() => {
    if (!folds) return;
    if (!pressed.current) anchor.current?.scrollIntoView();
    anchor.current = null;
  }, [folds]);
  const toggleRows = () => {
    if (open) openedTables.delete(label);
    else openedTables.add(label);
    pressed.current = true;
    setOpen(!open);
  };
  useLayoutEffect(() => {
    if (!pressed.current) return;
    pressed.current = false;
    if (!open) {
      more.current?.scrollIntoView({ block: 'center' });
      return;
    }
    // Reading goes on at the first row that was waiting, not after the last one.
    const first = ref.current?.querySelector<HTMLElement>('tr[data-waiting]');
    if (!first) return;
    first.tabIndex = -1;
    first.focus({ preventScroll: true });
  }, [open]);
  const [scroll, setScroll] = useState<ScrollX>();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (startAtEnd) el.scrollLeft = el.scrollWidth;
    const update = () => {
      const max = el.scrollWidth - el.clientWidth;
      setScroll(max <= 1 ? 'none' : el.scrollLeft <= 1 ? 'start' : el.scrollLeft >= max - 1 ? 'end' : 'middle');
    };
    // On a phone anchor the active measure next to the sticky identity.
    // Keep every earlier column reachable, including when sorting changes.
    const revealSort = () => {
      if (startAtEnd || compact || el.clientWidth >= 640) return;
      const sorted = el.querySelector<HTMLElement>('thead :is([aria-sort="ascending"],[aria-sort="descending"])');
      const lead = el.querySelector<HTMLElement>('thead .table-lead');
      if (!sorted || !lead) return;
      if (sorted === lead) el.scrollLeft = 0;
      else {
        const left = sorted.getBoundingClientRect().left - el.getBoundingClientRect().left;
        if (left < lead.offsetWidth - 1 || left + sorted.offsetWidth > el.clientWidth - 12) el.scrollLeft += left - lead.offsetWidth;
      }
      update();
    };
    revealSort();
    const sortObserver = new MutationObserver(revealSort);
    const head = el.querySelector('thead');
    if (head) sortObserver.observe(head, { subtree: true, attributes: true, attributeFilter: ['aria-sort'] });
    update();
    el.addEventListener('scroll', update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => {
      sortObserver.disconnect();
      el.removeEventListener('scroll', update);
      observer.disconnect();
    };
  }, [startAtEnd, compact]);
  useEffect(() => {
    const head = ref.current?.querySelector('thead');
    const tableEl = head?.closest('table');
    if (!head || !tableEl) return;
    const timeline = CSS.supports('animation-timeline: scroll()');
    const offset = () => document.querySelector('[data-site-header]')?.getBoundingClientRect().height ?? 0;
    let start = 0;
    let travel = 0;
    const measure = () => {
      start = tableEl.getBoundingClientRect().top + window.scrollY - offset();
      travel = Math.max(0, tableEl.offsetHeight - head.offsetHeight);
      head.style.setProperty('--head-start', `${start}px`);
      head.style.setProperty('--head-end', `${start + travel}px`);
      head.style.setProperty('--head-travel', `${travel}px`);
    };
    const follow = () => {
      head.style.transform = `translateY(${Math.min(Math.max(0, window.scrollY - start), travel)}px)`;
    };
    measure();
    head.classList.add(timeline ? 'table-head-follow' : 'table-head-shift');
    const observer = new ResizeObserver(() => {
      measure();
      if (!timeline) follow();
    });
    observer.observe(tableEl);
    observer.observe(document.body);
    if (!timeline) {
      follow();
      window.addEventListener('scroll', follow, { passive: true });
    }
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', follow);
      head.classList.remove('table-head-follow', 'table-head-shift');
      head.style.transform = '';
    };
  }, []);
  const hiddenRight = scroll === 'start' || scroll === 'middle';
  return (
    <div
      className={`table-frame relative ${active >= 0 ? 'compact-table' : ''} ${waiting && !open ? 'rows-waiting' : ''} ${card ? 'table-card overflow-hidden rounded-xl border border-zinc-300 bg-white dark:border-zinc-800 dark:bg-zinc-900' : ''} ${className}`}
    >
      {active >= 0 && (
        <div className="flex items-center gap-2 border-b border-zinc-200 bg-(--table-head-bg) px-3 py-1.5 text-sm dark:border-zinc-800">
          <label className="flex min-w-0 flex-1 items-center gap-2">
            <span className="shrink-0 max-[22rem]:sr-only">排序</span>
            <select
              className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-(--table-bg) px-2 text-base dark:border-zinc-700"
              value={active}
              onChange={(e) => columns[Number(e.currentTarget.value)].trigger?.click()}
            >
              {columns.map(
                ({ label, trigger }, i) =>
                  trigger && (
                    <option key={label} value={i}>
                      {label}
                    </option>
                  ),
              )}
            </select>
          </label>
          <button
            type="button"
            className={secondaryAction}
            onClick={() => columns[active].trigger?.click()}
            aria-label={columns[active].sort === 'ascending' ? '目前升冪，改為降冪' : '目前降冪，改為升冪'}
          >
            {columns[active].sort === 'ascending' ? '升冪 ↑' : '降冪 ↓'}
          </button>
        </div>
      )}
      {/* A row of its own above the header says when columns are hidden to the right, so the hint
          never covers a column name. Phones show it until the table is measured (almost every wide
          table overflows there); larger screens only once it is known to. The button scrolls on. */}
      <div
        className={`${active >= 0 ? 'hidden' : hiddenRight || scroll === 'end' ? 'flex' : scroll === undefined ? 'flex sm:hidden' : 'hidden'} min-h-9 items-center pointer-coarse:min-h-12 justify-end gap-2 border-b border-zinc-200 bg-(--table-head-bg) px-2 text-xs text-zinc-600 dark:border-zinc-800 dark:text-zinc-400`}
      >
        {(scroll === 'middle' || scroll === 'end') && (
          <button type="button" className={`${quietAction} mr-auto`} onClick={() => ref.current?.scrollTo({ left: 0, behavior: 'smooth' })}>
            ← 回到首欄
          </button>
        )}
        <span className="sm:hidden">左右滑動查看各欄</span>
        <span className="hidden sm:inline">{hiddenRight ? '右側還有欄位' : '已到最後一欄'}</span>
        {scroll !== 'end' && (
          <button
            type="button"
            onClick={() =>
              ref.current?.scrollBy({
                left: (ref.current.clientWidth - (ref.current.querySelector<HTMLElement>('.table-lead')?.offsetWidth ?? 0)) * 0.85,
                behavior: 'smooth',
              })
            }
            className={quietAction}
          >
            看更多欄 <span aria-hidden="true">→</span>
          </button>
        )}
      </div>
      {/* Keyboard users can focus the region to scroll it sideways. */}
      <section
        ref={ref}
        aria-label={active >= 0 ? label.replace('，可左右捲動', '') : label}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: Scrollable table region needs keyboard access.
        tabIndex={active >= 0 ? undefined : 0}
        data-scroll-x={scroll}
        className="table-scroller overflow-x-auto"
      >
        {children}
      </section>
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 right-0 w-4 bg-linear-to-l from-(--table-bg) transition-opacity ${hiddenRight ? 'opacity-100' : 'opacity-0'}`}
      />
      {waiting > 0 && (
        <button
          ref={more}
          type="button"
          aria-expanded={open}
          onClick={toggleRows}
          className={`${quietAction} w-full justify-center border-t border-zinc-200 sm:hidden dark:border-zinc-800`}
        >
          {open ? `只顯示前 ${phoneRows} ${unit} ▴` : `展開其餘 ${waiting} ${unit} ▾`}
        </button>
      )}
      {footer}
    </div>
  );
}
