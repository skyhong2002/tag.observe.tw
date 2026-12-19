// Offline, fixed examples. Labels live only in this harness, never in inputs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { matchEvidence } from '../web/src/lib/evidence-match.mts';
import { evidenceWindow } from '../web/src/lib/evidence-window.mts';

const dev = process.argv.includes('--development');
const file = dev ? 'development.json' : 'reference.json';
const cases = JSON.parse(readFileSync(new URL('../docs/event-evidence/' + file, import.meta.url), 'utf8'));
const results = [];
// Optional full-context runs use archived public inputs, never live traffic.
// Score only pre-labelled pairs, even when thousands of other pairs appear.
const snapshot = process.argv.indexOf('--snapshot');
const bounded = process.argv.includes('--window');
function day(iso) {
  return new Date(Date.parse(iso) + 8 * 3600e3).toISOString().slice(0, 10);
}
function archived(thread, selected) {
  const read = (name) => JSON.parse(readFileSync(join(process.argv[snapshot + 1], name), 'utf8'));
  const { byOutlet } = read('c' + thread);
  const sample = evidenceWindow(byOutlet);
  const articles = bounded ? sample.articles : byOutlet.flatMap((o) => o.articles.map((a) => ({ ...a, outlet: o.title })));
  const dates = bounded ? sample.dates : [...new Set(selected.map((t) => day(t.hourAt)))];
  const topics = new Map();
  for (const date of dates) {
    let total = 1;
    for (let offset = 0; offset < Math.min(total, 500); offset += 200) {
      const { data } = read('day' + date.slice(-2) + '-' + offset);
      assert.equal(data.offset, offset);
      total = data.total;
      for (const row of data.rows) {
        assert.equal(day(row.time), date);
        const id = row.sourceId + ':' + row.topicIndex;
        topics.set(id, { id, title: row.event, hourAt: row.time, source: '', videos: [] });
      }
    }
  }
  return { articles, topics: [...topics.values()] };
}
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
  const input = snapshot < 0 ? { articles: news, topics } : archived(fixture.thread, topics);
  const included = new Set(input.articles.map((a) => a.id));
  const seen = new Set(input.topics.map((t) => t.id));
  if (snapshot >= 0) console.log('context', fixture.thread, input.articles.length, input.topics.length);
  const pairs = new Set();
  for (const group of matchEvidence(input.articles, input.topics).groups) {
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
        inWindow: included.has(id) && seen.has(topic),
        keyword: included.has(id) && seen.has(topic) && overlap >= 2 && Math.abs(Date.parse(at) - Date.parse(when)) <= 86400000,
        match: pairs.has(key),
      });
    }
  }
}
assert.equal(results.length, dev ? 96 : 132);
console.log('Outside input window', results.filter((r) => !r.inWindow).length);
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
