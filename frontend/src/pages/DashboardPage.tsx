import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api/endpoints';
import { qk } from '../api/queryKeys';
import { PageHeader } from '../components/layout/AppShell';
import { Button, Card, EmptyState, ErrorState, LoadingState, ModelBasedBadge, StatCard } from '../components/ui';
import { Icon } from '../components/ui/Icon';
import { GenerateDatasetDialog } from '../features/datasets/GenerateDatasetDialog';
import { RunsTable } from '../features/runs/RunsTable';
import { fmtDelay, fmtNum } from '../lib/format';
import { ALGO_COLORS } from '../lib/palette';
import { useMode } from '../store/uiStore';

export function DashboardPage() {
  const mode = useMode();
  const navigate = useNavigate();
  const [genOpen, setGenOpen] = useState(false);
  const q = useQuery({
    queryKey: qk.dashboard(mode),
    queryFn: () => api.dashboard(mode),
    refetchInterval: (query) => ((query.state.data?.counts.running ?? 0) > 0 ? 3000 : 15000),
  });
  const d = q.data;
  const byAlgo = Object.entries(d?.runs_by_algorithm ?? {}).map(([algorithm, n]) => ({ algorithm, n }));
  return (
    <div className="space-y-5">
      <PageHeader
        title={`Dashboard — ${mode === 'railway' ? 'Railway' : 'Urban'} mode`}
        description="Overview of networks, datasets and optimization runs for the selected transport mode."
        actions={
          <>
            <Button variant="secondary" icon={<Icon name="plus" />} onClick={() => setGenOpen(true)} data-testid="quick-generate">
              Generate dataset
            </Button>
            <Button icon={<Icon name="optimize" />} onClick={() => navigate('/optimize')}>
              New optimization
            </Button>
          </>
        }
      />
      {q.isLoading ? (
        <LoadingState />
      ) : q.isError || !d ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6" data-testid="kpi-counts">
            <StatCard label="Networks" value={d.counts.networks} />
            <StatCard label="Datasets" value={d.counts.datasets} />
            <StatCard label="Vehicles" value={d.counts.vehicles} hint="across datasets" />
            <StatCard label="Runs" value={d.counts.runs} />
            <StatCard label="Running" value={d.counts.running} tone={d.counts.running ? 'good' : 'default'} />
            <StatCard label="Benchmarks" value={d.counts.benchmarks} />
          </div>
          <div className="grid gap-4 xl:grid-cols-3">
            <Card
              className="xl:col-span-2"
              title="Latest completed run"
              subtitle={d.last_kpis ? `${d.last_kpis.algorithm.toUpperCase()} on ${d.last_kpis.dataset_name}` : undefined}
              actions={
                d.last_kpis && (
                  <Link to={`/runs/${d.last_kpis.run_id}`} className="text-sm font-medium text-brand-600 hover:underline">
                    Open run →
                  </Link>
                )
              }
            >
              {d.last_kpis ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                    <StatCard label="Punctuality" value={fmtNum(d.last_kpis.punctuality_pct, 1)} unit="%" />
                    <StatCard label="Average delay" value={fmtDelay(d.last_kpis.avg_delay_s)} />
                    <StatCard label="Weighted delay f₁" value={fmtNum(d.last_kpis.total_weighted_delay_s, 0)} unit="s" />
                    <StatCard label="Safety compliance" value={fmtNum(d.last_kpis.safety_compliance_pct, 1)} unit="%" tone="good" />
                    <StatCard label="Safety risk f₂" value={fmtNum(d.last_kpis.f_safety, 2)} unit="index" />
                    <StatCard label="Security exposure f₃" value={fmtNum(d.last_kpis.f_security, 1)} unit="index" />
                  </div>
                  <ModelBasedBadge />
                </div>
              ) : (
                <EmptyState
                  title="No completed runs yet"
                  description="Start an optimization to see KPIs here."
                  action={<Button onClick={() => navigate('/optimize')}>New optimization</Button>}
                />
              )}
            </Card>
            <Card title="Runs by algorithm" subtitle="Number of runs (current mode)">
              {byAlgo.length ? (
                <div className="h-60" aria-label="Runs by algorithm chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={byAlgo} margin={{ top: 8, right: 8, bottom: 4, left: -16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="algorithm" tick={{ fontSize: 11 }} tickFormatter={(v: string) => v.toUpperCase()} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(v: number) => [`${v} runs`, 'count']} />
                      <Bar dataKey="n" isAnimationActive={false} radius={[3, 3, 0, 0]}>
                        {byAlgo.map((r) => (
                          <Cell key={r.algorithm} fill={ALGO_COLORS[r.algorithm] ?? '#999'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyState title="No runs" />
              )}
            </Card>
          </div>
          <Card
            title="Recent runs"
            padded={false}
            actions={
              <Link to="/history" className="text-sm font-medium text-brand-600 hover:underline">
                View all →
              </Link>
            }
          >
            {d.recent_runs.length ? (
              <RunsTable runs={d.recent_runs} />
            ) : (
              <div className="p-4">
                <EmptyState title="No runs yet" description="Runs you start appear here." />
              </div>
            )}
          </Card>
          <div className="grid gap-4 md:grid-cols-3">
            <QuickAction to="/datasets" icon="datasets" title="Manage datasets" text="Generate, import, validate and inspect vehicle missions." />
            <QuickAction to={`/${mode}`} icon={mode === 'railway' ? 'railway' : 'urban'} title={`${mode === 'railway' ? 'Railway' : 'Urban'} workspace`} text="Network, timetable and the latest optimized schedule." />
            <QuickAction to="/compare" icon="compare" title="Compare runs" text="DHHO / MOHHO vs FCFS, GA and standard HHO baselines." />
          </div>
        </>
      )}
      <GenerateDatasetDialog open={genOpen} onClose={() => setGenOpen(false)} mode={mode} onCreated={(ds) => navigate(`/datasets/${ds.id}`)} />
    </div>
  );
}

function QuickAction({ to, icon, title, text }: { to: string; icon: Parameters<typeof Icon>[0]['name']; title: string; text: string }) {
  return (
    <Link to={to} className="group flex gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm transition hover:border-brand-200 hover:shadow">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-600">
        <Icon name={icon} className="h-5 w-5" />
      </span>
      <span>
        <span className="block text-sm font-semibold text-slate-800 group-hover:text-brand-700">{title}</span>
        <span className="block text-xs text-slate-500">{text}</span>
      </span>
    </Link>
  );
}
