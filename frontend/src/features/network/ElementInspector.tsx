import type { GraphSelection } from './NetworkGraph';
import { fmtDelay, fmtNum } from '../../lib/format';
import { riskColor } from '../../lib/palette';

function RiskBar({ v }: { v: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="h-2 w-16 overflow-hidden rounded bg-slate-100">
        <span className="block h-full" style={{ width: `${Math.round(v * 100)}%`, background: riskColor(v) }} />
      </span>
      <span className="tabular-nums">{v.toFixed(2)}</span>
    </span>
  );
}

function resourceKind(code: string): string {
  if (/\.CZ\d*$/i.test(code)) return 'conflict zone';
  if (/\.B\d+$/i.test(code)) return 'bus bay';
  if (/\.P\d+$/i.test(code)) return 'platform';
  return 'resource';
}

export function ElementInspector({ selection }: { selection: GraphSelection }) {
  if (!selection) {
    return <p className="text-sm text-slate-500">Click a node or link in the graph to inspect its attributes and resources.</p>;
  }
  if (selection.kind === 'node') {
    const n = selection.data;
    return (
      <div className="space-y-3 text-sm" data-testid="inspector">
        <div>
          <div className="text-xs uppercase tracking-wide text-slate-500">{n.kind}</div>
          <div className="text-base font-semibold text-slate-900">
            {n.id} <span className="font-normal text-slate-500">{n.label}</span>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-y-1.5">
          <dt className="text-slate-500">Security risk</dt>
          <dd>
            <RiskBar v={n.security_risk} />
          </dd>
          <dt className="text-slate-500">Position</dt>
          <dd className="tabular-nums">
            {fmtNum(n.x, 0)}, {fmtNum(n.y, 0)} m
          </dd>
        </dl>
        <div>
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Resources ({n.resources.length})</div>
          {n.resources.length ? (
            <ul className="space-y-1">
              {n.resources.map((r) => (
                <li key={r} className="flex items-center justify-between rounded bg-slate-50 px-2 py-1">
                  <span className="font-mono text-xs">{r}</span>
                  <span className="text-xs text-slate-500">{resourceKind(r)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-500">No resources at this node.</p>
          )}
        </div>
      </div>
    );
  }
  const e = selection.data;
  return (
    <div className="space-y-3 text-sm" data-testid="inspector">
      <div>
        <div className="text-xs uppercase tracking-wide text-slate-500">link</div>
        <div className="text-base font-semibold text-slate-900">
          {e.source} → {e.target}
        </div>
        <div className="font-mono text-xs text-slate-500">{e.id}</div>
      </div>
      <dl className="grid grid-cols-2 gap-y-1.5">
        <dt className="text-slate-500">Track</dt>
        <dd>{e.single_track ? 'single (bidirectional)' : 'double / separate'}</dd>
        <dt className="text-slate-500">Length</dt>
        <dd className="tabular-nums">{fmtNum(e.length_m / 1000, 2)} km</dd>
        <dt className="text-slate-500">Capacity</dt>
        <dd className="tabular-nums">{e.capacity} vehicles</dd>
        <dt className="text-slate-500">Min. headway</dt>
        <dd className="tabular-nums">{fmtDelay(e.headway_s)}</dd>
        <dt className="text-slate-500">Safety risk</dt>
        <dd>
          <RiskBar v={e.safety_risk} />
        </dd>
        <dt className="text-slate-500">Security risk</dt>
        <dd>
          <RiskBar v={e.security_risk} />
        </dd>
      </dl>
    </div>
  );
}
