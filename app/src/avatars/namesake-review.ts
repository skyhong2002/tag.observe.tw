import { and, desc, eq, gte, lte } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { articles, articleTags, tagPeople } from '../db/schema.ts';
import { namesakeCandidates, PINNED } from './wikidata.ts';

const synonyms = new Map([
  ['中國國民黨', ['國民黨', '藍營']],
  ['民主進步黨', ['民進黨', '綠營']],
  ['立法委員', ['立委']],
]);

// Keep the evidence visible to the reviewer. A shared term is not a vote
// for either person. Never mix the end of a headline with the next summary.
export function nearbyTerms(tag: string, text: string, terms: string[]) {
  const hits = new Set<string>();
  if (!tag) return [];
  for (let at = text.indexOf(tag); at !== -1; at = text.indexOf(tag, at + tag.length)) {
    const left = [...text.slice(0, at)].slice(-15).join('');
    const right = [...text.slice(at + tag.length)].slice(0, 15).join('');
    for (const term of terms) if (left.includes(term) || right.includes(term)) hits.add(term);
  }
  return [...hits];
}

export async function reviewNamesakes(db: Db, tag: string, lookup = namesakeCandidates, now = new Date()) {
  const [row] = await db
    .select({ id: tagPeople.wikidataId, status: tagPeople.status, note: tagPeople.note })
    .from(tagPeople)
    .where(eq(tagPeople.tag, tag));
  if (!row?.id || row.status === 'nonhuman') return { tag, skipped: 'no person' };
  if (row.note?.match(PINNED)) return { tag, skipped: 'pinned', current: row.id };
  const candidates = await lookup(tag);
  const news = await db
    .select({ id: articles.id, title: articles.title, summary: articles.summary })
    .from(articleTags)
    .innerJoin(articles, eq(articles.id, articleTags.articleId))
    .where(
      and(
        eq(articleTags.tag, tag),
        gte(articleTags.publishedAt, new Date(now.getTime() - 30 * 86400_000)),
        lte(articleTags.publishedAt, now),
      ),
    )
    .orderBy(desc(articleTags.publishedAt), desc(articleTags.articleId))
    .limit(200);
  const evidence = candidates.map(({ qid, description, terms }) => {
    const words = [...new Set(terms.flatMap((t) => [t, ...(synonyms.get(t) ?? [])]))];
    const matches = news.flatMap(({ id, title, summary }) => {
      const titleHits = nearbyTerms(tag, title, words);
      const summaryHits = nearbyTerms(tag, summary ?? '', words);
      return titleHits.length || summaryHits.length ? [{ id, title, titleHits, summaryHits }] : [];
    });
    return { qid, description, matchedArticles: matches.length, examples: matches.slice(0, 3) };
  });
  return { tag, current: row.id, photoStatus: row.status, sampled: news.length, candidates: evidence };
}
