// Where a Chinese headline may wrap: between words, never inside a name, never
// between a number and its unit. Used by components/Phrases.tsx.

export interface TextRange {
  start: number;
  end: number;
}

const HAN = /^\p{Script=Han}+$/u;
const ENDS_HAN = /\p{Script=Han}$/u;
const OPENING = /^[「『（(《〈【“‘[]$/u;
const NUMBER = /^[\d０-９]/u;
/** 6, 1.8, 400萬: what comes next is its unit. */
const COUNTING = /[\d０-９][\d.,]*[百千萬億兆]?$/u;
/** Longest run of Han characters glued together from single-character pieces. */
const RUN = 5;
/** Everyday news words the browsers' dictionaries cut into single characters. */
const COMMON = ['川普', '馬斯克', '輝達', '台股', '台積電', '營收', '暴增', '首發聲', '筆電', '法說會', '賴清德', '蔣萬安', '婚外情'];

const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh-Hant', { granularity: 'word' }) : null;
const length = (text: string) => [...text].length;

type Piece = { text: string; word: boolean; known: boolean };

function pieces(text: string, words: readonly string[]): Piece[] {
  const known = [...new Set([...words, ...COMMON])].filter((w) => length(w) > 1 && text.includes(w)).sort((a, b) => b.length - a.length);
  if (!segmenter) return [{ text, word: true, known: true }];
  if (!known.length) return plain(text);
  const split = new RegExp(`(${known.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`);
  return text.split(split).flatMap((part, i) => (!part ? [] : i % 2 ? [{ text: part, word: true, known: true }] : plain(part)));
}
const plain = (text: string): Piece[] =>
  [...(segmenter as Intl.Segmenter).segment(text)].map((s) => ({ text: s.segment, word: !!s.isWordLike, known: false }));

/** The text cut into pieces that may not be split inside; joined, they are the text again. */
export function phraseChunks(text: string, words: readonly string[] = []): string[] {
  const chunks: Array<{ text: string; known: boolean; closed: boolean }> = [];
  let carry = '';
  for (const piece of pieces(text, words)) {
    if (OPENING.test(piece.text)) {
      carry += piece.text;
      continue;
    }
    const last = chunks.at(-1);
    const next = carry + piece.text;
    const opened = carry !== '';
    carry = '';
    // Punctuation and spaces close the piece before them, so no line starts with one.
    if (last && !opened && !piece.word) {
      last.text += next;
      last.closed = true;
      continue;
    }
    const single = length(piece.text) === 1 && HAN.test(piece.text);
    const joins =
      last &&
      !opened &&
      !last.closed &&
      // 6 + 年, 400萬 + 美元
      ((COUNTING.test(last.text) && HAN.test(piece.text) && length(piece.text) <= 2 && !piece.known) ||
        // A character left alone belongs to what follows it: 馬 + 斯克, 近 + 9
        (length(last.text) === 1 && HAN.test(last.text) && (HAN.test(piece.text) || NUMBER.test(piece.text)) && !piece.known) ||
        // The dictionary splits names it does not know into characters: 陳 + 克 + 羿
        (single && !last.known && ENDS_HAN.test(last.text) && length(last.text) < RUN));
    if (joins) last.text += next;
    else chunks.push({ text: next, known: piece.known, closed: false });
  }
  if (carry) chunks.push({ text: carry, known: false, closed: true });
  // One character may not be a line of its own at the end.
  const end = chunks.at(-1);
  if (chunks.length > 1 && end && length(end.text) === 1) {
    chunks.pop();
    (chunks.at(-1) as (typeof chunks)[number]).text += end.text;
  }
  return chunks.map((c) => c.text);
}

/** Every place `needle` occurs in `text`, ignoring case. */
export function matchRanges(text: string, needle: string): TextRange[] {
  const out: TextRange[] = [];
  if (!needle) return out;
  const hay = text.toLocaleLowerCase();
  const find = needle.toLocaleLowerCase();
  // Lower-casing can change the length of a few letters; ranges would then point at the wrong text.
  if (hay.length !== text.length) return out;
  for (let i = hay.indexOf(find); i >= 0; i = hay.indexOf(find, i + find.length)) out.push({ start: i, end: i + find.length });
  return out;
}

/** The marked runs of a headline already cut into parts (lib/headline-compare.mts). */
export function partRanges(parts: ReadonlyArray<{ text: string; different: boolean }>): TextRange[] {
  let at = 0;
  return parts.flatMap((p) => {
    const start = at;
    at += p.text.length;
    return p.different ? [{ start, end: at }] : [];
  });
}
