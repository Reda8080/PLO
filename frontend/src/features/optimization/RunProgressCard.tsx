import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../../api/endpoints';
import type { ObjectiveName, Run } from '../../api/types';
import { Button, Card, InlineError, StatusBadge } from '../../components/ui';
import { Icon } from '../../components/ui/Icon';
import type { RunProgressState } from '../../hooks/useRunProgress';
import { fmtDuration, fmtNum, OBJECTIVE_SHORT, OBJECTIVE_UNIT } from '../../lib/format';

const TRANSPORT_LABEL = { idle: 'connecting', ws: 'WebSocket', sse: 'SSE', poll: 'polling 2 s' } as const;

export function RunProgressCard({ run, progress }: { run: Run; progress: RunProgressState }) {
  const qc = useQueryClient();
  const cancel = useMutation({
    mutationFn: () => api.cancelRun(run.id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['runs'] }),
  });
  const ev = progress.event ?? run.last_event ?? null;
  const status = progress.status ?? run.status;
  const pct = Math.round(100 * Math.min(1, Math.max(0, ev?.progress ?? run.progress ?? 0)));
  const enabled = (['time', 'safety', 'security'] as ObjectiveName[]).filter((o) => run.objectives?.[o]?.enabled);
  const primary = enabled[0] ?? 'time';
  const series = progress.history.map((h) => ({ it: h.iteration, v: h.best?.[primary], hv: h.hypervolume }));
  const active = status === 'queued' || status === 'running';
  return (
    <Card
      data-testid="run-progress"
      title={
        <span className="flex items-center gap-2">
          Live progress <StatusBadge status={status} />
        </span>
      }
      subtitle={`Stream: ${TRANSPORT_LABEL[progress.transport]}`}
      actions={
        active && (
          <Button variant="danger" size="sm" icon={<Icon name="stop" />} loading={cancel.isPending} onClick={() => cancel.mutate()}>
            Cancel run
          </Button>
        )
      }
    >
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <div>
            <div className="mb-1 flex justify-between text-xs text-slate-600">
              <span>
                Iteration <strong className="tabular-nums">{ev?.iteration ?? 0}</strong> / {ev?.max_iterations ?? '—'} · evaluations{' '}
                <strong className="tabular-nums">{ev?.evals ?? 0}</strong>
              </span>
              <span className="tabular-nums">{pct} %</span>
            </div>
            <div
              className="h-2.5 overflow-hidden rounded-full bg-slate-100"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct}
              aria-label="Run progress"
            >
              <div className="h-full rounded-full bg-brand-500 transition-[width] duration-300" style={{ width: `${pct}%` }} />
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            {enabled.map((o) => (
              <div key={o}>
                <dt className="text-xs text-slate-500">
                  Best {OBJECTIVE_SHORT[o]} ({OBJECTIVE_UNIT[o]})
                </dt>
                <dd className="font-semibold tabular-nums" data-testid={`best-${o}`}>
                  {fmtNum(ev?.best?.[o], 1)}
                </dd>
              </div>
            ))}
            <div>
              <dt className="text-xs text-slate-500">Elapsed</dt>
              <dd className="font-semibold tabular-nums">{fmtDuration(ev?.elapsed_s)}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">ETA</dt>
              <dd className="font-semibold tabular-nums">{active ? fmtDuration(ev?.eta_s) : '—'}</dd>
            </div>
            {ev?.archive_size != null && (
              <div>
                <dt className="text-xs text-slate-500">Archive size</dt>
                <dd className="font-semibold tabular-nums">{ev.archive_size}</dd>
              </div>
            )}
            {ev?.hypervolume != null && (
              <div>
                <dt className="text-xs text-slate-500">Hypervolume</dt>
                <dd className="font-semibold tabular-nums">{fmtNum(ev.hypervolume, 4)}</dd>
              </div>
            )}
          </dl>
          <InlineError error={cancel.error} />
        </div>
        <div className="h-32" aria-label={`Live convergence of best ${primary}`}>
          {series.length > 1 ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={series} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                <XAxis dataKey="it" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} width={52} domain={['auto', 'auto']} />
                <Tooltip formatter={(v: number) => fmtNum(v, 1)} labelFormatter={(l) => `iteration ${l}`} />
                <Line type="stepAfter" dataKey="v" name={`best ${primary}`} stroke="#0072B2" dot={false} isAnimationActive={false} strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center rounded-md border border-dashed border-slate-200 text-xs text-slate-400">
              {active ? 'Waiting for iterations…' : 'No live samples captured'}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
