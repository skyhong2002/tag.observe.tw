'use client';

import Link from 'next/link';
import { fetchHomeTopics } from '@/lib/home-topics.mts';
import RecoveryNotice from './RecoveryNotice';
import TopicPanel from './TopicPanel';
import { useRecovery } from './useRecovery';

/** A failed ISR snapshot should recover through the public API without a full-page reload. */
export default function HomeTopicsRecovery() {
  const recovery = useRecovery((signal) => fetchHomeTopics(signal), { first: 1000 });
  if (recovery.data) return <TopicPanel topics={recovery.data} />;
  return (
    <RecoveryNotice what="議題" state={recovery}>
      <Link prefetch={false} href="/topic/">
        查看議題表
      </Link>
    </RecoveryNotice>
  );
}
