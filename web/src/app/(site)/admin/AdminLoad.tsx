'use client';

import ErrorState from '@/components/ErrorState';
import type { RequestError } from '@/lib/request';
import { note } from './AdminGate';

/** In place of something an admin page could not read yet: still loading, or why not and a retry. */
export default function AdminLoad({ what, error, retry }: { what: string; error?: RequestError | null; retry: () => unknown }) {
  if (!error)
    return (
      <p role="status" className={note}>
        載入中…
      </p>
    );
  // The card above already says the session ended (AdminGate).
  if (error.status === 401) return null;
  return (
    <div className="mt-4 max-w-2xl">
      <ErrorState inline title={`${what}暫時無法載入`} error={error} retry={retry} />
    </div>
  );
}
