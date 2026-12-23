'use client';

import Link from 'next/link';
import { campOutlets, type MediaStatRow } from '@/lib/camp-outlets.mts';
import { campGaps, fetchHomeEvents } from '@/lib/home-events.mts';
import { fetchHomeGraph } from '@/lib/home-graph.mts';
import { fetchHomeJournalists } from '@/lib/home-journalists.mts';
import CampGaps from './CampGaps';
import CampOutletList from './CampOutletList';
import GraphPanel from './GraphPanel';
import JournalistPanel from './JournalistPanel';
import RecoveryNotice from './RecoveryNotice';
import { useRecovery } from './useRecovery';

// Home panels the server render could not fill, drawn from the public API
// once it answers. EventRecovery and HomeTopicsRecovery are the larger ones.

export function JournalistRecovery() {
  const recovery = useRecovery((signal) => fetchHomeJournalists(signal));
  if (recovery.data) return <JournalistPanel brief={recovery.data} />;
  return <RecoveryNotice what="記者資料" state={recovery} />;
}

export function GraphRecovery() {
  const recovery = useRecovery((signal) => fetchHomeGraph(signal), { auto: false });
  if (recovery.data) return <GraphPanel graph={recovery.data} />;
  return <RecoveryNotice what="媒體關係" state={recovery} />;
}

export function GapsRecovery() {
  const recovery = useRecovery(() => fetchHomeEvents().then((events) => campGaps(events)));
  if (recovery.data) return <CampGaps gaps={recovery.data} daily={false} />;
  return (
    <RecoveryNotice what="藍綠溫差" state={recovery}>
      <Link prefetch={false} href="/event/">
        前往事件表
      </Link>
    </RecoveryNotice>
  );
}

export function CampOutletRecovery() {
  const recovery = useRecovery(async (signal) => {
    const response = await fetch('/api/v1/media-stats', { signal });
    if (!response.ok) throw new Error(`Home outlets: ${response.status}`);
    return campOutlets(((await response.json()) as { media: MediaStatRow[] }).media);
  });
  if (recovery.data) return <CampOutletList groups={recovery.data} />;
  return <RecoveryNotice what="媒體清單" state={recovery} />;
}
