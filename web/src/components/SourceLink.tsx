function displayUrl(url: string): string {
  try {
    // Decode readable text while preserving encoded URL delimiters like %2F and %3F.
    return decodeURI(url);
  } catch {
    // Some publishers provide malformed escapes; keep those links readable as-is.
    return url;
  }
}

// Prefer breaks after slashes. A single path component wider than the
// viewport can still wrap without truncating the URL or changing copied text.
function printableUrl(url: string) {
  const text = displayUrl(url);
  if (text.length <= 28) return text;
  const pieces = [];
  let start = 0;
  for (const slash of text.matchAll(/(?<!\/)\/(?!\/)/g)) {
    const end = slash.index + 1;
    if (end < text.length) {
      pieces.push(text.slice(start, end), <wbr key={end} />);
      start = end;
    }
  }
  pieces.push(text.slice(start));
  return pieces;
}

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
        <span className="min-w-0 whitespace-normal [word-break:keep-all] [overflow-wrap:anywhere] leading-5">{printableUrl(url)}</span>
      ) : (
        !iconOnly && label
      )}
      <svg
        className="shrink-0"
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
    </a>
  );
}
