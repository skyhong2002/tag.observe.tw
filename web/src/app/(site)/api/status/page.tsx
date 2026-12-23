import { connection } from 'next/server';
import LoadFailure from '@/components/LoadFailure';
import PathBreaks from '@/components/PathBreaks';
import SectionTabs from '@/components/SectionTabs';
import { API_ORIGIN } from '@/lib/api';
import { pageMetadata } from '@/lib/seo.mts';
import { table } from '@/lib/table-styles';
import { taipeiTime } from '@/lib/taipei-time';

export const metadata = pageMetadata('/api/status/', 'API 狀態', '查看公開 API 和封存資料服務的可用狀態及各端點用途。');

interface ApiStatus {
  status: 'ok' | 'degraded';
  description: string;
  services: Array<{ name: string; status: 'ok' | 'unavailable'; description: string }>;
  endpoints: Array<{ path: string; method: string; description: string }>;
}

async function loadStatus(): Promise<ApiStatus | null> {
  try {
    const response = await fetch(`${API_ORIGIN}/api/status`, {
      headers: { accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(6000),
    });
    return response.ok ? ((await response.json()) as ApiStatus) : null;
  } catch {
    return null;
  }
}

const plainName = (name: string) => (name.toLowerCase() === 'nearline' ? '封存資料的查詢與取回' : name === 'API' ? '公開 API' : name);
const cellClass = 'border-b border-zinc-200 px-2 py-1.5 align-top dark:border-zinc-800';
const pillClass = 'rounded-full border border-zinc-300 px-3 py-1 hover:border-brand-400 dark:border-zinc-700';

export default async function ApiStatusPage() {
  await connection();
  const data = await loadStatus();
  // The API answers with the state right now and no time of its own.
  const checkedAt = new Date().toISOString();
  const down = data?.services.filter((s) => s.status !== 'ok') ?? [];
  const up = data?.services.filter((s) => s.status === 'ok') ?? [];
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">API 狀態</h1>
      <SectionTabs here="/api/status/" />
      <header className="space-y-2">
        <div className="flex flex-wrap gap-2 pt-1 text-sm">
          <a href="/api/v1/openapi.json" className={pillClass}>
            OpenAPI 3.1 規格
          </a>
          <a href="/api/status/" className={pillClass}>
            重新整理狀態
          </a>
        </div>
      </header>

      {data ? (
        <>
          <section aria-labelledby="availability" className="space-y-3">
            <h2 id="availability" className="text-lg font-semibold">
              服務狀態
            </h2>
            <p className="leading-7">
              <strong className={data.status === 'ok' ? '' : 'text-amber-800 dark:text-amber-300'}>
                {down.length ? `${down.map((s) => plainName(s.name)).join('、')}目前無法使用` : '所有服務都正常'}
              </strong>
              {down.length > 0 && up.length > 0 && `；${up.map((s) => plainName(s.name)).join('、')}正常，不受影響`}。
              {down.length > 0 && '用到這項服務的請求會失敗，稍後再試即可，不需要更改程式。'}
            </p>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              檢查時間 {taipeiTime(checkedAt, true)}，開啟這一頁時當場檢查。本站沒有記錄從何時開始，重新整理可再查一次。
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {data.services.map((service) => (
                <div key={service.name} className="rounded-xl border border-zinc-300 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold">
                      {service.name.toLowerCase() === 'nearline' ? '封存資料查詢與取回（Nearline）' : plainName(service.name)}
                    </h3>
                    <span
                      className={
                        service.status === 'ok'
                          ? 'rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-300'
                          : 'rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-900/50 dark:text-amber-300'
                      }
                    >
                      {service.status === 'ok' ? '正常' : '無法使用'}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                    {service.description.replaceAll(/nearline/gi, '封存資料查詢與取回服務')}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section aria-labelledby="endpoints" className="space-y-3">
            <h2 id="endpoints" className="text-lg font-semibold">
              端點用途 <span className="text-sm font-normal text-zinc-600 dark:text-zinc-400">{data.endpoints.length} 個</span>
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {data.description.replaceAll(/nearline/gi, '封存資料查詢與取回服務')}
            </p>
            <table className={`w-full text-left text-sm ${table.stack} table-stack-tight`}>
              <thead className="text-xs text-zinc-600 dark:text-zinc-400">
                <tr>
                  <th className={cellClass}>方法</th>
                  <th className={cellClass}>端點</th>
                  <th className={cellClass}>用途</th>
                </tr>
              </thead>
              <tbody>
                {data.endpoints.map((endpoint) => (
                  <tr key={`${endpoint.method}:${endpoint.path}`}>
                    <td className={`${cellClass} font-mono text-xs`} data-label="方法">
                      {endpoint.method}
                    </td>
                    <td className={`${cellClass} font-mono break-words`} data-label="端點">
                      {/* inline-block keeps wrapped lines beside the stacked 端點 label on phones */}
                      <span className="inline-block max-w-full align-top">
                        <PathBreaks path={endpoint.path} />
                      </span>
                    </td>
                    <td className={cellClass} data-label="用途">
                      {endpoint.description}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      ) : (
        <LoadFailure
          noindex
          title="暫時無法確認 API 狀態"
          detail="狀態端點沒有回應，API 本身可能也受影響。可以重試一次，或先看文件。"
          back={{ href: '/api/', label: '看 API 文件' }}
        />
      )}
    </div>
  );
}
