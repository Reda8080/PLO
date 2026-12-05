import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api/endpoints';
import { qk } from '../api/queryKeys';
import type { Mode, Vehicle } from '../api/types';
import { PageHeader } from '../components/layout/AppShell';
import { Card, EmptyState, ErrorState, LoadingState, Table } from '../components/ui';
import { Icon } from '../components/ui/Icon';
import { DatasetPicker } from '../features/datasets/DatasetPicker';
import { useDataset } from '../features/datasets/hooks';
import { VehiclesTable } from '../features/datasets/VehiclesTable';
import { NetworkView } from '../features/network/NetworkView';
import { AlgoBadge } from '../features/runs/RunsTable';
import { ScheduleView } from '../features/schedule/ScheduleView';
import { fmtDate, fmtDelay, fmtHMS } from '../lib/format';
import { useUiStore } from '../store/uiStore';

interface LineRow {
  line: string;
  stops: string;
  trips: number;
  first: number | null;
  last: number | null;
  headway: number | null;
}

function lineTable(vehicles: Vehicle[]): LineRow[] {
  const groups = new Map<string, Vehicle[]>();
  for (const v of vehicles) {
    const line = v.code.replace(/\d+$/, '') || v.code;
    if (!groups.has(line)) groups.set(line, []);
    groups.get(line)!.push(v);
  }
  return [...groups.entries()]
    .map(([line, vs]) => {
      const deps = vs
        .map((v) => v.route.find((s) => s.planned_departure_s != null)?.planned_departure_s ?? null)
        .filter((x): x is number => x != null)
        .sort((a, b) => a - b);
      const gaps = deps.slice(1).map((d, i) => d - deps[i]);
      return {
        line,
        stops: vs[0].route.filter((s) => s.commercial).map((s) => s.node).join(' → '),
        trips: vs.length,
        first: deps[0] ?? null,
        last: deps[deps.length - 1] ?? null,
        headway: gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null,
      };
    })
    .sort((a, b) => a.line.localeCompare(b.line));
}

export function WorkspacePage({ mode }: { mode: Mode }) {
  const setMode = useUiStore((s) => s.setMode);
  const [params, setParams] = useSearchParams();
  const [datasetId, setDatasetId] = useState<number | null>(params.get('dataset') ? Number(params.get('dataset')) : null);
  useEffect(() => setMode(mode), [mode, setMode]);
  useEffect(() => {
    if (datasetId != null) setParams({ dataset: String(datasetId) }, { replace: true });
  }, [datasetId, setParams]);
  const ds = useDataset(datasetId, 'vehicles');
  const runs = useQuery({
    queryKey: qk.runs({ dataset_id: datasetId, status: 'completed' }),
    queryFn: () => api.listRuns({ dataset_id: datasetId as number, status: 'completed', limit: 20 }),
    enabled: datasetId != null,
  });
  const latest = runs.data?.items.find((r) => r.algorithm !== 'fcfs') ?? runs.data?.items[0];
  const schedule = useQuery({
    queryKey: qk.schedule(latest?.id ?? '', null),
    queryFn: () => api.schedule(latest!.id),
    enabled: !!latest,
  });
  const lines = useMemo(() => (mode === 'urban' ? lineTable(ds.data?.vehicles ?? []) : []), [ds.data, mode]);
  const title = mode === 'railway' ? 'Railway workspace' : 'Urban workspace';
  return (
    <div className="space-y-5">
      <PageHeader
        title={title}
        description={
          mode === 'railway'
            ? 'Train dispatching on lines with single-track sections: platforms, headways and opposing movements.'
            : 'Bus operations on a street grid: bus bays, signalised conflict zones and headway regularity.'
        }
        actions={
          datasetId != null && (
            <Link to={`/optimize?dataset=${datasetId}`} className="inline-flex items-center gap-1.5 rounded-md bg-brand-500 px-3.5 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-600">
              <Icon name="optimize" /> Optimize this dataset
            </Link>
          )
        }
      />
      <Card>
        <div className="grid items-end gap-4 md:grid-cols-[minmax(280px,480px)_1fr]">
          <DatasetPicker mode={mode} value={datasetId} onChange={setDatasetId} />
          {ds.data && (
            <div className="flex flex-wrap gap-4 text-sm text-slate-600">
              <span>
                <strong>{ds.data.n_vehicles}</strong> {mode === 'railway' ? 'trains' : 'bus trips'}
              </span>
              <span>
                horizon <strong className="font-mono">{fmtHMS(ds.data.horizon_s)}</strong>
              </span>
              <span>{ds.data.n_runs} runs</span>
              <Link to={`/networks/${ds.data.network_id}`} className="font-medium text-brand-600 hover:underline">
                full network view →
              </Link>
            </div>
          )}
        </div>
      </Card>
      {datasetId == null ? (
        <EmptyState title={`No ${mode} dataset selected`} description="Generate or import a dataset on the Datasets page." />
      ) : ds.isLoading ? (
        <LoadingState />
      ) : ds.isError || !ds.data ? (
        <ErrorState error={ds.error} onRetry={() => ds.refetch()} />
      ) : (
        <>
          <Card title="Network" subtitle="Click nodes / links to inspect resources and risk attributes">
            <NetworkView networkId={ds.data.network_id} height={mode === 'railway' ? 300 : 420} />
          </Card>
          <Card
            title={mode === 'railway' ? 'Timetable (planned)' : 'Lines & stops (planned)'}
            subtitle={mode === 'railway' ? 'Planned train paths; expand a row to see all stops' : 'Trips grouped by line, with planned headway'}
          >
            {mode === 'railway' ? (
              <VehiclesTable vehicles={ds.data.vehicles ?? []} maxHeight={360} />
            ) : (
              <div className="space-y-4">
                <Table<LineRow>
                  rows={lines}
                  rowKey={(l) => l.line}
                  dense
                  caption="Lines"
                  columns={[
                    { key: 'l', header: 'Line', render: (l) => <span className="font-mono font-semibold">{l.line}</span> },
                    { key: 's', header: 'Stops', render: (l) => <span className="text-xs">{l.stops}</span> },
                    { key: 't', header: 'Trips', align: 'right', render: (l) => l.trips },
                    { key: 'f', header: 'First dep.', align: 'right', render: (l) => <span className="font-mono text-xs">{fmtHMS(l.first)}</span> },
                    { key: 'la', header: 'Last dep.', align: 'right', render: (l) => <span className="font-mono text-xs">{fmtHMS(l.last)}</span> },
                    { key: 'h', header: 'Planned headway', align: 'right', render: (l) => fmtDelay(l.headway) },
                  ]}
                />
                <details>
                  <summary className="cursor-pointer text-sm font-medium text-brand-600">All trips ({ds.data.vehicles?.length})</summary>
                  <div className="mt-2">
                    <VehiclesTable vehicles={ds.data.vehicles ?? []} maxHeight={360} />
                  </div>
                </details>
              </div>
            )}
          </Card>
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-800">Latest optimized schedule</h2>
              {latest && (
                <div className="flex items-center gap-3 text-sm">
                  <AlgoBadge algo={latest.algorithm} />
                  <span className="text-slate-500">{fmtDate(latest.finished_at)}</span>
                  <Link to={`/runs/${latest.id}`} className="font-medium text-brand-600 hover:underline">
                    open run →
                  </Link>
                </div>
              )}
            </div>
            {runs.isLoading ? (
              <LoadingState />
            ) : !latest ? (
              <EmptyState
                title="No completed run for this dataset"
                description="Run an optimization to visualise the resulting schedule here."
                action={
                  <Link to={`/optimize?dataset=${datasetId}`} className="text-sm font-medium text-brand-600 hover:underline">
                    Go to optimization →
                  </Link>
                }
              />
            ) : schedule.isLoading ? (
              <LoadingState label="Loading schedule…" />
            ) : schedule.isError || !schedule.data ? (
              <ErrorState error={schedule.error} onRetry={() => schedule.refetch()} />
            ) : (
              <ScheduleView schedule={schedule.data} compact />
            )}
          </section>
        </>
      )}
    </div>
  );
}
