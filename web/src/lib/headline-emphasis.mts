import { type GroupHeadlinePart, mediaHeadlineParts } from './headline-group.mts';
import { phraseChunks } from './phrases.mts';

const boilerplate = /^(快新聞|快訊|即時|最新|獨家|更新|新聞|報導)/u;
const generic = /^(本人|表示|指出|認為|回應|看待|政策|全文曝光|最新消息|最新回應|引發關注|引發討論|引起關注|引起討論|現場畫面|完整報導)$/u;

/** Sparse emphasis, not a claim about stance: only short, outlet-distinctive
 * phrases. Keep at most two spans and at most a quarter of each headline marked.
 * Use the same comparison pool for featured and expanded versions of a report.
 */
export function distinctiveHeadlineParts(articles: ReadonlyArray<{ title: string; media: string }>): GroupHeadlinePart[][] {
  return mediaHeadlineParts(articles).map((parts, index) => {
    // Strip editorial prefixes from eligibility, while preserving every source character.
    const runs = parts.flatMap((part) => {
      if (!part.different) return [part];
      const prefix = part.text.match(boilerplate)?.[0];
      return prefix
        ? [
            { text: prefix, different: false },
            { text: part.text.slice(prefix.length), different: true },
          ].filter((p) => p.text)
        : [part];
    });
    const budget = Math.min(14, Math.floor([...articles[index].title].length * 0.25));
    const candidates = runs
      .map((part, at) => ({ part, at, length: [...part.text].length }))
      .filter(({ part, length }) => part.different && length >= 4 && length <= 12 && !generic.test(part.text))
      .sort((a, b) => b.length - a.length || a.at - b.at);
    let used = 0;
    const selected = new Set<number>();
    for (const candidate of candidates) {
      if (selected.size === 2) break;
      if (used + candidate.length > budget) continue;
      selected.add(candidate.at);
      used += candidate.length;
    }
    return runs.map((part, at) => ({ text: part.text, different: selected.has(at) }));
  });
}

const letters = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
/** Punctuation at either end of a marked run stays unmarked. */
const EDGES = /^([^\p{L}\p{N}]*)([\s\S]*?)([^\p{L}\p{N}]*)$/u;
const LONGEST = 10;

/**
 * Two headlines of one story: in each, at most two whole-word phrases the other does not have, and
 * about a third of the headline at most (four characters in a short one). Marking every difference would underline most of both.
 */
export function distinctivePairParts(
  left: string,
  right: string,
  words: readonly string[] = [],
): [GroupHeadlinePart[], GroupHeadlinePart[]] {
  const side = (own: string, other: string): GroupHeadlinePart[] => {
    const elsewhere = letters(other);
    const chunks = phraseChunks(own, words).map((text) => {
      const plain = letters(text);
      return { text, plain, only: plain.length > 1 && !boilerplate.test(plain) && !elsewhere.includes(plain) };
    });
    const runs: Array<{ from: number; to: number; size: number }> = [];
    chunks.forEach((c, at) => {
      if (!c.only) return;
      const last = runs.at(-1);
      // A pause between two words ends the phrase.
      const goesOn = last?.to === at - 1 && /[\p{L}\p{N}]$/u.test(chunks[at - 1].text) && /^[\p{L}\p{N}]/u.test(c.text);
      if (last && goesOn) {
        last.to = at;
        last.size += c.plain.length;
      } else runs.push({ from: at, to: at, size: c.plain.length });
    });
    // A long stretch keeps its opening words, and never ends inside a list of figures (6死27傷).
    for (const run of runs)
      while (
        run.to > run.from &&
        (run.size > LONGEST || (/^\d/.test(chunks[run.to + 1]?.plain ?? '') && /\d/.test(chunks[run.to].plain)))
      ) {
        run.size -= chunks[run.to].plain.length;
        run.to--;
      }
    const budget = Math.max(4, Math.floor(letters(own).length / 3));
    const marked = new Set<number>();
    let used = 0;
    let picked = 0;
    // Two characters rarely say anything on their own (網見, 真的有).
    const telling = runs.filter((run) => run.size > 2);
    for (const run of (telling.length ? telling : runs).sort((a, b) => b.size - a.size || a.from - b.from)) {
      if (picked === 2) break;
      if (used + run.size > budget) continue;
      picked++;
      used += run.size;
      for (let i = run.from; i <= run.to; i++) marked.add(i);
    }
    const out: GroupHeadlinePart[] = [];
    const add = (text: string, different: boolean) => {
      if (!text) return;
      const last = out.at(-1);
      if (last?.different === different) last.text += text;
      else out.push({ text, different });
    };
    chunks.forEach((c, at) => {
      const [, before, core, after] = (marked.has(at) && c.text.match(EDGES)) || ['', c.text, '', ''];
      add(before, false);
      add(core, true);
      add(after, false);
    });
    return out;
  };
  return [side(left, right), side(right, left)];
}
