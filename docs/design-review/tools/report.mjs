// Summarize only known IDs and sizes so partial and resumed captures are comparable.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { STATES } from './states.mjs';

const out = process.argv[2];
const rows = [];
const absent = [];
for (const state of STATES) {
  const sizes = state.og ? ['card'] : state.mobileOnly ? ['mobile'] : ['desktop', 'mobile'];
  for (const size of sizes) {
    const name = state.id + '_' + size;
    const base = join(out, name);
    if (!existsSync(base + '.json') || !existsSync(base + '.png')) {
      absent.push(name);
      continue;
    }
    const log = JSON.parse(readFileSync(base + '.json', 'utf8'));
    const resource = log.consoleErrors.filter((s) => s.startsWith('Failed to load resource'));
    rows.push({
      id: state.id,
      review: state.review ? '★' : '',
      size,
      status: log.status ?? 'pending',
      overflowPx: log.overflow ? Math.max(0, log.overflow.scrollWidth - log.overflow.clientWidth) : 0,
      smallTargets: log.smallTargets?.length ?? 0,
      tableColumns: log.tableColumns?.length ?? 0,
      overlaps: log.overlaps?.length ?? 0,
      consoleErrors: log.consoleErrors.length,
      failedLoads: resource.length,
      pageErrors: log.pageErrors.length,
      actionErrors: log.actionErrors.length,
      httpFailures: log.failed.length,
      fixtureErrors: log.fixtureErrors.length,
      missing: log.missing.length,
      nonLoopback: log.nonLoopback.length,
    });
  }
}
if (!rows.length) throw Error('No captures found');
const columns = Object.keys(rows[0]);
const csv = [columns, ...rows.map((row) => columns.map((k) => row[k]))].map((row) => row.join(',')).join('\n') + '\n';
writeFileSync(join(out, 'audit.csv'), csv);
const lines = [];
const heading =
  rows.length + ' shots of ' + new Set(rows.map((r) => r.id)).size + ' states, ' + rows.filter((r) => r.review).length + ' review shots';
lines.push(
  '# Capture audit',
  '',
  heading,
  '',
  'Counts in parentheses are per size. Failed loads include intentionally broken illustrations and HTTP error scenarios. The per-shot JSON contains the underlying diagnostics.',
  '',
);
for (const field of columns.slice(4)) {
  const bad = rows.filter((r) => r[field]);
  lines.push('## ' + field + ' (' + bad.length + ' shots, ' + bad.reduce((n, r) => n + r[field], 0) + ' total)', '');
  for (const size of ['desktop', 'mobile', 'card']) {
    const ids = bad.filter((r) => r.size === size).map((r) => r.id + ' (' + r[field] + ')');
    if (ids.length) lines.push('**' + size + '** ' + ids.join(', '), '');
  }
}
if (absent.length) lines.push('## Not captured', '', absent.join(', '), '');
writeFileSync(join(out, 'audit.md'), lines.join('\n'));
console.log(heading);
console.table(
  Object.fromEntries(
    columns.slice(4).map((k) => [k, { shots: rows.filter((r) => r[k]).length, count: rows.reduce((n, r) => n + r[k], 0) }]),
  ),
);
if (rows.some((r) => r.nonLoopback)) throw Error('External network connection observed');
