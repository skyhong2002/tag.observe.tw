import { Fragment } from 'react';
import { phraseChunks, type TextRange } from '@/lib/phrases.mts';

// Chinese headlines wrap between any two characters, so a list can split
// 首發聲 or 6年 across lines. <Phrases> marks a break opportunity (<wbr>) only
// between words and keeps the rest together with word-break: keep-all;
// overflow-wrap: anywhere still breaks a run that is wider than the line.
// Browsers ship different word dictionaries, so do not render this from a
// client component that is also server-rendered: hydration could disagree.
// Client code that only renders after its own fetch is fine.

export default function Phrases({
  text,
  words,
  marks = [],
  markClass = '',
  markAs = 'span',
}: {
  text: string;
  /** Names the dictionary may not know, usually the article's own tags: never split inside one. */
  words?: readonly string[];
  /** Parts of the text to mark: a search match, the words only one side uses. */
  marks?: readonly TextRange[];
  markClass?: string;
  /** `mark` for a search match, which screen readers may announce. */
  markAs?: 'mark' | 'span';
}) {
  let at = 0;
  return (
    <span className="[overflow-wrap:anywhere] [word-break:keep-all]">
      {phraseChunks(text, words).map((chunk) => {
        const start = at;
        at += chunk.length;
        return (
          <Fragment key={start}>
            {start > 0 && <wbr />}
            {marks.length ? marked(chunk, start, marks, markClass, markAs) : chunk}
          </Fragment>
        );
      })}
    </span>
  );
}

function marked(chunk: string, start: number, marks: readonly TextRange[], className: string, As: 'mark' | 'span') {
  const end = start + chunk.length;
  const out: React.ReactNode[] = [];
  let at = start;
  for (const m of marks) {
    const from = Math.max(m.start, at);
    const to = Math.min(m.end, end);
    if (from >= to) continue;
    if (from > at) out.push(chunk.slice(at - start, from - start));
    out.push(
      <As key={from} className={className}>
        {chunk.slice(from - start, to - start)}
      </As>,
    );
    at = to;
  }
  if (at < end) out.push(chunk.slice(at - start));
  return out;
}
