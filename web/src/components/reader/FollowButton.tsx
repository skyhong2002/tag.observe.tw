'use client';

import { FOLLOW_NOUN, type FollowKind, follows, setFollow } from '@/lib/reader';
import ReaderToggle from './ReaderToggle';

// 追蹤 a tag, outlet, journalist or event; followed items make up 我的動態 (/my/).
export default function FollowButton({ kind, target, className }: { kind: FollowKind; target: string; className?: string }) {
  return (
    <ReaderToggle
      id={`follow:${kind}:${target}`}
      list={follows.useLoad()}
      isOn={(list) => Boolean(list?.some((f) => f.kind === kind && f.target === target))}
      change={(on) => setFollow({ kind, target }, on)}
      verb="追蹤"
      off={{ icon: <Plus />, label: '追蹤', title: '追蹤後會出現在「我的動態」' }}
      on={{ icon: <Check />, label: '已追蹤', title: `取消追蹤這個${FOLLOW_NOUN[kind]}` }}
      loginTitle={`登入後追蹤這個${FOLLOW_NOUN[kind]}`}
      className={className}
    />
  );
}

const Plus = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 16 16"
    width="13"
    height="13"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
  >
    <path d="M8 3v10M3 8h10" />
  </svg>
);
const Check = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 16 16"
    width="13"
    height="13"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M3 8.5l3 3 7-7" />
  </svg>
);
