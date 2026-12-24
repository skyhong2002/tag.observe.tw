import { Fragment } from 'react';

function displayUrl(url: string): string {
  try {
    // Decode readable text while preserving encoded URL delimiters like %2F and %3F.
    return decodeURI(url);
  } catch {
    // Some publishers provide malformed escapes; keep those links readable as-is.
    return url;
  }
}

/** The address cut where it may wrap: after a slash, or before a dot, hyphen, underscore or query part.
 *  A single part wider than the line can still wrap, without truncating the URL or changing copied text. */
export const urlPieces = (text: string) => text.split(/(?<=\/)(?!\/)|(?=[.?&=#_-])(?<!^)/).filter(Boolean);

/** The characters the mark never leaves. */
const HOLD = 6;
/** How much of the last part stays on one line with the mark: all of a short one, else its last six characters.
 *  Chinese characters are twice as wide, so half as many of them fill a phone's line. */
export function tailLength(last: string) {
  let width = 0;
  for (const char of last) width += char > '\u2e7f' ? 2 : 1;
  return width > 24 ? HOLD : last.length;
}

const Icon = ({ className = 'shrink-0' }: { className?: string }) => (
  <svg
    className={className}
    width="13"
    height="13"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    aria-hidden="true"
  >
    <path d="M14 4h6v6M20 4 10 14M10 4H4v16h16v-6" />
  </svg>
);

export default function SourceLink({
  url,
  label = '原站',
  className = '',
  iconOnly = false,
  showUrl = false,
}: {
  url: string | null;
  label?: string;
  className?: string;
  iconOnly?: boolean;
  showUrl?: boolean;
}) {
  if (!url || !/^https?:\/\//i.test(url)) return null;
  const pieces = urlPieces(displayUrl(url));
  const last = pieces.at(-1) ?? '';
  const tail = tailLength(last);
  let at = 0;
  return (
    <a
      href={url}
      data-analytics="open_original"
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${label}${showUrl ? ' ' + displayUrl(url) : ''}（另開視窗）`}
      className={`source-link inline-flex max-w-full ${showUrl ? 'min-h-5' : 'min-h-8'} items-center gap-1 whitespace-nowrap ${/(^| )text-(xs|sm|\[)/.test(className) ? '' : 'text-[13px]'} text-zinc-600 hover:underline underline-offset-2 hover:text-brand-700 dark:text-zinc-400 dark:hover:text-brand-400 ${className}`}
    >
      {showUrl ? (
        <span className="min-w-0 whitespace-normal [word-break:keep-all] [overflow-wrap:anywhere] leading-5">
          {pieces.map((piece, i) => {
            const key = at;
            at += piece.length;
            if (i === pieces.length - 1) return null;
            return (
              <Fragment key={key}>
                {key > 0 && <wbr />}
                {piece}
              </Fragment>
            );
          })}
          {pieces.length > 1 && <wbr />}
          {last.slice(0, -tail)}
          {/* The mark holds on to the end of the address, so it is never alone on a line. */}
          {/* Whole where the column has room for it; in a narrower one it wraps too, never past the edge. */}
          <span className="inline-block max-w-full">
            {last.slice(-tail, -HOLD)}
            <span className="whitespace-nowrap">
              {last.slice(-Math.min(HOLD, tail))}
              <Icon className="ml-1 inline align-[-0.125rem]" />
            </span>
          </span>
        </span>
      ) : (
        <>
          {!iconOnly && label}
          <Icon />
        </>
      )}
    </a>
  );
}
