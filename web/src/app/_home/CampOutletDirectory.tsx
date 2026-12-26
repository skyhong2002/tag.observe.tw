import { campOutlets, mediaStats } from '@/lib/demo';
import CampOutletList from './CampOutletList';
import { CampOutletRecovery } from './PanelRecovery';

/** Stream the directory separately so its API cannot hold up the homepage. */
export default async function CampOutletDirectory() {
  // Some outlet is always listed, so no rows means the read failed.
  const rows = await mediaStats();
  return rows.length ? <CampOutletList groups={campOutlets(rows)} /> : <CampOutletRecovery />;
}
