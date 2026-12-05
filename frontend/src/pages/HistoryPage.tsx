import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/endpoints';
import { qk } from '../api/queryKeys';
import type { Mode, Run } from '../api/types';
import { PageHeader } from '../components/layout/AppShell';
import { Button, Card, EmptyState, ErrorState, Field, InlineError, LoadingState, Modal, Select } from '../components/ui';
import { Icon } from '../components/ui/Icon';
import { rerunPayload } from '../features/runs/rerun';
import { RunsTable } from '../features/runs/RunsTable';
import { shortId } from '../lib/format';
import { useMode } from '../store/uiStore';

export function HistoryPage() {
  const current = useMode();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [mode, setMode] = useState<Mode | ''>(current);
  const [algorithm, setAlgorithm] = useState('');
  const [status, setStatus] = useState('');
  const [toDelete, setToDelete] = useState<Run | null>(null);
  const filters = { mode: mode || undefined, algorithm: algorithm || undefined, status: status || undefined };
  const q = useQuery({
    queryKey: qk.runs(filters),
    queryFn: () => api.listRuns(filters),
    refetchInterval: (query) => (query.state.data?.items.some((r) => r.status === 'running' || r.status === 'queued') ? 2500 : false),
  });
  const algos = useQuery({ queryKey: qk.algorithms, queryFn: api.listAlgorithms, staleTime: Infinity });
  const rerun = useMutation({
    mutationFn: (r: Run) => api.createRun(rerunPayload(r)),
    onSuccess: (n) => {
      qc.invalidateQueries({ queryKey: ['runs'] });
      navigate(`/runs/${n.id}`);
    },
  });
  const cancel = useMutation({ mutationFn: (r: Run) => api.cancelRun(r.id), onSuccess: () => qc.invalidateQueries({ queryKey: ['runs'] }) });
  const del = useMutation({
    mutationFn: (r: Run) => api.deleteRun(r.id),
    onSuccess: () => {
      setToDelete(null);
      qc.invalidateQueries({ queryKey: ['runs'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['datasets'] });
    },
  });
  return (
    <div className="space-y-5">
      <PageHeader title="Run history" description="All optimization runs. Re-run reproduces a run with identical parameters, objectives and seed." />
      <Card>
        <div className="grid gap-3 sm:grid-cols-3 lg:max-w-3xl">
          <Field label="Mode" htmlFor="h-mode">
            <Select id="h-mode" value={mode} onChange={(e) => setMode(e.target.value as Mode | '')}>
              <option value="">All modes</option>
              <option value="railway">Railway</option>
              <option value="urban">Urban</option>
            </Select>
          </Field>
          <Field label="Algorithm" htmlFor="h-algo">
            <Select id="h-algo" value={algorithm} onChange={(e) => setAlgorithm(e.target.value)}>
              <option value="">All algorithms</option>
              {algos.data?.map((a) => (
                <option key={a.name} value={a.name}>
                  {a.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Status" htmlFor="h-status">
            <Select id="h-status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All statuses</option>
              {['queued', 'running', 'completed', 'cancelled', 'failed'].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Card>
      <InlineError error={rerun.error ?? cancel.error} />
      <Card padded={false} title={q.data ? `${q.data.total} runs` : 'Runs'}>
        {q.isLoading ? (
          <LoadingState />
        ) : q.isError ? (
          <div className="p-4">
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          </div>
        ) : !q.data?.items.length ? (
          <div className="p-4">
            <EmptyState title="No runs match the filters" />
          </div>
        ) : (
          <RunsTable
            runs={q.data.items}
            showMode
            actions={(r) => (
              <span className="flex justify-end gap-1">
                {(r.status === 'running' || r.status === 'queued') && (
                  <Button size="sm" variant="ghost" onClick={() => cancel.mutate(r)} aria-label={`Cancel run ${shortId(r.id)}`}>
                    <Icon name="stop" />
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => rerun.mutate(r)} aria-label={`Re-run ${shortId(r.id)}`} title="Re-run with same params & seed">
                  <Icon name="refresh" />
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setToDelete(r)} aria-label={`Delete run ${shortId(r.id)}`} title="Delete">
                  <Icon name="trash" />
                </Button>
              </span>
            )}
          />
        )}
      </Card>
      <Modal
        open={toDelete != null}
        onClose={() => setToDelete(null)}
        title="Delete run"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setToDelete(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={del.isPending} onClick={() => toDelete && del.mutate(toDelete)}>
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Delete run <span className="font-mono">{toDelete && shortId(toDelete.id)}</span> ({toDelete?.algorithm}) and all its solutions? This cannot be undone.
        </p>
        <div className="mt-2">
          <InlineError error={del.error} />
        </div>
      </Modal>
    </div>
  );
}
