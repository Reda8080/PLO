import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Run } from '../../api/types';
import { Badge, ModeBadge, StatusBadge, Table, type Column } from '../../components/ui';
import { fmtDate, fmtDelay, fmtDuration, fmtNum, fmtPct, shortId } from '../../lib/format';
import { ALGO_COLORS } from '../../lib/palette';

export function AlgoBadge({ algo }: { algo: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-700">
      <span className="h-2.5 w-2.5 rounded-sm" style={{ background: ALGO_COLORS[algo] ?? '#999' }} aria-hidden="true" />
      {algo}
    </span>
  );
}

export function RunsTable({
  runs,
  actions,
  showMode = false,
  dense = true,
  maxHeight,
}: {
  runs: Run[];
  actions?: (r: Run) => ReactNode;
  showMode?: boolean;
  dense?: boolean;
  maxHeight?: number;
}) {
  const cols: Column<Run>[] = [
    {
      key: 'id',
      header: 'Run',
      render: (r) => (
        <Link to={`/runs/${r.id}`} className="font-mono text-xs font-medium text-brand-600 hover:underline">
          {shortId(r.id)}
        </Link>
      ),
    },
    { key: 'algo', header: 'Algorithm', render: (r) => <AlgoBadge algo={r.algorithm} /> },
    {
      key: 'ds',
      header: 'Dataset',
      render: (r) => (
        <span className="block max-w-[220px] truncate text-xs" title={r.dataset_name ?? ''}>
          #{r.dataset_id} {r.dataset_name}
        </span>
      ),
    },
    ...(showMode ? [{ key: 'mode', header: 'Mode', render: (r: Run) => <ModeBadge mode={r.mode} /> }] : []),
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'obj',
      header: 'Objectives',
      render: (r) => (
        <span className="flex flex-wrap gap-1">
          {(['time', 'safety', 'security'] as const)
            .filter((o) => r.objectives?.[o]?.enabled)
            .map((o) => (
              <Badge key={o}>{o}</Badge>
            ))}
        </span>
      ),
    },
    { key: 'ftime', header: 'f₁ (s)', align: 'right', render: (r) => fmtNum(r.summary?.f_time, 0) },
    { key: 'avg', header: 'Avg delay', align: 'right', render: (r) => fmtDelay(r.summary?.avg_delay_s) },
    { key: 'punct', header: 'Punctuality', align: 'right', render: (r) => fmtPct(r.summary?.punctuality_pct) },
    { key: 'rt', header: 'Runtime', align: 'right', render: (r) => fmtDuration(r.runtime_s) },
    { key: 'seed', header: 'Seed', align: 'right', render: (r) => r.seed },
    { key: 'created', header: 'Created', render: (r) => <span className="whitespace-nowrap text-xs text-slate-500">{fmtDate(r.created_at)}</span> },
    ...(actions ? [{ key: 'actions', header: <span className="sr-only">Actions</span>, align: 'right' as const, render: actions }] : []),
  ];
  return <Table columns={cols} rows={runs} rowKey={(r) => r.id} dense={dense} maxHeight={maxHeight} caption="Optimization runs" testId="runs-table" />;
}
