import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/endpoints';
import { qk } from '../../api/queryKeys';
import { Badge, Button, ErrorState, InlineError, LinkButton, LoadingState, ModeBadge, Tabs } from '../../components/ui';
import { Icon } from '../../components/ui/Icon';
import { fmtDate, fmtHMS } from '../../lib/format';
import { useDataset } from './hooks';
import { VehiclesTable } from './VehiclesTable';

export function DatasetDetail({ id, onDeleted }: { id: number; onDeleted?: () => void }) {
  const qc = useQueryClient();
  const [tab, setTab] = useState('vehicles');
  const ds = useDataset(id, 'vehicles');
  const validation = useQuery({ queryKey: qk.datasetValidation(id), queryFn: () => api.validateDataset(id), enabled: tab === 'validation' });
  const del = useMutation({
    mutationFn: () => api.deleteDataset(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['datasets'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      onDeleted?.();
    },
  });
  if (ds.isLoading) return <LoadingState />;
  if (ds.isError || !ds.data) return <ErrorState error={ds.error} onRetry={() => ds.refetch()} />;
  const d = ds.data;
  return (
    <div className="space-y-4" data-testid="dataset-detail">
      <div className="flex flex-wrap items-center gap-2">
        <ModeBadge mode={d.mode} />
        <Badge>{d.source}</Badge>
        {d.synthetic && <Badge tone="amber">synthetic</Badge>}
        <span className="text-xs text-slate-500">created {fmtDate(d.created_at)}</span>
      </div>
      {d.description && <p className="text-sm text-slate-600">{d.description}</p>}
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-xs text-slate-500">Vehicles</dt>
          <dd className="font-semibold">{d.n_vehicles}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Horizon</dt>
          <dd className="font-mono font-semibold">{fmtHMS(d.horizon_s)}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Runs</dt>
          <dd className="font-semibold">{d.n_runs}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Vehicle types</dt>
          <dd className="font-semibold">{d.vehicle_types?.map((t) => t.code).join(', ')}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap gap-2">
        <Link to={`/networks/${d.network_id}`} className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50">
          <Icon name="network" /> View network
        </Link>
        <Link to={`/optimize?dataset=${d.id}`} className="inline-flex items-center gap-1.5 rounded-md bg-brand-500 px-3 py-1.5 text-sm font-medium text-white shadow-sm hover:bg-brand-600">
          <Icon name="optimize" /> Optimize
        </Link>
        <LinkButton href={api.datasetFileUrl(d.id)} download size="md" icon={<Icon name="download" />}>
          Download JSON
        </LinkButton>
        <Button
          variant="danger"
          icon={<Icon name="trash" />}
          loading={del.isPending}
          onClick={() => {
            if (window.confirm(`Delete dataset "${d.name}"? This cannot be undone.`)) del.mutate();
          }}
        >
          Delete
        </Button>
      </div>
      <InlineError error={del.error} />
      <Tabs
        idPrefix={`ds-${id}`}
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'vehicles', label: `Vehicles & routes (${d.vehicles?.length ?? 0})` },
          { id: 'types', label: 'Vehicle types & rules' },
          { id: 'validation', label: 'Validation' },
        ]}
      />
      {tab === 'vehicles' && <VehiclesTable vehicles={d.vehicles ?? []} />}
      {tab === 'types' && (
        <div className="grid gap-4 md:grid-cols-2">
          <table className="text-sm">
            <thead className="text-xs uppercase text-slate-500">
              <tr>
                <th className="pr-4 text-left">Code</th>
                <th className="pr-4 text-left">Name</th>
                <th className="pr-4 text-right">Speed</th>
                <th className="pr-4 text-right">Priority w</th>
                <th className="text-right">Capacity</th>
              </tr>
            </thead>
            <tbody>
              {d.vehicle_types?.map((t) => (
                <tr key={t.code}>
                  <td className="pr-4 font-mono">{t.code}</td>
                  <td className="pr-4">{t.name}</td>
                  <td className="pr-4 text-right tabular-nums">{(t.speed_mps * 3.6).toFixed(0)} km/h</td>
                  <td className="pr-4 text-right tabular-nums">{t.priority_weight}</td>
                  <td className="text-right tabular-nums">{t.capacity} pax</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
            {Object.entries(d.rules).map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-slate-500">{k.replace(/_/g, ' ')}</dt>
                <dd className="text-right tabular-nums">
                  {v}
                  {k.endsWith('_s') ? ' s' : ''}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {tab === 'validation' &&
        (validation.isLoading ? (
          <LoadingState label="Validating…" />
        ) : validation.isError ? (
          <ErrorState error={validation.error} />
        ) : validation.data ? (
          <div className="space-y-2 text-sm" data-testid="validation-result">
            <div>{validation.data.valid ? <Badge tone="green">valid</Badge> : <Badge tone="red">invalid</Badge>}</div>
            {validation.data.errors.length > 0 && (
              <ul className="list-disc pl-5 text-red-800">
                {validation.data.errors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            )}
            {validation.data.warnings.length > 0 && (
              <ul className="list-disc pl-5 text-amber-800">
                {validation.data.warnings.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            )}
            {validation.data.valid && !validation.data.warnings.length && (
              <p className="text-slate-500">No errors or warnings: all references, times and capacities are consistent.</p>
            )}
          </div>
        ) : null)}
    </div>
  );
}
