import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { api } from '../../api/endpoints';
import { qk } from '../../api/queryKeys';

export function HealthIndicator() {
  const { data, isError, isLoading } = useQuery({ queryKey: qk.health, queryFn: api.health, refetchInterval: 15000, retry: 0 });
  const ok = data?.status === 'ok' && data.db === 'ok';
  const label = isLoading ? 'Connecting…' : isError ? 'API offline' : ok ? `API v${data?.version}` : 'API degraded';
  return (
    <div className="flex items-center gap-1.5 text-xs text-slate-500" title={isError ? 'Backend unreachable' : `db: ${data?.db ?? '?'}`} data-testid="health-indicator">
      <span className={clsx('h-2 w-2 rounded-full', isLoading ? 'bg-slate-300' : ok ? 'bg-emerald-500' : 'bg-red-500')} aria-hidden="true" />
      <span className="hidden sm:inline">{label}</span>
    </div>
  );
}
