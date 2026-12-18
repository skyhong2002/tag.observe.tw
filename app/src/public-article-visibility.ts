/** IDs that stay in storage while their public article routes return 404. */
export function parseHiddenArticleIds(value: unknown): Set<number> {
  if (typeof value !== 'string') return new Set();
  const ids = new Set<number>();
  for (const token of value.split(/[\s,]+/)) {
    if (!/^[1-9]\d{0,15}$/.test(token)) continue;
    const id = Number(token);
    if (Number.isSafeInteger(id)) ids.add(id);
  }
  return ids;
}

/** Return a hidden article ID for a direct API route, if one is present. */
export function hiddenArticleId(pathname: string, hidden: ReadonlySet<number>): number | null {
  const match = /^\/api\/v1\/articles\/([1-9]\d{0,15})(?:\/|$)/.exec(pathname);
  if (!match) return null;
  const id = Number(match[1]);
  return Number.isSafeInteger(id) && hidden.has(id) ? id : null;
}
