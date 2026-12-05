import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../../api/endpoints';
import { qk } from '../../api/queryKeys';
import type { Simulation, SimulationIn } from '../../api/types';
import { Button, Card, EmptyState, ErrorState, Field, InlineError, Input, LoadingState, Select, StatCard, StatusBadge } from '../../components/ui';
import { SimulatedBadge } from '../../components/ui/ModelBasedBadge';
import { fmtDate, fmtDelay, fmtNum } from '../../lib/format';

const ACTIVE = ['queued', 'running'];

export function SimulationPanel({ solutionId }: { solutionId: number }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<Omit<SimulationIn, 'solution_id'>>({
    replications: 30,
    seed: 42,
    dist: 'exponential',
    running_mean_s: 10,
    dwell_mean_s: 10,
    p_incident: 0.02,
    incident_mean_s: 300,
  });
  const [selected, setSelected] = useState<string | null>(null);
  const list = useQuery({
    queryKey: qk.simulations(solutionId),
    queryFn: () => api.listSimulations(solutionId),
    refetchInterval: (q) => ((q.state.data ?? []).some((s) => ACTIVE.includes(s.status)) ? 1500 : false),
  });
  useEffect(() => {
    if (!selected && list.data?.length) setSelected(list.data[0].id);
  }, [list.data, selected]);
  const create = useMutation({
    mutationFn: () => api.createSimulation({ ...form, solution_id: solutionId }),
    onSuccess: (s) => {
      setSelected(s.id);
      qc.invalidateQueries({ queryKey: qk.simulations(solutionId) });
    },
  });
  const current = list.data?.find((s) => s.id === selected) ?? null;
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  return (
    <div className="grid gap-4 xl:grid-cols-[360px_1fr]">
      <Card title="Stochastic simulation" subtitle={`Replay solution #${solutionId} under random perturbations (SimPy)`}>
        <form
          className="grid grid-cols-2 gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
        >
          <Field label="Replications" htmlFor="sim-rep" hint="1–500">
            <Input id="sim-rep" type="number" min={1} max={500} value={form.replications} onChange={(e) => set('replications', Number(e.target.value))} />
          </Field>
          <Field label="Seed" htmlFor="sim-seed">
            <Input id="sim-seed" type="number" min={0} value={form.seed} onChange={(e) => set('seed', Number(e.target.value))} />
          </Field>
          <Field label="Perturbation distribution" htmlFor="sim-dist" className="col-span-2">
            <Select id="sim-dist" value={form.dist} onChange={(e) => set('dist', e.target.value as SimulationIn['dist'])}>
              <option value="exponential">Exponential</option>
              <option value="lognormal">Log-normal</option>
              <option value="none">None (deterministic)</option>
            </Select>
          </Field>
          <Field label="Running-time mean (s)" htmlFor="sim-run">
            <Input id="sim-run" type="number" min={0} max={3600} value={form.running_mean_s} onChange={(e) => set('running_mean_s', Number(e.target.value))} />
          </Field>
          <Field label="Dwell-time mean (s)" htmlFor="sim-dwell">
            <Input id="sim-dwell" type="number" min={0} max={3600} value={form.dwell_mean_s} onChange={(e) => set('dwell_mean_s', Number(e.target.value))} />
          </Field>
          <Field label="Incident probability" htmlFor="sim-pi" hint="per stop, 0–1">
            <Input id="sim-pi" type="number" min={0} max={1} step={0.01} value={form.p_incident} onChange={(e) => set('p_incident', Number(e.target.value))} />
          </Field>
          <Field label="Incident mean (s)" htmlFor="sim-im">
            <Input id="sim-im" type="number" min={0} max={7200} value={form.incident_mean_s} onChange={(e) => set('incident_mean_s', Number(e.target.value))} />
          </Field>
          <div className="col-span-2 space-y-2">
            <Button type="submit" loading={create.isPending} className="w-full">
              Run simulation
            </Button>
            <InlineError error={create.error} />
          </div>
        </form>
        {list.data && list.data.length > 0 && (
          <div className="mt-4 border-t border-slate-100 pt-3">
            <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Previous simulations</div>
            <ul className="space-y-1">
              {list.data.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(s.id)}
                    className={`flex w-full items-center justify-between rounded px-2 py-1 text-left text-xs ${s.id === selected ? 'bg-brand-50 text-brand-800' : 'hover:bg-slate-50'}`}
                  >
                    <span>
                      {fmtDate(s.created_at)} · {s.replications} reps · {String(s.params.dist)}
                    </span>
                    <StatusBadge status={s.status} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>
      <div className="space-y-4">
        <SimulatedBadge />
        {list.isLoading ? (
          <LoadingState />
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={() => list.refetch()} />
        ) : !current ? (
          <EmptyState title="No simulation yet" description="Configure the perturbation model and run a simulation to estimate robustness of this schedule." />
        ) : (
          <SimulationResult sim={current} />
        )}
      </div>
    </div>
  );
}

function SimulationResult({ sim }: { sim: Simulation }) {
  if (ACTIVE.includes(sim.status)) return <LoadingState label={`Simulation ${sim.status}… (${sim.replications} replications)`} />;
  if (sim.status === 'failed') return <ErrorState error={new Error(sim.error ?? 'Simulation failed')} />;
  const m = sim.metrics ?? {};
  const pv = Object.entries(sim.per_vehicle ?? {})
    .map(([vehicle, d]) => ({ vehicle, d }))
    .sort((a, b) => b.d - a.d);
  return (
    <div className="space-y-4" data-testid="simulation-result">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Mean weighted delay" value={fmtNum(m.mean_weighted_delay_s, 0)} unit="s" hint={`σ ${fmtNum(m.std_weighted_delay_s, 0)} s (simulated)`} />
        <StatCard label="Mean final delay" value={fmtDelay(m.mean_final_delay_s)} hint="simulated" />
        <StatCard label="P95 final delay" value={fmtDelay(m.p95_final_delay_s)} hint="simulated" />
        <StatCard label="Punctuality" value={fmtNum(m.mean_punctuality_pct, 1)} unit="%" hint="simulated mean" />
        <StatCard label="Safety interventions" value={fmtNum(m.mean_safety_interventions, 1)} unit="/ rep" hint={`separation breaches ${fmtNum(m.separation_breaches, 0)}`} />
        <StatCard label="Security exposure" value={fmtNum(m.mean_security_exposure, 1)} unit="index" hint="simulated mean" />
      </div>
      <Card title="Mean final delay per vehicle (simulated)" subtitle={`${sim.replications} replications · seed ${sim.seed}`}>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={pv} margin={{ top: 8, right: 12, bottom: 30, left: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="vehicle" tick={{ fontSize: 10 }} angle={-40} textAnchor="end" interval={0} height={50} />
              <YAxis tick={{ fontSize: 11 }} label={{ value: 'delay (s)', angle: -90, position: 'insideLeft', fontSize: 11 }} />
              <Tooltip formatter={(v: number) => [fmtDelay(v), 'mean final delay']} />
              <Bar dataKey="d" fill="#56B4E9" isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
