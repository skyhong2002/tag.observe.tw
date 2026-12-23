import type { MediaInfo } from './api';
import { mediaNames } from './media-names.mts';

const key = (text: string) => text.normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, '');

/**
 * The outlet a reader means by 「中央社」, 「中央通訊社」 or the code `cna`: an
 * exact code, name or alias first, then a name only one outlet contains.
 * A well-formed code nobody knows still goes through, so old links keep working.
 */
export function resolveSource(typed: string, media: MediaInfo): { media: string; name: string } | null {
  const wanted = key(typed);
  if (!wanted) return null;
  const outlets = [...new Set([...Object.keys(media), ...Object.keys(mediaNames)])].map((id) => ({
    media: id,
    name: media[id]?.title ?? mediaNames[id]?.name ?? id,
    names: [media[id]?.title, mediaNames[id]?.name, ...(mediaNames[id]?.aliases ?? [])].flatMap((n) => (n ? [key(n)] : [])),
  }));
  const code = outlets.find((o) => key(o.media) === wanted);
  const exact = code ?? outlets.find((o) => o.names.includes(wanted));
  if (exact) return { media: exact.media, name: exact.name };
  const partial = outlets.filter((o) => o.names.some((n) => n.includes(wanted)));
  if (partial.length === 1) return { media: partial[0].media, name: partial[0].name };
  return /^[a-z0-9_-]{1,64}$/i.test(typed) ? { media: typed, name: typed } : null;
}
