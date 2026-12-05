import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../../api/endpoints';
import { qk } from '../../api/queryKeys';
import { ErrorState, LoadingState } from '../../components/ui';
import { ElementInspector } from './ElementInspector';
import { NetworkGraph, type GraphSelection } from './NetworkGraph';

/** Graph + inspector side-by-side, used by Network page and workspaces. */
export function NetworkView({ networkId, height = 460 }: { networkId: number; height?: number }) {
  const g = useQuery({ queryKey: qk.networkGraph(networkId), queryFn: () => api.getGraph(networkId) });
  const [sel, setSel] = useState<GraphSelection>(null);
  if (g.isLoading) return <LoadingState label="Loading network…" />;
  if (g.isError || !g.data) return <ErrorState error={g.error} onRetry={() => g.refetch()} />;
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
      <NetworkGraph graph={g.data} height={height} onSelect={setSel} />
      <aside className="rounded-md border border-slate-200 bg-slate-50/60 p-3" aria-label="Element inspector">
        <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Inspector</div>
        <ElementInspector selection={sel} />
      </aside>
    </div>
  );
}
