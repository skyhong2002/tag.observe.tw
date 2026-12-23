/**
 * Shared classes for data tables so every table behaves the same on phones.
 *
 * Three layouts:
 *  - Comparisons: TableScroller compact={[...]} gives phones two lines a row: the
 *    name with the sorted measure, then the listed columns. Put RowDetails inside the
 *    lead cell when there are more; it is the row's only expand button. Mark cells
 *    that hold words rather than a figure `data-words`, and small print a second
 *    line can do without `row-minor` (globals.css).
 *  - Wide tables (time axes): wrap in <TableScroller>, keep the first
 *    column sticky with `lead` + `leadBox`, and let the rest scroll sideways.
 *    On phones the lead column is capped at 8rem, and names can wrap so the outlet stays
 *    readable even when the reader scrolls to a different measure.
 *  - Text tables with two or three columns (docs, parameter lists): add
 *    `stack` to the <table> and `data-label` to each <td>; below the `sm`
 *    breakpoint rows stack vertically with the heading printed before each cell.
 */
export const table = {
  /** Base cell padding; phones get a little less horizontal room. */
  cell: 'px-2 py-2 sm:px-2.5',
  /** Right-aligned number cell. */
  num: 'px-2 py-2 text-right tabular-nums sm:px-2.5',
  /** Row hover; colours follow the scroller's card / plain tone. */
  row: 'group hover:bg-(--table-hover-bg)',
  /** Sticky first column of a body row. */
  lead: 'table-lead sticky left-0 z-10 bg-(--table-bg) px-2 py-2 group-hover:bg-(--table-hover-bg) sm:px-2.5',
  /** Sticky first column of the header or footer row. */
  leadHead: 'table-lead sticky left-0 z-10 bg-(--table-head-bg) px-2 py-2 sm:px-2.5',
  /** Caps the lead column on phones (see globals.css); put the cell's content inside it. */
  leadBox: 'table-lead-box min-w-0',
  /** Secondary marks in the lead cell (flags, badges, schedules); may wrap on phones. */
  leadExtra: 'table-lead-extra',
  /** Text that fits one desktop line inside `leadBox`. */
  leadText: 'min-w-0 max-w-full truncate',
  /** Stacked layout for narrow text tables; pair with `data-label` on cells. */
  stack: 'table-stack',
} as const;
