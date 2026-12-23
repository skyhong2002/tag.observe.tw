'use client';

import { type FormEvent, useEffect, useRef, useState } from 'react';
import { filterChipClass } from '@/components/FilterChips';
import { primaryAction, secondaryAction } from '@/lib/action-styles';
import { useLoad } from '@/lib/use-load';
import AdminGate, { adminFetch, note } from '../AdminGate';
import AdminLoad from '../AdminLoad';
import { BatchBar, BatchCheck, useBatch } from '../batch';

// Tag groups (docs/tag-groups.md): look a tag up and tick its groups, or
// open a group and confirm or reject what the rules filed there, rename it,
// nest it under another group, reorder or delete it. A tag can sit in any
// number of groups. Rejected rows stay rejected through later automatic runs.

type Status = 'review' | 'auto' | 'confirmed' | 'rejected';
type Group = { id: number; label: string; kind: 'group' | 'topic'; parentId: number | null; counts: Partial<Record<Status, number>> };
type Member = {
  tag: string;
  groupId: number;
  source: string;
  status: Status;
  score: number | null;
  note: string | null;
  reviewedBy: string | null;
};
type GroupPage = { groupId: number; status: Status; offset: number; next: number | null; members: Member[] };
type TagPage = {
  tag: string;
  members: Member[];
  wikidata: {
    wikidataId: string | null;
    label: string | null;
    description: string | null;
    types: { id: string; label: string }[] | null;
  } | null;
};

const TABS: [Status, string][] = [
  ['review', '待確認'],
  ['auto', '自動'],
  ['confirmed', '已確認'],
  ['rejected', '已排除'],
];
const SOURCE: Record<string, string> = {
  legacy: '舊站',
  admin: '手動',
  person: '人物資料',
  wikidata: 'Wikidata',
  section: '版別',
  ai: 'AI 建議',
};
const shown = (s: Status | undefined) => s === 'auto' || s === 'confirmed';

/** One kind's groups depth-first, each with its depth, so subgroups follow their parent. */
function treeOrder(groups: Group[], kind: Group['kind']) {
  const ofKind = groups.filter((g) => g.kind === kind);
  const ids = new Set(ofKind.map((g) => g.id));
  const out: { group: Group; depth: number }[] = [];
  const walk = (parentId: number | null, depth: number) => {
    for (const g of ofKind.filter((x) => (parentId === null ? x.parentId === null || !ids.has(x.parentId) : x.parentId === parentId))) {
      out.push({ group: g, depth });
      walk(g.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}
const pillOff = secondaryAction;

const input = 'min-h-9 rounded-md border border-zinc-300 bg-white px-2 text-sm dark:border-zinc-700 dark:bg-zinc-900';

export default function TagGroupEditor({ initialTag = '' }: { initialTag?: string }) {
  return (
    <AdminGate next={`/admin/tags/?${new URLSearchParams({ tag: initialTag })}`}>
      <details className="mt-3 text-sm text-zinc-600 dark:text-zinc-400">
        <summary className="inline-flex cursor-pointer items-center text-brand-700 dark:text-brand-400">分類怎麼來、會影響什麼</summary>
        <p className="mt-1 max-w-4xl leading-6">
          分類適用於人物、機構、地點、事件與概念，一個標籤可以同時屬於多個分類。分類可再放入上層分類；相關角色與背景也會用於「看寫法」的統計。自動判斷的來源有舊站標記、人物的
          Wikidata 資料（國籍、現任職位、政黨）、Wikidata 項目類型與各媒體的版別。「待確認」的不會公開；排除後，之後自動重跑也不會再加回來。
        </p>
      </details>
      <Editor initialTag={initialTag} />
    </AdminGate>
  );
}

function Editor({ initialTag }: { initialTag: string }) {
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const list = useLoad('groups', () => adminFetch<{ groups: Group[] }>('/auth/admin/tag-groups').then((r) => r.groups));
  const groups = list.data ?? null;
  const loadGroups = () => void list.reload();
  /** Why the last change was not made. */
  const [error, setError] = useState('');
  const tag = initialTag;
  const [groupId, setGroupId] = useState<number | null>(null);
  const decide = async (group: number, name: string, status: 'confirmed' | 'rejected') => {
    if (saving.current) return false;
    saving.current = true;
    setBusy(true);
    try {
      await adminFetch(`/auth/admin/tag-groups/${group}/tags/${encodeURIComponent(name)}`, { method: 'PUT', body: { status } });
      setError('');
      loadGroups();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  return (
    <fieldset disabled={busy} aria-label="分類管理" className="min-w-0">
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-400">
          沒有更改成功。{error}
        </p>
      )}
      <TagLookup groups={groups} tag={tag} decide={decide} />
      {(!groups || list.error) && <AdminLoad what={groups ? '最新的群組清單' : '群組清單'} error={list.error} retry={list.reload} />}
      {groups && (
        <section className="mt-8">
          <h2 className="text-lg font-semibold">群組</h2>
          {(['group', 'topic'] as const).map((kind) => (
            <div key={kind} className="mt-3 flex flex-wrap gap-1">
              {treeOrder(groups, kind).map(({ group: g, depth }) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGroupId(g.id === groupId ? null : g.id)}
                  className={filterChipClass(g.id === groupId)}
                >
                  {depth > 0 && <span className="mr-0.5 opacity-60">{'↳'.repeat(depth)}</span>}
                  {g.label}
                  <span className="ml-1 tabular-nums opacity-70">{(g.counts.auto ?? 0) + (g.counts.confirmed ?? 0)}</span>
                  {!!g.counts.review && (
                    <span className="ml-1 rounded bg-amber-100 px-1 text-xs tabular-nums text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                      {g.counts.review}
                    </span>
                  )}
                </button>
              ))}
            </div>
          ))}
          <NewGroup onAdded={loadGroups} onError={setError} />
          {groupId !== null && groups.some((g) => g.id === groupId) && (
            <GroupSettings
              key={`settings-${groupId}`}
              group={groups.find((g) => g.id === groupId) as Group}
              groups={groups}
              onChanged={loadGroups}
              onDeleted={() => {
                setGroupId(null);
                loadGroups();
              }}
              onError={setError}
            />
          )}
          {groupId !== null && groups.some((g) => g.id === groupId) && (
            <GroupMembers
              key={groupId}
              group={groups.find((g) => g.id === groupId) as Group}
              decide={decide}
              onChanged={loadGroups}
              openTag={(t) => {
                window.location.assign(`/admin/tags/?tag=${encodeURIComponent(t)}`);
              }}
            />
          )}
        </section>
      )}
    </fieldset>
  );
}

type Decide = (group: number, tag: string, status: 'confirmed' | 'rejected') => Promise<boolean>;

function TagLookup({ groups, tag, decide }: { groups: Group[] | null; tag: string; decide: Decide }) {
  const [draft, setDraft] = useState(tag);
  const {
    data: page,
    error,
    reload,
  } = useLoad(tag, async () => (tag ? adminFetch<TagPage>(`/auth/admin/tag-groups/tags/${encodeURIComponent(tag)}`) : null));
  useEffect(() => setDraft(tag), [tag]);
  const byGroup = new Map(page?.members.map((m) => [m.groupId, m]));
  const toggle = async (g: Group) => {
    if (await decide(g.id, tag, shown(byGroup.get(g.id)?.status) ? 'rejected' : 'confirmed')) await reload();
  };
  const types = page?.wikidata?.types?.map((t) => t.label).join('、');
  return (
    <section className="mt-6">
      <h2 className="text-lg font-semibold">查標籤</h2>
      <form action="/admin/tags/" className="mt-2 flex flex-wrap gap-2">
        <input
          name="tag"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={60}
          required
          aria-label="標籤名稱"
          placeholder="例如 台積電、台北市、川普"
          className={`${input} w-56`}
        />
        <button type="submit" className={primaryAction}>
          查詢
        </button>
      </form>
      {tag && (!page || error) && <AdminLoad what={`「${tag}」的分類`} error={error} retry={reload} />}
      {page && groups && (
        <div className="mt-3">
          <p className="text-sm">
            <a href={`/tag/${encodeURIComponent(page.tag)}/`} className="font-medium underline">
              {page.tag}
            </a>
            {page.wikidata?.wikidataId && (
              <a
                href={`https://www.wikidata.org/wiki/${page.wikidata.wikidataId}`}
                className="ml-2 text-xs text-zinc-500 dark:text-zinc-400 underline"
                rel="noopener noreferrer"
                target="_blank"
              >
                {page.wikidata.wikidataId}
              </a>
            )}
            {types && <span className="ml-2 text-zinc-600 dark:text-zinc-400">{types}</span>}
          </p>
          <p className={note}>
            點選分類加入或移出，可複選；橘框是待確認，刪除線是已排除。{' '}
            <a className="underline" href={`/admin/tags/?${new URLSearchParams({ view: 'relations', tag })}`}>
              檢視文章關係
            </a>
          </p>
          {(['group', 'topic'] as const).map((kind) => (
            <div key={kind} className="mt-2 flex flex-wrap gap-1">
              {groups
                .filter((g) => g.kind === kind)
                .map((g) => {
                  const m = byGroup.get(g.id);
                  const on = shown(m?.status);
                  return (
                    <button
                      key={g.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle(g)}
                      title={
                        m
                          ? `${SOURCE[m.source] ?? m.source}${m.note ? `：${m.note}` : ''}${m.reviewedBy ? `（${m.reviewedBy}）` : ''}`
                          : undefined
                      }
                      className={`${filterChipClass(on)} ${m?.status === 'review' ? 'border-2 border-amber-500' : ''} ${m?.status === 'rejected' ? 'line-through opacity-60' : ''}`}
                    >
                      {g.label}
                    </button>
                  );
                })}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function GroupMembers({
  group,
  decide,
  openTag,
  onChanged,
}: {
  group: Group;
  decide: Decide;
  openTag: (tag: string) => void;
  onChanged: () => void;
}) {
  const [status, setStatus] = useState<Status>(group.counts.review ? 'review' : 'auto');
  const [offset, setOffset] = useState(0);
  const [adding, setAdding] = useState('');
  const query = `/auth/admin/tag-groups/${group.id}?status=${status}&offset=${offset}`;
  const { data: page, error, reload } = useLoad(query, () => adminFetch<GroupPage>(query));
  const batch = useBatch(
    (page?.members ?? []).map((m) => ({ id: m.tag, name: m.tag })),
    query,
  );
  const decideAll = (to: 'confirmed' | 'rejected') =>
    batch.run(
      ({ name }) =>
        adminFetch(`/auth/admin/tag-groups/${group.id}/tags/${encodeURIComponent(name)}`, { method: 'PUT', body: { status: to } }),
      () => {
        onChanged();
        return reload();
      },
    );
  const act = async (tag: string, to: 'confirmed' | 'rejected') => {
    if (await decide(group.id, tag, to)) await reload();
  };
  const add = async (e: FormEvent) => {
    e.preventDefault();
    const tag = adding.trim();
    if (tag && (await decide(group.id, tag, 'confirmed'))) {
      setAdding('');
      await reload();
    }
  };
  return (
    <div className="mt-6">
      <h3 className="font-semibold">{group.label}</h3>
      <form onSubmit={add} className="mt-2 flex gap-2">
        <input
          value={adding}
          onChange={(e) => setAdding(e.target.value)}
          maxLength={60}
          placeholder="加入標籤"
          className={`${input} w-56`}
        />
        <button type="submit" className={primaryAction}>
          加入
        </button>
      </form>
      <div className="mt-3 flex flex-wrap gap-1">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setStatus(key);
              setOffset(0);
            }}
            className={filterChipClass(key === status)}
          >
            {label}
            <span className="ml-1 tabular-nums opacity-70">{group.counts[key] ?? 0}</span>
          </button>
        ))}
      </div>
      {page && error && <AdminLoad what="最新的標籤" error={error} retry={reload} />}
      {!page ? (
        <AdminLoad what="這個群組的標籤" error={error} retry={reload} />
      ) : !page.members.length ? (
        <p className={note}>這個群組沒有「{TABS.find(([key]) => key === status)?.[1]}」的標籤，可以切到其他狀態看。</p>
      ) : (
        <>
          <BatchBar batch={batch}>
            {status !== 'confirmed' && (
              <button type="button" onClick={() => decideAll('confirmed')} className={pillOff}>
                {status === 'rejected' ? '加回選取的' : '確認選取的'}
              </button>
            )}
            {status !== 'rejected' && (
              <button type="button" onClick={() => decideAll('rejected')} className={pillOff}>
                排除選取的
              </button>
            )}
          </BatchBar>
          {/* The decision sits right after the name it is about; where it came from follows. */}
          <ul className="mt-1 divide-y divide-zinc-200 text-sm dark:divide-zinc-800">
            {page.members.map((m) => (
              <li
                key={m.tag}
                className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 py-1.5 lg:grid-cols-[auto_minmax(0,16rem)_auto_minmax(0,1fr)]"
              >
                <BatchCheck batch={batch} id={m.tag} name={m.tag} />
                <button type="button" onClick={() => openTag(m.tag)} className="min-w-0 text-left font-medium underline wrap-anywhere">
                  {m.tag}
                </button>
                <span className="flex gap-1">
                  {m.status !== 'confirmed' && (
                    <button type="button" onClick={() => act(m.tag, 'confirmed')} className={`${pillOff} hover:border-brand-600`}>
                      {m.status === 'rejected' ? '加回' : '確認'}
                    </button>
                  )}
                  {m.status !== 'rejected' && (
                    <button type="button" onClick={() => act(m.tag, 'rejected')} className={`${pillOff} hover:border-red-600`}>
                      排除
                    </button>
                  )}
                </span>
                <span className="text-xs text-zinc-600 max-lg:col-span-2 max-lg:col-start-2 dark:text-zinc-400">
                  {[SOURCE[m.source] ?? m.source, m.note, m.reviewedBy && `${m.reviewedBy} 審核`].filter(Boolean).join(' · ')}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {page && (page.offset > 0 || page.next !== null) && (
        <div className="mt-4 flex gap-2 text-sm">
          <button
            type="button"
            disabled={page.offset === 0}
            onClick={() => setOffset(Math.max(0, page.offset - 100))}
            className={`${pillOff} disabled:opacity-40`}
          >
            上一頁
          </button>
          <button
            type="button"
            disabled={page.next === null}
            onClick={() => page.next !== null && setOffset(page.next)}
            className={`${pillOff} disabled:opacity-40`}
          >
            下一頁
          </button>
        </div>
      )}
    </div>
  );
}

function NewGroup({ onAdded, onError }: { onAdded: () => void; onError: (message: string) => void }) {
  const [label, setLabel] = useState('');
  const [kind, setKind] = useState<'group' | 'topic'>('group');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    try {
      await adminFetch('/auth/admin/tag-groups', { method: 'POST', body: { label: label.trim(), kind } });
      setLabel('');
      onAdded();
    } catch (err) {
      onError((err as Error).message);
    }
  };
  return (
    <form onSubmit={submit} className="mt-4 flex flex-wrap gap-2">
      <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={32} placeholder="新群組名稱" className={`${input} w-40`} />
      <select value={kind} onChange={(e) => setKind(e.target.value as 'group' | 'topic')} className={input}>
        <option value="group">類型／角色分類</option>
        <option value="topic">主題分類</option>
      </select>
      <button type="submit" className={primaryAction}>
        新增群組
      </button>
    </form>
  );
}

/** Rename, nest, reorder or delete the open group. */
function GroupSettings({
  group,
  groups,
  onChanged,
  onDeleted,
  onError,
}: {
  group: Group;
  groups: Group[];
  onChanged: () => void;
  onDeleted: () => void;
  onError: (message: string) => void;
}) {
  const [label, setLabel] = useState(group.label);
  const run = async (action: () => Promise<unknown>, after = onChanged) => {
    try {
      await action();
      onError('');
      after();
    } catch (e) {
      onError((e as Error).message);
    }
  };
  const order = treeOrder(groups, group.kind).map((x) => x.group);
  // Siblings: same parent, in the current order.
  const siblings = order.filter((g) => g.parentId === group.parentId);
  const at = siblings.findIndex((g) => g.id === group.id);
  const move = (step: -1 | 1) => {
    const other = siblings[at + step];
    if (!other) return;
    const ids = groups.filter((g) => g.kind === group.kind).map((g) => g.id);
    const a = ids.indexOf(group.id);
    const b = ids.indexOf(other.id);
    [ids[a], ids[b]] = [ids[b], ids[a]];
    run(() => adminFetch('/auth/admin/tag-groups/order', { method: 'PUT', body: { ids } }));
  };
  // Not itself or anything below it.
  const below = new Set([group.id]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const g of groups) if (g.parentId !== null && below.has(g.parentId) && !below.has(g.id)) grew = !!below.add(g.id);
  }
  const parents = order.filter((g) => !below.has(g.id));
  const patch = (body: object) => run(() => adminFetch(`/auth/admin/tag-groups/${group.id}`, { method: 'PATCH', body }));
  const remove = () => {
    const n = (group.counts.auto ?? 0) + (group.counts.confirmed ?? 0) + (group.counts.review ?? 0) + (group.counts.rejected ?? 0);
    if (!window.confirm(`刪除「${group.label}」？群組裡的 ${n} 筆標籤紀錄會一起移除，子群組會往上移一層。`)) return;
    run(() => adminFetch(`/auth/admin/tag-groups/${group.id}`, { method: 'DELETE' }), onDeleted);
  };
  return (
    <div className="mt-6 flex flex-wrap items-center gap-2 rounded-lg border border-zinc-200 p-3 text-sm dark:border-zinc-800">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (label.trim() && label.trim() !== group.label) patch({ label: label.trim() });
        }}
        className="flex gap-2"
      >
        <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={32} aria-label="群組名稱" className={`${input} w-40`} />
        <button type="submit" className={primaryAction}>
          改名
        </button>
      </form>
      <label className="flex items-center gap-1">
        上層
        <select
          value={group.parentId ?? ''}
          onChange={(e) => patch({ parentId: e.target.value === '' ? null : Number(e.target.value) })}
          className={input}
        >
          <option value="">（無，最上層）</option>
          {parents.map((g) => (
            <option key={g.id} value={g.id}>
              {g.label}
            </option>
          ))}
        </select>
      </label>
      <button type="button" disabled={at <= 0} onClick={() => move(-1)} className={`${pillOff} disabled:opacity-40`} aria-label="往前移">
        ←
      </button>
      <button
        type="button"
        disabled={at < 0 || at >= siblings.length - 1}
        onClick={() => move(1)}
        className={`${pillOff} disabled:opacity-40`}
        aria-label="往後移"
      >
        →
      </button>
      <a href={`/group/${group.id}/`} className="underline">
        公開頁
      </a>
      <button type="button" onClick={remove} className={`${pillOff} ml-auto hover:border-red-600`}>
        刪除群組
      </button>
    </div>
  );
}
