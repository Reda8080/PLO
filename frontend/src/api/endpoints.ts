import { apiFetch, buildUrl } from './client';
import type {
  Algorithm,
  Benchmark,
  BenchmarkIn,
  CompareResult,
  ConvergencePoint,
  DashboardSummary,
  Dataset,
  DatasetSummary,
  GenerateDatasetIn,
  Health,
  JsonSchema,
  Mode,
  NetworkGraphData,
  NetworkSummary,
  Page,
  Pareto,
  Run,
  RunCreate,
  SafetyAssessment,
  Schedule,
  Simulation,
  SimulationIn,
  Solution,
  ValidationResult,
  Violation,
} from './types';

export const api = {
  health: () => apiFetch<Health>('/health'),
  dashboard: (mode?: Mode) => apiFetch<DashboardSummary>('/dashboard/summary', { query: { mode } }),

  // datasets
  listDatasets: (mode?: Mode) =>
    apiFetch<Page<DatasetSummary>>('/datasets', { query: { mode, limit: 200 } }),
  getDataset: (id: number, include?: 'vehicles') =>
    apiFetch<Dataset>(`/datasets/${id}`, { query: { include } }),
  generateDataset: (body: GenerateDatasetIn) =>
    apiFetch<Dataset>('/datasets/generate', { method: 'POST', json: body }),
  importDataset: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return apiFetch<Dataset>('/datasets/import', { method: 'POST', body: fd });
  },
  validateDataset: (id: number) => apiFetch<ValidationResult>(`/datasets/${id}/validate`),
  deleteDataset: (id: number) => apiFetch<void>(`/datasets/${id}`, { method: 'DELETE' }),
  datasetFileUrl: (id: number) => buildUrl(`/datasets/${id}/file`),

  // networks
  listNetworks: (mode?: Mode) =>
    apiFetch<Page<NetworkSummary>>('/networks', { query: { mode, limit: 200 } }),
  getNetwork: (id: number) => apiFetch<NetworkSummary>(`/networks/${id}`),
  getGraph: (id: number) => apiFetch<NetworkGraphData>(`/networks/${id}/graph`),

  // algorithms
  listAlgorithms: () => apiFetch<Algorithm[]>('/algorithms'),
  algorithmSchema: (name: string) => apiFetch<JsonSchema>(`/algorithms/${name}/schema`),

  // runs
  createRun: (body: RunCreate) => apiFetch<Run>('/runs', { method: 'POST', json: body }),
  listRuns: (f: { dataset_id?: number; algorithm?: string; status?: string; mode?: Mode; limit?: number } = {}) =>
    apiFetch<Page<Run>>('/runs', { query: { limit: 200, ...f } }),
  getRun: (id: string) => apiFetch<Run>(`/runs/${id}`),
  cancelRun: (id: string) => apiFetch<Run>(`/runs/${id}/cancel`, { method: 'POST' }),
  deleteRun: (id: string) => apiFetch<void>(`/runs/${id}`, { method: 'DELETE' }),
  solutions: (id: string) => apiFetch<Solution[]>(`/runs/${id}/solutions`),
  schedule: (id: string, solutionId?: number | null) =>
    solutionId != null
      ? apiFetch<Schedule>(`/runs/${id}/solutions/${solutionId}/schedule`)
      : apiFetch<Schedule>(`/runs/${id}/schedule`),
  pareto: (id: string) => apiFetch<Pareto>(`/runs/${id}/pareto`),
  convergence: (id: string) => apiFetch<ConvergencePoint[]>(`/runs/${id}/convergence`),
  violations: (id: string, sid: number) => apiFetch<Violation[]>(`/runs/${id}/solutions/${sid}/violations`),

  // safety
  assessSafety: (dataset_id: number, solution_id: number) =>
    apiFetch<SafetyAssessment>('/safety/assess', { method: 'POST', json: { dataset_id, solution_id } }),
  safetyConstraints: () => apiFetch<Record<string, string>>('/safety/constraints'),

  // simulations
  createSimulation: (body: SimulationIn) => apiFetch<Simulation>('/simulations', { method: 'POST', json: body }),
  listSimulations: (solution_id: number) => apiFetch<Simulation[]>('/simulations', { query: { solution_id } }),
  getSimulation: (id: string) => apiFetch<Simulation>(`/simulations/${id}`),

  // benchmarks
  listBenchmarks: () => apiFetch<Benchmark[]>('/benchmarks'),
  getBenchmark: (id: string) => apiFetch<Benchmark>(`/benchmarks/${id}`),
  createBenchmark: (body: BenchmarkIn) => apiFetch<Benchmark>('/benchmarks', { method: 'POST', json: body }),
  cancelBenchmark: (id: string) => apiFetch<Benchmark>(`/benchmarks/${id}/cancel`, { method: 'POST' }),

  // compare & export
  compare: (ids: string[]) => apiFetch<CompareResult>('/compare', { query: { run_ids: ids.join(',') } }),
  exportRunUrl: (id: string, format: 'csv' | 'json', solutionId?: number | null) =>
    buildUrl(`/export/runs/${id}`, { format, solution_id: solutionId ?? undefined }),
  exportBenchmarkUrl: (id: string, format: 'csv' | 'json') => buildUrl(`/export/benchmarks/${id}`, { format }),
};
