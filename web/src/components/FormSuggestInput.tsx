'use client';

import { useRouter } from 'next/navigation';
import { type Ref, useCallback, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import MediaIcon from '@/components/MediaIcon';
import SuggestInput, { type Suggestion } from '@/components/SuggestInput';
import { SUGGEST_DELAY_MS, suggestJson } from '@/lib/suggest-request';

// SuggestInput for plain GET forms rendered by server components, which cannot
// hand a suggest function across the client boundary. `source` names where the
// suggestions come from; picking one fills the box and submits the form (unless
// submitOnPick is off), or
// opens the item's own page when it has one (a topic, a keyword with go).

export type SuggestItem = {
  value: string /** Sent instead of the printed value when this one is picked. */;
  code?: string;
  label?: string;
  hint?: string;
  media?: string;
  href?: string;
};
export type SuggestSource =
  /** Keywords from /api/v1/tags/suggest (articles in 14 days); `local` (e.g. this outlet's own terms) are listed first. */
  | { kind: 'tags'; local?: string[]; go?: boolean }
  /** Outlets cited in the seven-day similarity graph. */
  | { kind: 'sources' }
  /** Byline names of every kind from /api/v1/bylines. */
  | { kind: 'credits'; hours?: number }
  /** 議題／專題 titles from /api/v1/topics; picking opens the topic. */
  | { kind: 'topics'; topicKind: 'topic' | 'feature' }
  | { kind: 'list'; items: SuggestItem[] };

const tagHref = (tag: string) => `/tag/${encodeURIComponent(tag)}/`;
const includes = (text: string, typed: string) => text.toLocaleLowerCase().includes(typed.toLocaleLowerCase());

/** Keyword matches with their 14-day article counts, for client components. */
export async function fetchTagSuggestions(typed: string) {
  const data = await suggestJson<{ tags: Array<{ tag: string; articles: number }> }>(
    `/api/v1/tags/suggest?${new URLSearchParams({ q: typed })}`,
  );
  return data.tags ?? [];
}

async function suggestionsFor(source: SuggestSource, typed: string): Promise<SuggestItem[]> {
  // The seven-day graph is large. Fetch it only on demand and share the
  // request between keystrokes. The article form works without suggestions.
  if (source.kind === 'sources') {
    const data = await suggestJson<{ nodes: Array<{ id: string; name: string; incoming: number }> }>(
      '/api/v1/similarity?hours=168&threshold=0.65',
    );
    return (
      data.nodes
        // A source cited only under a free-text name has no code, and /api/v1/articles?source= takes codes only.
        .filter((n) => n.incoming > 0 && /^[a-z0-9_-]+$/i.test(n.id) && (includes(n.name, typed) || includes(n.id, typed)))
        .sort((a, b) => b.incoming - a.incoming || a.name.localeCompare(b.name, 'zh-Hant'))
        .map((n) => ({ value: n.name, code: n.id, media: n.id, hint: `被 ${n.incoming.toLocaleString('zh-TW')} 篇寫明` }))
    );
  }
  if (source.kind === 'list')
    return source.items.filter((item) => includes(item.value, typed) || (item.label !== undefined && includes(item.label, typed)));
  if (source.kind === 'tags') {
    const local = (source.local ?? []).filter((tag) => includes(tag, typed));
    const remote = local.length >= 8 ? [] : await fetchTagSuggestions(typed);
    const counts = new Map(remote.map((row) => [row.tag, row.articles]));
    const seen = new Set(local);
    return [...local, ...[...counts.keys()].filter((tag) => !seen.has(tag))].map((tag) => ({
      value: tag,
      hint: seen.has(tag) ? '此媒體常用' : `${(counts.get(tag) ?? 0).toLocaleString('zh-TW')} 篇`,
      href: source.go ? tagHref(tag) : undefined,
    }));
  }
  if (source.kind === 'credits') {
    const data = await suggestJson<{ bylines: Array<{ name: string; articles: number; outlets: Array<{ media: string; name: string }> }> }>(
      `/api/v1/bylines?${new URLSearchParams({ q: typed, hours: String(source.hours ?? 168) })}`,
    );
    return (data.bylines ?? []).map((entry) => ({
      value: entry.name,
      media: entry.outlets[0]?.media,
      hint: `${entry.outlets[0]?.name ?? ''} ${entry.articles.toLocaleString('zh-TW')} 篇`,
    }));
  }
  const data = await suggestJson<{
    topics: Array<{ id: string; title: string | null; media: string; mediaTitle: string; kind?: string }>;
  }>(`/api/v1/topics?${new URLSearchParams({ kind: source.topicKind, q: typed })}`);
  return (data.topics ?? []).flatMap((topic) =>
    topic.title
      ? [
          {
            value: topic.title,
            media: topic.media,
            hint: topic.mediaTitle,
            href: `/${source.topicKind}/${encodeURIComponent(topic.media)}/${encodeURIComponent(topic.id)}/`,
          },
        ]
      : [],
  );
}

export default function FormSuggestInput({
  source,
  defaultValue = '',
  inputRef,
  onEscape,
  submitOnPick = true,
  wrapperClassName,
  name,
  ...input
}: {
  source: SuggestSource;
  /** false in multi-field forms: picking only fills the box. */
  submitOnPick?: boolean;
  showOnEmpty?: boolean;
  name: string;
  defaultValue?: string;
  inputRef?: Ref<HTMLInputElement>;
  onEscape?: () => void;
  id?: string;
  type?: 'search' | 'text';
  placeholder?: string;
  maxLength?: number;
  required?: boolean;
  className?: string;
  wrapperClassName?: string;
  'aria-label'?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}) {
  const router = useRouter();
  const [text, setText] = useState(defaultValue);
  // What was picked, while the box still says so: two outlets can share a name, a code cannot.
  const [picked, setPicked] = useState<SuggestItem | null>(null);
  const code = picked && picked.value === text ? picked.code : undefined;
  const own = useRef<HTMLInputElement>(null);
  const remote = source.kind !== 'list';
  // Server components rebuild `source` on every render; key the callback on its contents.
  const sourceKey = JSON.stringify(source);
  const suggest = useCallback(
    async (typed: string): Promise<Suggestion[]> => {
      const found = await suggestionsFor(JSON.parse(sourceKey) as SuggestSource, typed);
      return found.map((item) => ({
        key: item.href ?? item.code ?? item.value,
        value: item.value,
        code: item.code,
        href: item.href,
        label: item.label ?? item.value,
        hint: item.hint,
        icon: item.media ? <MediaIcon media={item.media} size={14} /> : undefined,
      }));
    },
    [sourceKey],
  );
  return (
    <>
      {code && <input type="hidden" name={name} value={code} />}
      <SuggestInput
        {...input}
        name={code ? undefined : name}
        ref={(node) => {
          own.current = node;
          if (typeof inputRef === 'function') inputRef(node);
          else if (inputRef) inputRef.current = node;
        }}
        value={text}
        onValueChange={(value) => {
          setPicked(null);
          setText(value);
        }}
        suggest={suggest}
        delay={remote ? SUGGEST_DELAY_MS : 0}
        wrapperClassName={wrapperClassName}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onEscape?.();
        }}
        onPick={(choice) => {
          if (choice.href) return router.push(choice.href);
          const item = { value: choice.value ?? choice.label, code: choice.code };
          flushSync(() => {
            setText(item.value);
            setPicked(item);
          });
          if (submitOnPick) own.current?.form?.requestSubmit();
        }}
      />
    </>
  );
}
