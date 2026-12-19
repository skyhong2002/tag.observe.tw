// Offline, fixed examples. Labels live only in this harness, never in inputs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { matchEvidence } from '../web/src/lib/evidence-match.mts';

const dev = process.argv.includes('--development');
const file = dev ? 'development.json' : 'reference.json';
const cases = JSON.parse(readFileSync(new URL('../docs/event-evidence/' + file, import.meta.url), 'utf8'));
const results = [];
function keywords(title) {
  const text = title.normalize('NFKC').replaceAll('臺', '台').toLowerCase();
  return new Set(Array.from(text.matchAll(/(?=([\p{Script=Han}a-z0-9]{2}))/gu), (m) => m[1]));
}
for (const fixture of cases) {
  const news = fixture.articles.map(([, id, publishedAt, title]) => ({
    id,
    title,
    publishedAt,
    url: 'https://tag.observe.tw/article/' + id + '/',
    outlet: '',
  }));
  const topics = fixture.topics.map(([, id, hourAt, title, video]) => ({
    id,
    hourAt,
    title,
    videos: [{ url: 'https://www.youtube.com/watch?v=' + video }],
    source: '',
  }));
  const pairs = new Set();
  for (const group of matchEvidence(news, topics).groups) {
    for (const match of group.matches) {
      for (const id of match.articleIds) pairs.add(id + '/' + match.topic.id);
    }
  }
  for (const [label, id, at, title] of fixture.articles) {
    for (const [other, topic, when, event] of fixture.topics) {
      const overlap = keywords(title).intersection(keywords(event)).size;
      const key = id + '/' + topic;
      results.push({
        thread: fixture.thread,
        key,
        expected: label === other,
        keyword: overlap >= 2 && Math.abs(Date.parse(at) - Date.parse(when)) <= 86400000,
        match: pairs.has(key),
      });
    }
  }
}
assert.equal(results.length, dev ? 96 : 132);
for (const algorithm of ['keyword', 'match']) {
  const counts = { tp: 0, fp: 0, tn: 0, fn: 0 };
  for (const row of results) {
    const result = row[algorithm] ? (row.expected ? 'tp' : 'fp') : row.expected ? 'fn' : 'tn';
    counts[result]++;
    if (result === 'fp' || result === 'fn') console.log(algorithm, result, row.thread, row.key);
  }
  const { tp, fp, tn, fn } = counts;
  console.log(algorithm, { ...counts, rejected: tn + fn, precision: tp / (tp + fp), recall: tp / (tp + fn) });
}
