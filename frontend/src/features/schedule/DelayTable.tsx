import { useMemo, useState } from 'react';
import { Table, type Column } from '../../components/ui';
import { fmtDelay, fmtHMS } from '../../lib/format';
import { DELAY_COLOR } from '../../lib/palette';
import type { VehicleDelayRow } from './buildGantt';

export function DelayTable({ rows, threshold }: { rows: VehicleDelayRow[]; threshold: number }) {
  const [sortKey, setSortKey] = useState<'final_delay_s' | 'vehicle' | 'max_delay_s'>('final_delay_s');
  const sorted = useMemo(
    () =>
      [...rows].sort((a, b) =>
        sortKey === 'vehicle' ? a.vehicle.localeCompare(b.vehicle, undefined, { numeric: true }) : b[sortKey] - a[sortKey],
      ),
    [rows, sortKey],
  );
  const sortBtn = (k: typeof sortKey, label: string) => (
    <button type="button" className={sortKey === k ? 'text-brand-700 underline' : ''} onClick={() => setSortKey(k)}>
      {label}
    </button>
  );
  const cols: Column<VehicleDelayRow>[] = [
    { key: 'v', header: sortBtn('vehicle', 'Vehicle'), render: (r) => <span className="font-mono text-xs font-medium">{r.vehicle}</span> },
    { key: 't', header: 'Type', render: (r) => r.type },
    { key: 'r', header: 'Route', render: (r) => <span className="text-xs">{r.origin} → {r.destination}</span> },
    { key: 'd', header: 'Departure (plan)', align: 'right', render: (r) => <span className="font-mono text-xs">{fmtHMS(r.departure_s)} <span className="text-slate-400">({fmtHMS(r.planned_departure_s)})</span></span> },
    { key: 'a', header: 'Arrival (plan)', align: 'right', render: (r) => <span className="font-mono text-xs">{fmtHMS(r.arrival_s)} <span className="text-slate-400">({fmtHMS(r.planned_arrival_s)})</span></span> },
    { key: 'm', header: sortBtn('max_delay_s', 'Max delay'), align: 'right', render: (r) => fmtDelay(r.max_delay_s) },
    {
      key: 'f',
      header: sortBtn('final_delay_s', 'Final delay'),
      align: 'right',
      render: (r) => (
        <span style={r.final_delay_s > threshold ? { color: DELAY_COLOR, fontWeight: 600 } : undefined}>{fmtDelay(r.final_delay_s)}</span>
      ),
    },
  ];
  return <Table columns={cols} rows={sorted} rowKey={(r) => r.vehicle} dense maxHeight={420} caption="Per-vehicle delays" testId="delay-table" />;
}
