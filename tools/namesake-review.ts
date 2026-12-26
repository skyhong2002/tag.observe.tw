// Read-only. Supply individual public tags, never a production write job.
import { reviewNamesakes } from '../app/src/avatars/namesake-review.ts';
import { createDb } from '../app/src/db/client.ts';

const tags = [...new Set(process.argv.slice(2).map((t) => t.trim()))];
if (!tags.length || tags.length > 10 || tags.some((t) => !t || t.length > 60 || t.startsWith('-')))
  throw Error('Supply 1–10 public tags to review');
const { db, close } = createDb();
try {
  for (const tag of tags) {
    try {
      console.log(JSON.stringify(await reviewNamesakes(db, tag)));
    } catch {
      console.log(JSON.stringify({ tag, error: 'review failed' }));
      process.exitCode = 1;
    }
  }
} finally {
  await close();
}
