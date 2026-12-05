import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/endpoints';
import { qk } from '../api/queryKeys';
import type { NetworkSummary } from '../api/types';
import { PageHeader } from '../components/layout/AppShell';
import { Card, EmptyState, ErrorState, LoadingState, ModeBadge, ModelBasedBadge, Table } from '../components/ui';
import { useDatasets } from '../features/datasets/hooks';
import { NetworkView } from '../features/network/NetworkView';
import { fmtDate } from '../lib/format';
import { useMode } from '../store/uiStore';

export function NetworksPage() {
  const mode = useMode();
  const navigate = useNavigate();
  const q = useQuery({ queryKey: qk.networks(mode), queryFn: () => api.listNetworks(mode) });
  return (
    <div className="space-y-5">
      <PageHeader title="Networks" description={`Transport networks (${mode}). Networks are created by generating or importing a dataset.`} />
      <Card padded={false}>
        {q.isLoading ? (
          <LoadingState />
        ) : q.isError ? (
          <div className="p-4">
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          </div>
        ) : !q.data?.items.length ? (
          <div className="p-4">
            <EmptyState title="No networks" description="Generate or import a dataset to create a network." />
          </div>
        ) : (
          <Table<NetworkSummary>
            rows={q.data.items}
            rowKey={(n) => n.id}
            onRowClick={(n) => navigate(`/networks/${n.id}`)}
            caption="Networks"
            columns={[
              { key: 'id', header: 'ID', render: (n) => <span className="text-slate-500">#{n.id}</span> },
              { key: 'name', header: 'Name', render: (n) => <span className="font-medium">{n.name}</span> },
              { key: 'mode', header: 'Mode', render: (n) => <ModeBadge mode={n.mode} /> },
              { key: 'nodes', header: 'Nodes', align: 'right', render: (n) => n.n_nodes },
              { key: 'links', header: 'Links', align: 'right', render: (n) => n.n_links },
              { key: 'ds', header: 'Datasets', align: 'right', render: (n) => n.n_datasets },
              { key: 'c', header: 'Created', render: (n) => <span className="text-xs text-slate-500">{fmtDate(n.created_at)}</span> },
            ]}
          />
        )}
      </Card>
    </div>
  );
}

export function NetworkPage() {
  const { id } = useParams();
  const nid = Number(id);
  const net = useQuery({ queryKey: qk.network(nid), queryFn: () => api.getNetwork(nid), enabled: Number.isFinite(nid) });
  const ds = useDatasets(net.data?.mode);
  const related = (ds.data?.items ?? []).filter((d) => d.network_id === nid);
  if (net.isLoading) return <LoadingState />;
  if (net.isError || !net.data) return <ErrorState error={net.error} onRetry={() => net.refetch()} />;
  const n = net.data;
  return (
    <div className="space-y-5">
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            {n.name} <ModeBadge mode={n.mode} />
          </span>
        }
        description={`${n.n_nodes} nodes · ${n.n_links} links${n.description ? ` · ${n.description}` : ''}`}
        actions={<ModelBasedBadge label="Risk scores are model-based (synthetic) indicators" />}
      />
      <Card title="Network graph" subtitle="Node colour = security risk · link colour = safety risk · dashed = single track. Scroll to zoom, drag to pan.">
        <NetworkView networkId={nid} height={520} />
      </Card>
      <Card title="Datasets on this network">
        {related.length ? (
          <ul className="flex flex-wrap gap-2">
            {related.map((d) => (
              <li key={d.id}>
                <Link to={`/datasets/${d.id}`} className="inline-flex rounded-md border border-slate-200 px-3 py-1.5 text-sm hover:bg-slate-50">
                  #{d.id} {d.name} <span className="ml-2 text-slate-500">{d.n_vehicles} vehicles</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">No datasets reference this network.</p>
        )}
      </Card>
    </div>
  );
}
