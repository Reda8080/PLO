import { useMemo, useState } from 'react';
import type { Mode, Schedule } from '../../api/types';
import { Card, EmptyState } from '../../components/ui';
import { fmtDelay, fmtNum, fmtPct } from '../../lib/format';
import { DELAY_COLOR } from '../../lib/palette';
import { buildGantt, vehicleDelays, type LaneMode } from './buildGantt';
import { DelayTable } from './DelayTable';
import { GanttChart } from './GanttChart';
import { HeadwayChart } from './HeadwayChart';
import { TimeDistanceDiagram } from './TimeDistanceDiagram';

/** Full schedule visualisation for one solution: Gantt, time-distance / headways, delay table. */
export function ScheduleView({ schedule, compact = false }: { schedule: Schedule; compact?: boolean }) {
  const [laneMode, setLaneMode] = useState<LaneMode>('resource');
  const mode = schedule.mode as Mode;
  const g = useMemo(() => buildGantt(schedule.entries, mode, laneMode), [schedule, mode, laneMode]);
  const delays = useMemo(
    () => vehicleDelays(schedule.entries, schedule.solution.metrics.final_delay_by_vehicle),
    [schedule],
  );
  if (!schedule.entries.length) return <EmptyState title="Empty schedule" description="This solution has no schedule entries." />;
  const m = schedule.solution.metrics;
  const nDelayed = delays.filter((d) => d.final_delay_s > g.threshold).length;
  return (
    <div className="space-y-4">
      {!compact && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Kpi label="Avg delay" value={fmtDelay(m.avg_delay_s)} />
          <Kpi label="Max delay" value={fmtDelay(m.max_delay_s)} />
          <Kpi label="Punctuality" value={fmtPct(m.punctuality_pct)} />
          <Kpi label="Weighted delay f₁" value={`${fmtNum(schedule.solution.objectives.time, 0)} s`} />
          <Kpi label={`Delayed > ${g.threshold / 60} min`} value={`${nDelayed} / ${delays.length}`} />
          <Kpi label="Safety compliance" value={fmtPct(m.safety_compliance_pct)} />
        </div>
      )}
      <Card
        title={`Gantt chart — ${laneMode === 'resource' ? (mode === 'railway' ? 'platforms by station' : 'bays & conflict zones by node') : 'by vehicle'}`}
        subtitle={`Solution #${schedule.solution.id} · ${schedule.entries.length} stop events · bars = occupation [arrival, departure]`}
        actions={
          <div role="radiogroup" aria-label="Lane mode" className="inline-flex rounded-md border border-slate-300 p-0.5 text-xs">
            {(['resource', 'vehicle'] as LaneMode[]).map((lm) => (
              <button
                key={lm}
                role="radio"
                aria-checked={laneMode === lm}
                type="button"
                onClick={() => setLaneMode(lm)}
                className={`rounded px-2.5 py-1 font-medium ${laneMode === lm ? 'bg-brand-500 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
              >
                By {lm}
              </button>
            ))}
          </div>
        }
      >
        <GanttChart lanes={g.lanes} bars={g.bars} timeRange={g.timeRange} height={compact ? 320 : 460} ariaLabel="Schedule Gantt chart" />
        <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-600">
          {Object.entries(g.colors).map(([t, c]) => (
            <span key={t} className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-4 rounded-sm" style={{ background: c }} /> {t}
            </span>
          ))}
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-4 rounded-sm border-2 bg-white" style={{ borderColor: DELAY_COLOR }} /> delayed (&gt; {g.threshold / 60} min)
          </span>
        </div>
      </Card>
      {mode === 'railway' && schedule.time_distance && (
        <Card title="Time–distance diagram" subtitle="One line per train; dashed = delayed train">
          <TimeDistanceDiagram data={schedule.time_distance} height={compact ? 340 : 420} />
        </Card>
      )}
      {mode === 'urban' && schedule.headways && (
        <Card title="Headway regularity" subtitle="Headways between consecutive buses of the same line at each stop">
          <HeadwayChart headways={schedule.headways} />
        </Card>
      )}
      {!compact && (
        <Card title="Per-vehicle delays" subtitle="Delay = actual − planned time (s); final delay at the last stop">
          <DelayTable rows={delays} threshold={g.threshold} />
        </Card>
      )}
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-slate-200 bg-white px-3 py-2">
      <div className="text-[11px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className="text-lg font-semibold tabular-nums text-slate-900">{value}</div>
    </div>
  );
}
