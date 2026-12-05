import { Fragment, useState } from 'react';
import type { Vehicle } from '../../api/types';
import { fmtDelay, fmtHMS } from '../../lib/format';

/** "Mission management" view: vehicles with expandable route stop lists. */
export function VehiclesTable({ vehicles, maxHeight = 520 }: { vehicles: Vehicle[]; maxHeight?: number }) {
  const [open, setOpen] = useState<string | null>(null);
  const firstDep = (v: Vehicle) => v.route.find((s) => s.planned_departure_s != null)?.planned_departure_s ?? null;
  const lastArr = (v: Vehicle) => [...v.route].reverse().find((s) => s.planned_arrival_s != null)?.planned_arrival_s ?? null;
  return (
    <div className="overflow-auto rounded-md border border-slate-200" style={{ maxHeight }}>
      <table className="min-w-full text-sm" data-testid="vehicles-table">
        <caption className="sr-only">Vehicles and route stops</caption>
        <thead className="sticky top-0 z-10 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="w-6 px-2 py-2" />
            <th className="px-3 py-2 text-left font-semibold">Vehicle</th>
            <th className="px-3 py-2 text-left font-semibold">Type</th>
            <th className="px-3 py-2 text-left font-semibold">Route</th>
            <th className="px-3 py-2 text-right font-semibold">Stops</th>
            <th className="px-3 py-2 text-right font-semibold">Release</th>
            <th className="px-3 py-2 text-right font-semibold">Planned dep.</th>
            <th className="px-3 py-2 text-right font-semibold">Planned arr.</th>
            <th className="px-3 py-2 text-right font-semibold">Occupancy</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {vehicles.map((v) => {
            const isOpen = open === v.code;
            return (
              <Fragment key={v.code}>
                <tr className="cursor-pointer hover:bg-brand-50/40" onClick={() => setOpen(isOpen ? null : v.code)}>
                  <td className="px-2 py-1.5 text-slate-400">
                    <button type="button" aria-expanded={isOpen} aria-label={`Toggle route of ${v.code}`} className="focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
                      {isOpen ? '▾' : '▸'}
                    </button>
                  </td>
                  <td className="px-3 py-1.5 font-mono text-xs font-medium text-slate-800">{v.code}</td>
                  <td className="px-3 py-1.5">{v.type}</td>
                  <td className="px-3 py-1.5 text-xs text-slate-600">
                    {v.route[0]?.node} → {v.route[v.route.length - 1]?.node}
                  </td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{v.route.length}</td>
                  <td className="px-3 py-1.5 text-right font-mono text-xs tabular-nums">{fmtHMS(v.release_s)}</td>
                  <td className="px-3 py-1.5 text-right font-mono text-xs tabular-nums">{fmtHMS(firstDep(v))}</td>
                  <td className="px-3 py-1.5 text-right font-mono text-xs tabular-nums">{fmtHMS(lastArr(v))}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{v.occupancy} pax</td>
                </tr>
                {isOpen && (
                  <tr className="bg-slate-50/70">
                    <td />
                    <td colSpan={8} className="px-3 py-2">
                      <table className="text-xs">
                        <thead className="text-slate-500">
                          <tr>
                            <th className="pr-4 text-left font-medium">#</th>
                            <th className="pr-4 text-left font-medium">Node</th>
                            <th className="pr-4 text-right font-medium">Planned arrival</th>
                            <th className="pr-4 text-right font-medium">Planned departure</th>
                            <th className="pr-4 text-right font-medium">Min dwell</th>
                            <th className="text-left font-medium">Commercial stop</th>
                          </tr>
                        </thead>
                        <tbody>
                          {v.route.map((s, i) => (
                            <tr key={i}>
                              <td className="pr-4 text-slate-400">{i}</td>
                              <td className="pr-4 font-mono">{s.node}</td>
                              <td className="pr-4 text-right font-mono tabular-nums">{fmtHMS(s.planned_arrival_s)}</td>
                              <td className="pr-4 text-right font-mono tabular-nums">{fmtHMS(s.planned_departure_s)}</td>
                              <td className="pr-4 text-right tabular-nums">{fmtDelay(s.min_dwell_s)}</td>
                              <td>{s.commercial ? 'yes' : 'pass-through'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
