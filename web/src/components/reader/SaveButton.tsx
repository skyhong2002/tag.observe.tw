'use client';

import { removeSave, type SaveKind, saves, setSave } from '@/lib/reader';
import ReaderToggle from './ReaderToggle';

// 收藏 an article or event to come back to at /my/saved/, where notes are added.
export default function SaveButton({ kind, id, className }: { kind: SaveKind; id: number; className?: string }) {
  const list = saves.useLoad();
  return (
    <ReaderToggle
      id={`save:${kind}:${id}`}
      list={list}
      isOn={(value) => Boolean(value?.some((s) => s.kind === kind && s.id === id))}
      change={(on) => (on ? setSave(kind, id, true) : removeSave({ kind, id }))}
      verb="收藏"
      off={{ icon: <Mark filled={false} />, label: '收藏', title: '收藏後可在「我的收藏」找到，並加上註記' }}
      on={{ icon: <Mark filled />, label: '已收藏', title: '取消收藏' }}
      loginTitle="登入後收藏"
      className={className}
    />
  );
}

const Mark = ({ filled }: { filled: boolean }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 16 16"
    width="13"
    height="13"
    fill={filled ? 'currentColor' : 'none'}
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinejoin="round"
  >
    <path d="M4 2.5h8v11L8 10.5l-4 3z" />
  </svg>
);
