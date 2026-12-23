import type { Metadata } from 'next';
import SectionTabs from '@/components/SectionTabs';
import { primaryAction } from '@/lib/action-styles';
import AdminGate from '../AdminGate';

export const metadata: Metadata = { title: '資料庫 · 管理後台', robots: { index: false } };

// Adminer itself lives behind the gateway at /admin/db/ (app/src/admin/db-console.ts),
// signed in as the admin's own MariaDB account; this tab only explains and links.
export default function AdminDatabasePage() {
  return (
    <div className="space-y-5">
      <SectionTabs here="/admin/database/" />
      <div className="task-panel space-y-5">
        <header>
          <h1 className="text-2xl font-semibold tracking-tight">資料庫</h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            開啟 Adminer 後，系統會以你的資料庫帳號登入。只有具備資料庫帳號的管理員能查詢或修改資料。
          </p>
        </header>
        <p className="rounded-lg bg-zinc-100 p-3 text-sm dark:bg-zinc-800">每一筆查詢都會寫入 MariaDB 稽核紀錄。</p>
        <AdminGate next="/admin/database/">
          <a href="/admin/db/" className={primaryAction}>
            開啟資料庫
          </a>
        </AdminGate>
      </div>
    </div>
  );
}
