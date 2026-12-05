import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, ErrorBar, Legend, ResponsiveContainer, Scatter, ComposedChart, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api/endpoints';
import { qk } from '../api/queryKeys';
import type { Benchmark, BenchmarkAlgorithm, BenchmarkIn } from '../api/types';
import { PageHeader } from '../components/layout/AppShell';
import { Badge, Button, Card, Checkbox, EmptyState, ErrorState, Field, InlineError, Input, LinkButton, LoadingState, Select, StatusBadge, Table } from '../components/ui';
import { Icon } from '../components/ui/Icon';
import { useDatasets } from '../features/datasets/hooks';
import { AlgoBadge } from '../features/runs/RunsTable';
import { fmtDate, fmtNum } from '../lib/format';
import { ALGO_COLORS } from '../lib/palette';
import { useMode } from '../store/uiStore';

const BENCH_ALGOS: BenchmarkAlgorithm[] = ['fcfs', 'hho', 'ga', 'dhho'];
const METRICS = [
  { key: 'f_time', label: 'f₁ weighted delay', unit: 's' },
  { key: 'avg_delay_s', label: 'Average delay', unit: 's' },
  { key: 'max_delay_s', label: 'Max delay', unit: 's' },
  { key: 'punctuality_pct', label: 'Punctuality', unit: '%' },
  { key: 'f_safety', label: 'f₂ safety risk', unit: 'index' },
  { key: 'f_security', label: 'f₃ security exposure', unit: 'index' },
  { key: 'safety_compliance_pct', label: 'Safety compliance', unit: '%' },
  { key: 'runtime_s', label: 'Runtime', unit: 's' },
];
const ACTIVE = ['queued', 'running'];

export function BenchmarksPage() {
  const [search, setSearch] = useSearchParams();
  const selectedId = search.get('id');
  const list = useQuery({
    queryKey: qk.benchmarks,
    queryFn: api.listBenchmarks,
    refetchInterval: (q) => ((q.state.data ?? []).some((b) => ACTIVE.includes(b.status)) ? 2000 : false),
  });
  useEffect(() => {
    if (!selectedId && list.data?.length) setSearch({ id: list.data[0].id }, { replace: true });
  }, [list.data, selectedId, setSearch]);
  return (
    <div className="space-y-5">
      <PageHeader title="Benchmarks" description="Repeated runs of FCFS, standard HHO, GA and DHHO with paired seeds; Wilcoxon signed-rank tests vs DHHO." />
      <div className="grid gap-5 xl:grid-cols-[380px_1fr]">
        <div className="space-y-5">
          <BenchmarkForm onCreated={(b) => setSearch({ id: b.id })} />
          <Card title="Benchmarks" padded={false}>
            {list.isLoading ? (
              <LoadingState />
            ) : list.isError ? (
              <div className="p-4">
                <ErrorState error={list.error} onRetry={() => list.refetch()} />
              </div>
            ) : !list.data?.length ? (
              <div className="p-4">
                <EmptyState title="No benchmarks yet" />
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {list.data.map((b) => (
                  <li key={b.id}>
                    <button
                      type="button"
                      onClick={() => setSearch({ id: b.id })}
                      className={`w-full px-4 py-2.5 text-left hover:bg-slate-50 ${b.id === selectedId ? 'bg-brand-50' : ''}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium text-slate-800">{b.name}</span>
                        <StatusBadge status={b.status} />
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        {b.algorithms.join(', ')} · {b.repetitions} reps · {b.max_evals} evals · {fmtDate(b.created_at)}
                      </div>
                      {ACTIVE.includes(b.status) && (
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={Math.round(b.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
                          <div className="h-full bg-brand-500" style={{ width: `${b.progress * 100}%` }} />
                        </div>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <div>{selectedId ? <BenchmarkDetail id={selectedId} /> : <EmptyState title="Select or create a benchmark" />}</div>
      </div>
    </div>
  );
}

function BenchmarkForm({ onCreated }: { onCreated: (b: Benchmark) => void }) {
  const mode = useMode();
  const qc = useQueryClient();
  const ds = useDatasets(mode);
  const [form, setForm] = useState<BenchmarkIn>({ name: 'Benchmark', dataset_ids: [], algorithms: [...BENCH_ALGOS], repetitions: 5, max_evals: 2000, base_seed: 1000 });
  const m = useMutation({
    mutationFn: () => api.createBenchmark(form),
    onSuccess: (b) => {
      qc.invalidateQueries({ queryKey: qk.benchmarks });
      onCreated(b);
    },
  });
  const valid = form.dataset_ids.length > 0 && form.algorithms.length > 0 && form.repetitions >= 1 && form.max_evals >= 10;
  return (
    <Card title="New benchmark" subtitle={`Datasets of the ${mode} mode`}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) m.mutate();
        }}
      >
        <Field label="Name" htmlFor="bm-name">
          <Input id="bm-name" value={form.name} maxLength={200} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </Field>
        <fieldset>
          <legend className="mb-1 text-xs font-medium text-slate-700">Datasets (max 10)</legend>
          <div className="max-h-40 space-y-1 overflow-y-auto rounded-md border border-slate-200 p-2">
            {ds.data?.items.map((d) => (
              <Checkbox
                key={d.id}
                className="flex"
                label={
                  <span className="text-xs">
                    #{d.id} {d.name} <span className="text-slate-400">({d.n_vehicles} veh.)</span>
                  </span>
                }
                checked={form.dataset_ids.includes(d.id)}
                onChange={(e) =>
                  setForm({
                    ...form,
                    dataset_ids: e.target.checked ? [...form.dataset_ids, d.id].slice(0, 10) : form.dataset_ids.filter((x) => x !== d.id),
                  })
                }
              />
            ))}
            {!ds.data?.items.length && <p className="text-xs text-slate-500">No datasets.</p>}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1 text-xs font-medium text-slate-700">Algorithms</legend>
          <div className="flex flex-wrap gap-3">
            {BENCH_ALGOS.map((a) => (
              <Checkbox
                key={a}
                label={a.toUpperCase()}
                checked={form.algorithms.includes(a)}
                onChange={(e) => setForm({ ...form, algorithms: e.target.checked ? [...form.algorithms, a] : form.algorithms.filter((x) => x !== a) })}
              />
            ))}
          </div>
        </fieldset>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Repetitions" htmlFor="bm-rep" hint="1–50">
            <Input id="bm-rep" type="number" min={1} max={50} value={form.repetitions} onChange={(e) => setForm({ ...form, repetitions: Number(e.target.value) })} />
          </Field>
          <Field label="Max evals" htmlFor="bm-ev" hint="10–100000">
            <Input id="bm-ev" type="number" min={10} max={100000} value={form.max_evals} onChange={(e) => setForm({ ...form, max_evals: Number(e.target.value) })} />
          </Field>
          <Field label="Base seed" htmlFor="bm-seed">
            <Input id="bm-seed" type="number" min={0} value={form.base_seed} onChange={(e) => setForm({ ...form, base_seed: Number(e.target.value) })} />
          </Field>
        </div>
        <InlineError error={m.error} />
        <Button type="submit" className="w-full" icon={<Icon name="play" />} disabled={!valid} loading={m.isPending}>
          Start benchmark
        </Button>
      </form>
    </Card>
  );
}

function BenchmarkDetail({ id }: { id: string }) {
  const qc = useQueryClient();
  const [metric, setMetric] = useState('f_time');
  const q = useQuery({
    queryKey: qk.benchmark(id),
    queryFn: () => api.getBenchmark(id),
    refetchInterval: (query) => (ACTIVE.includes(query.state.data?.status ?? '') ? 2000 : false),
  });
  const cancel = useMutation({ mutationFn: () => api.cancelBenchmark(id), onSuccess: () => qc.invalidateQueries({ queryKey: ['benchmarks'] }) });
  const b = q.data;
  const mdef = METRICS.find((m) => m.key === metric)!;
  const chartRows = useMemo(() => {
    if (!b?.summary) return [];
    return b.summary.map((s) => ({
      name: `${String(s.dataset).slice(0, 18)} · ${String(s.algorithm).toUpperCase()}`,
      algorithm: String(s.algorithm),
      mean: Number(s[`${metric}_mean`]),
      std: Number(s[`${metric}_std`] ?? 0),
      min: Number(s[`${metric}_min`]),
      median: Number(s[`${metric}_median`]),
    }));
  }, [b, metric]);
  const statsRows = (b?.stats ?? []).filter((s) => s.metric === metric || !s.metric);
  if (q.isLoading) return <LoadingState />;
  if (q.isError || !b) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  return (
    <div className="space-y-5" data-testid="benchmark-detail">
      <Card
        title={
          <span className="flex items-center gap-2">
            {b.name} <StatusBadge status={b.status} />
          </span>
        }
        subtitle={`${b.dataset_ids.length} dataset(s) · ${b.algorithms.join(', ')} · ${b.repetitions} repetitions · ${b.max_evals} evals · base seed ${b.base_seed}`}
        actions={
          <>
            {ACTIVE.includes(b.status) && (
              <Button variant="danger" size="sm" icon={<Icon name="stop" />} loading={cancel.isPending} onClick={() => cancel.mutate()}>
                Cancel
              </Button>
            )}
            {b.status === 'completed' && (
              <>
                <LinkButton size="sm" href={api.exportBenchmarkUrl(b.id, 'csv')} download icon={<Icon name="download" />}>
                  CSV
                </LinkButton>
                <LinkButton size="sm" href={api.exportBenchmarkUrl(b.id, 'json')} download icon={<Icon name="download" />}>
                  JSON
                </LinkButton>
              </>
            )}
          </>
        }
      >
        {ACTIVE.includes(b.status) ? (
          <div>
            <div className="mb-1 flex justify-between text-xs text-slate-600">
              <span>Running repetitions…</span>
              <span>{Math.round(b.progress * 100)} %</span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={Math.round(b.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full bg-brand-500 transition-[width]" style={{ width: `${b.progress * 100}%` }} />
            </div>
          </div>
        ) : b.status === 'failed' ? (
          <ErrorState error={new Error(b.error ?? 'Benchmark failed')} />
        ) : (
          <Field label="Metric" htmlFor="bm-metric" className="w-64">
            <Select id="bm-metric" value={metric} onChange={(e) => setMetric(e.target.value)}>
              {METRICS.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label} ({m.unit})
                </option>
              ))}
            </Select>
          </Field>
        )}
        <div className="mt-2">
          <InlineError error={cancel.error} />
        </div>
      </Card>
      {b.summary && b.summary.length > 0 && (
        <>
          <Card title={`${mdef.label} — mean ± std`} subtitle={`unit: ${mdef.unit} · bars = mean, whiskers = ±1σ, ◆ = best (min) over repetitions`}>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartRows} margin={{ top: 8, right: 16, bottom: 40, left: 12 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-20} textAnchor="end" height={60} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(v: number) => fmtNum(v, 1)} />
                  <Tooltip formatter={(v: number, n) => [`${fmtNum(v, 3)} ${mdef.unit}`, n]} />
                  <Legend verticalAlign="top" height={26} wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="mean" name="mean" isAnimationActive={false}>
                    {chartRows.map((r, i) => (
                      <Cell key={i} fill={ALGO_COLORS[r.algorithm] ?? '#999'} />
                    ))}
                    <ErrorBar dataKey="std" width={8} stroke="#1e293b" />
                  </Bar>
                  <Scatter dataKey="min" name="min" fill="#D55E00" shape="diamond" isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card title="Summary (mean ± std over repetitions)" padded={false}>
            <Table
              testId="benchmark-summary"
              dense
              rows={b.summary}
              rowKey={(_, i) => i}
              caption="Benchmark summary"
              columns={[
                { key: 'd', header: 'Dataset', render: (s) => <span className="text-xs">{String(s.dataset)}</span> },
                { key: 'a', header: 'Algorithm', render: (s) => <AlgoBadge algo={String(s.algorithm)} /> },
                ...METRICS.map((m) => ({
                  key: m.key,
                  header: `${m.label} (${m.unit})`,
                  align: 'right' as const,
                  render: (s: Record<string, unknown>) => (
                    <span className={m.key === metric ? 'font-semibold text-slate-900' : ''}>
                      {fmtNum(s[`${m.key}_mean`], m.key === 'runtime_s' ? 3 : 1)}
                      <span className="text-slate-400"> ± {fmtNum(s[`${m.key}_std`], m.key === 'runtime_s' ? 3 : 1)}</span>
                    </span>
                  ),
                })),
              ]}
            />
          </Card>
        </>
      )}
      {b.stats && b.stats.length > 0 && (
        <Card title="Wilcoxon signed-rank tests" subtitle={`Reference algorithm vs others, metric ${metric} (paired by seed). p < 0.05 ⇒ significant.`} padded={false}>
          {statsRows.length ? (
            <Table
              testId="benchmark-stats"
              dense
              rows={statsRows}
              rowKey={(_, i) => i}
              caption="Wilcoxon tests"
              columns={[
                { key: 'd', header: 'Dataset', render: (s) => <span className="text-xs">{s.dataset}</span> },
                { key: 'r', header: 'Reference', render: (s) => <AlgoBadge algo={s.reference} /> },
                { key: 'v', header: 'Versus', render: (s) => <AlgoBadge algo={s.versus} /> },
                { key: 'n', header: 'n', align: 'right', render: (s) => s.n },
                { key: 'w', header: 'Wins / ties / losses', align: 'right', render: (s) => `${s.wins} / ${s.ties} / ${s.losses}` },
                { key: 'mr', header: 'Mean ref.', align: 'right', render: (s) => fmtNum(s.mean_ref, 2) },
                { key: 'mo', header: 'Mean other', align: 'right', render: (s) => fmtNum(s.mean_other, 2) },
                { key: 'p', header: 'p-value', align: 'right', render: (s) => (s.p_value == null ? 'n/a' : s.p_value < 0.001 ? '< 0.001' : s.p_value.toFixed(3)) },
                { key: 's', header: 'Significant', align: 'center', render: (s) => (s['significant_0.05'] ? <Badge tone="green">yes</Badge> : <Badge>no</Badge>) },
              ]}
            />
          ) : (
            <p className="p-4 text-sm text-slate-500">No statistical tests for this metric.</p>
          )}
        </Card>
      )}
    </div>
  );
}
