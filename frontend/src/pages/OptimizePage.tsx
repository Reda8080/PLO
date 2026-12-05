import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/endpoints';
import { qk } from '../api/queryKeys';
import type { ObjectiveConfig } from '../api/types';
import { PageHeader } from '../components/layout/AppShell';
import { Badge, Button, Card, ErrorState, Field, InlineError, Input, LoadingState, Select } from '../components/ui';
import { Icon } from '../components/ui/Icon';
import { DatasetPicker } from '../features/datasets/DatasetPicker';
import { coerceObjectives, defaultObjectives, validateObjectives } from '../features/optimization/objectives';
import { ObjectiveConfigPanel } from '../features/optimization/ObjectiveConfigPanel';
import { ParamsForm } from '../features/optimization/ParamsForm';
import { cleanParams, defaultValues, validateParams, type ParamValues } from '../features/optimization/schemaForm';
import { RunsTable } from '../features/runs/RunsTable';
import { useMode } from '../store/uiStore';

const KIND_TONE = { single: 'blue', multi: 'green', baseline: 'neutral' } as const;

export function OptimizePage() {
  const mode = useMode();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [search] = useSearchParams();
  const [datasetId, setDatasetId] = useState<number | null>(search.get('dataset') ? Number(search.get('dataset')) : null);
  const [algorithm, setAlgorithm] = useState<string>(search.get('algorithm') ?? 'dhho');
  const [values, setValues] = useState<ParamValues>({});
  const [objectives, setObjectives] = useState<ObjectiveConfig>(defaultObjectives(false));
  const [seed, setSeed] = useState(42);
  const [policy, setPolicy] = useState<'repair' | 'reject'>('repair');
  const [label, setLabel] = useState('');

  const algos = useQuery({ queryKey: qk.algorithms, queryFn: api.listAlgorithms, staleTime: Infinity });
  const algo = algos.data?.find((a) => a.name === algorithm);
  const multi = algo?.kind === 'multi';
  const schema = useQuery({ queryKey: qk.algorithmSchema(algorithm), queryFn: () => api.algorithmSchema(algorithm), staleTime: Infinity });

  useEffect(() => {
    if (schema.data) setValues(defaultValues(schema.data));
  }, [schema.data]);
  useEffect(() => {
    if (algo) setObjectives((o) => coerceObjectives(o, algo.kind === 'multi'));
  }, [algo]);

  const paramErrors = useMemo(() => (schema.data ? validateParams(schema.data, values) : {}), [schema.data, values]);
  const objError = validateObjectives(objectives, multi);
  const valid = !!datasetId && !!schema.data && Object.keys(paramErrors).length === 0 && !objError && seed >= 0 && Number.isInteger(seed);

  const runs = useQuery({
    queryKey: qk.runs({ dataset_id: datasetId, limit: 8 }),
    queryFn: () => api.listRuns({ dataset_id: datasetId as number, limit: 8 }),
    enabled: datasetId != null,
    refetchInterval: (q) => (q.state.data?.items.some((r) => r.status === 'running' || r.status === 'queued') ? 2000 : false),
  });

  const start = useMutation({
    mutationFn: () =>
      api.createRun({
        dataset_id: datasetId as number,
        algorithm,
        params: cleanParams(schema.data!, values),
        objectives,
        seed,
        infeasible_policy: policy,
        label: label.trim() || null,
      }),
    onSuccess: (run) => {
      qc.invalidateQueries({ queryKey: ['runs'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      navigate(`/runs/${run.id}`);
    },
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Optimization"
        description="Configure and launch a scheduling optimization. Hard safety constraints are always enforced; objectives trade delay against model-based risk."
      />
      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <div className="space-y-5">
          <Card title="1 · Dataset">
            <DatasetPicker mode={mode} value={datasetId} onChange={setDatasetId} />
          </Card>
          <Card title="2 · Algorithm">
            {algos.isLoading ? (
              <LoadingState />
            ) : algos.isError ? (
              <ErrorState error={algos.error} onRetry={() => algos.refetch()} />
            ) : (
              <div role="radiogroup" aria-label="Algorithm" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {algos.data?.map((a) => (
                  <label
                    key={a.name}
                    className={clsx(
                      'flex cursor-pointer flex-col gap-1 rounded-md border p-3 transition-colors focus-within:ring-2 focus-within:ring-brand-500',
                      algorithm === a.name ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500' : 'border-slate-200 hover:border-slate-300',
                    )}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="algorithm"
                          value={a.name}
                          checked={algorithm === a.name}
                          onChange={() => setAlgorithm(a.name)}
                          className="text-brand-500 focus:ring-brand-500"
                          data-testid={`algo-${a.name}`}
                        />
                        <span className="text-sm font-semibold text-slate-800">{a.label}</span>
                      </span>
                      <Badge tone={KIND_TONE[a.kind as keyof typeof KIND_TONE] ?? 'neutral'}>{a.kind}</Badge>
                    </span>
                    <span className="pl-6 text-xs text-slate-500">{a.description}</span>
                  </label>
                ))}
              </div>
            )}
          </Card>
          <Card title="3 · Parameters" subtitle={`Rendered from the ${algo?.label ?? algorithm} JSON schema`}>
            {schema.isLoading ? (
              <LoadingState />
            ) : schema.isError || !schema.data ? (
              <ErrorState error={schema.error} onRetry={() => schema.refetch()} />
            ) : (
              <ParamsForm schema={schema.data} values={values} onChange={setValues} errors={paramErrors} />
            )}
          </Card>
          <Card title="4 · Objectives" subtitle={multi ? 'MOHHO builds a Pareto front over ≥ 2 objectives' : 'Single-objective search: weighted sum or ε-constraint'}>
            <ObjectiveConfigPanel value={objectives} onChange={setObjectives} multi={multi} error={objError} />
          </Card>
        </div>
        <div className="space-y-5">
          <Card title="5 · Run controls" className="xl:sticky xl:top-0">
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (valid) start.mutate();
              }}
            >
              <Field label="Random seed" htmlFor="opt-seed" hint="Same seed + params ⇒ reproducible result">
                <Input id="opt-seed" type="number" min={0} step={1} value={seed} onChange={(e) => setSeed(Number(e.target.value))} data-testid="seed-input" />
              </Field>
              <Field label="Infeasible solutions" htmlFor="opt-policy">
                <Select id="opt-policy" value={policy} onChange={(e) => setPolicy(e.target.value as 'repair' | 'reject')}>
                  <option value="repair">Repair (shift times until all hard constraints hold)</option>
                  <option value="reject">Reject (penalise infeasible candidates)</option>
                </Select>
              </Field>
              <Field label="Label (optional)" htmlFor="opt-label">
                <Input id="opt-label" value={label} maxLength={200} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. peak-hour test" />
              </Field>
              {!valid && schema.data && (
                <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900" role="alert">
                  {!datasetId ? 'Select a dataset.' : objError ?? (Object.keys(paramErrors).length ? 'Fix the highlighted parameters.' : 'Invalid configuration.')}
                </p>
              )}
              <InlineError error={start.error} />
              <Button type="submit" className="w-full" icon={<Icon name="play" />} loading={start.isPending} disabled={!valid} data-testid="start-run">
                Start optimization
              </Button>
              <p className="text-xs text-slate-500">The run executes on the server; you will be taken to the run page with live progress.</p>
            </form>
          </Card>
        </div>
      </div>
      {datasetId != null && (
        <Card title="Recent runs on this dataset" padded={false}>
          {runs.data?.items.length ? (
            <RunsTable runs={runs.data.items} />
          ) : (
            <p className="p-4 text-sm text-slate-500">{runs.isLoading ? 'Loading…' : 'No runs yet for this dataset.'}</p>
          )}
        </Card>
      )}
    </div>
  );
}
