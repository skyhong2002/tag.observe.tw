import pino from 'pino';
import { busyTags, processTag } from '../app/src/avatars/run.ts';
import { createDb } from '../app/src/db/client.ts';

// Sketch avatars for person tags (docs/tag-avatars.md).
//   node --env-file=.env tools/tag-avatars.ts 賴清德 苗博雅      # these tags
//   node --env-file=.env tools/tag-avatars.ts --top 100          # tags on the news ranking this week, not checked in 30 days
//   node --env-file=.env tools/tag-avatars.ts 吳宗憲 --qid Q124293468  # this namesake, kept on later runs
// --force also re-runs tags an admin chose or hid, and recently checked ones.
const log = pino({ level: 'info' });
const args = process.argv.slice(2);
const force = args.includes('--force');
const topAt = args.indexOf('--top');
const qidAt = args.indexOf('--qid');
const qid = qidAt >= 0 ? args[qidAt + 1] : undefined;
if (qidAt >= 0 && !/^Q\d+$/.test(qid ?? '')) throw Error('--qid needs a Wikidata item id, e.g. Q124293468');
const { db, close } = createDb();
try {
  const tags =
    topAt >= 0
      ? await busyTags(db, { limit: Number(args[topAt + 1]) || 100, force })
      : args.filter((a, i) => !a.startsWith('--') && i !== qidAt + 1 && !(topAt >= 0 && i === topAt + 1));
  if (qid && (topAt >= 0 || tags.length !== 1)) throw Error('--qid applies to exactly one tag');
  const tally: Record<string, number> = {};
  for (const tag of tags) {
    try {
      const r = await processTag(db, tag, { force, qid, log: (o, m) => log.debug(o, m) });
      tally[r.status] = (tally[r.status] ?? 0) + 1;
      if (r.status !== 'none') log.info(r, 'tag avatar');
    } catch (err) {
      tally.error = (tally.error ?? 0) + 1;
      log.warn({ tag, err: String(err) }, 'tag avatar failed');
    }
  }
  console.log(JSON.stringify({ tags: tags.length, ...tally }));
} finally {
  await close();
}
