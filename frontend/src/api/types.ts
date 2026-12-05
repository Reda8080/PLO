/**
 * Hand-maintained API types matching the HawkFlow FastAPI responses (base /api/v1).
 * The full generated OpenAPI schema lives in ./schema.d.ts (`npm run gen:api`).
 */
export type Mode = 'railway' | 'urban';
export type ObjectiveName = 'time' | 'safety' | 'security';
export const OBJECTIVES: ObjectiveName[] = ['time', 'safety', 'security'];
export type RunStatus = 'queued' | 'running' | 'completed' | 'cancelled' | 'failed';
export const TERMINAL_STATUSES: RunStatus[] = ['completed', 'cancelled', 'failed'];

export interface Page<T> {
  items: T[];
  total: number;
}

export interface Health {
  status: string;
  version: string;
  db: string;
}

export interface RunSummaryMetrics {
  total_weighted_delay_s?: number;
  avg_delay_s?: number;
  max_delay_s?: number;
  n_delayed?: number;
  punctuality_pct?: number;
  total_waiting_s?: number;
  resource_utilization?: Record<string, number>;
  safety_compliance_pct?: number;
  n_violations?: number;
  constraints_checked?: number;
  min_headway_margin_s?: number;
  near_minimum_separations?: number;
  crowding_peak_vehicles?: number;
  security_top_nodes?: Record<string, number>;
  final_delay_by_vehicle?: Record<string, number>;
  metric_basis?: string;
  f_time?: number;
  f_safety?: number;
  f_security?: number;
  [k: string]: unknown;
}

export interface ObjectiveTerm {
  enabled: boolean;
  weight: number;
  epsilon: number | null;
}
export type Strategy = 'pareto' | 'weighted' | 'epsilon';
export interface ObjectiveConfig {
  time: ObjectiveTerm;
  safety: ObjectiveTerm;
  security: ObjectiveTerm;
  strategy: Strategy;
}

export interface ProgressEvent {
  type: 'progress' | 'completed' | 'failed' | 'cancelled' | 'status' | 'log';
  run_id: string;
  iteration?: number;
  max_iterations?: number;
  evals?: number;
  best?: Partial<Record<ObjectiveName, number>>;
  archive_size?: number | null;
  hypervolume?: number | null;
  elapsed_s?: number;
  eta_s?: number | null;
  progress?: number;
  message?: string | null;
  status?: string;
}

export interface Run {
  id: string;
  dataset_id: number;
  dataset_name?: string | null;
  mode?: Mode | null;
  algorithm: string;
  params: Record<string, unknown>;
  objectives: ObjectiveConfig;
  seed: number;
  infeasible_policy: 'repair' | 'reject';
  status: RunStatus;
  progress: number;
  label: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  runtime_s: number | null;
  evals: number | null;
  iterations: number | null;
  error: string | null;
  engine_version: string;
  objective_names: ObjectiveName[] | null;
  reference_objectives: Partial<Record<ObjectiveName, number>> | null;
  hypervolume: number | null;
  summary: RunSummaryMetrics | null;
  last_event?: ProgressEvent | null;
}

export interface RunCreate {
  dataset_id: number;
  algorithm: string;
  params: Record<string, unknown>;
  objectives: ObjectiveConfig;
  seed: number;
  infeasible_policy: 'repair' | 'reject';
  label?: string | null;
}

export interface DashboardSummary {
  counts: {
    networks: number;
    datasets: number;
    runs: number;
    running: number;
    benchmarks: number;
    vehicles: number;
  };
  last_kpis: {
    run_id: string;
    algorithm: string;
    dataset_name: string;
    punctuality_pct?: number;
    avg_delay_s?: number;
    total_weighted_delay_s?: number;
    safety_compliance_pct?: number;
    f_safety?: number;
    f_security?: number;
  } | null;
  recent_runs: Run[];
  runs_by_algorithm: Record<string, number>;
  metric_basis?: string;
}

export interface DatasetSummary {
  id: number;
  network_id: number;
  name: string;
  mode: Mode;
  source: string;
  description: string;
  synthetic: boolean;
  horizon_s: number;
  n_vehicles: number;
  n_runs: number;
  created_at: string;
}

export interface VehicleType {
  code: string;
  name: string;
  speed_mps: number;
  priority_weight: number;
  capacity: number;
}
export interface RouteStop {
  node: string;
  planned_arrival_s: number | null;
  planned_departure_s: number | null;
  min_dwell_s: number;
  commercial: boolean;
}
export interface Vehicle {
  code: string;
  type: string;
  release_s: number;
  occupancy: number;
  route: RouteStop[];
}

export interface Dataset extends DatasetSummary {
  rules: Record<string, number>;
  generator_params?: Record<string, unknown> | null;
  vehicle_types?: VehicleType[] | null;
  vehicles?: Vehicle[] | null;
  time_of_day_factors?: [number, number, number][] | null;
  warnings: string[];
}

export interface GenerateDatasetIn {
  mode: Mode;
  size: 'tiny' | 'small' | 'medium' | 'large';
  n_vehicles?: number | null;
  perturbation: 'none' | 'low' | 'medium' | 'high';
  seed: number;
  name?: string | null;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface NetworkSummary {
  id: number;
  name: string;
  mode: Mode;
  description: string;
  n_nodes: number;
  n_links: number;
  n_datasets: number;
  created_at: string;
}

export interface GraphNode {
  id: string;
  label: string;
  kind: string;
  x: number;
  y: number;
  /** Optional WGS84 coordinates (map view). */
  lat?: number | null;
  lon?: number | null;
  security_risk: number;
  resources: string[];
}
export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  single_track: boolean;
  length_m: number;
  capacity: number;
  headway_s: number;
  safety_risk: number;
  security_risk: number;
}
export interface NetworkGraphData {
  network_id: number;
  mode: Mode;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface Algorithm {
  name: string;
  label: string;
  kind: 'single' | 'multi' | 'baseline' | string;
  description: string;
}

export interface JsonSchemaProperty {
  type?: string;
  title?: string;
  description?: string;
  default?: unknown;
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  exclusiveMaximum?: number;
  pattern?: string;
  enum?: unknown[];
  items?: { type?: string; enum?: unknown[] };
  anyOf?: JsonSchemaProperty[];
}
export interface JsonSchema {
  title?: string;
  type?: string;
  properties: Record<string, JsonSchemaProperty>;
  required?: string[];
  additionalProperties?: boolean;
}

export interface Solution {
  id: number;
  rank: number;
  is_pareto: boolean;
  objectives: Record<ObjectiveName, number>;
  feasible: boolean;
  repaired: boolean;
  metrics: RunSummaryMetrics;
}

export interface ScheduleEntry {
  vehicle: string;
  vehicle_type: string;
  stop_seq: number;
  node: string;
  resource: string;
  link: string | null;
  arrival_s: number;
  departure_s: number;
  delay_s: number;
  planned_arrival_s?: number | null;
  planned_departure_s?: number | null;
}

export interface TimeDistance {
  stations: { node: string; name: string; d: number }[];
  series: { vehicle: string; type: string; points: { t: number; d: number }[]; delayed: boolean }[];
}

export interface Schedule {
  run_id: string;
  solution: Solution;
  mode: Mode;
  entries: ScheduleEntry[];
  time_distance: TimeDistance | null;
  headways: Record<string, Record<string, number[]>> | null;
}

export interface ParetoPoint {
  solution_id: number;
  rank: number;
  f: Record<ObjectiveName, number>;
  knee: boolean;
}
export interface Pareto {
  run_id: string;
  objectives: ObjectiveName[];
  points: ParetoPoint[];
  hypervolume: number | null;
  reference_objectives: Partial<Record<ObjectiveName, number>> | null;
}

export interface ConvergencePoint {
  iteration: number;
  evals: number;
  best: Partial<Record<ObjectiveName, number>>;
  best_scalar: number;
  mean_scalar: number;
  archive_size: number | null;
  hypervolume: number | null;
  elapsed_s: number;
}

export interface Violation {
  code: string;
  vehicles: string[];
  resource: string | null;
  time_s: number;
  magnitude_s: number;
  message: string;
}

export interface SafetyAssessment {
  feasible: boolean;
  violations: Violation[];
  constraints_checked: number;
  indicators: {
    compliance_pct?: number;
    safety_risk?: number;
    headway_margin_deficit?: number;
    min_headway_margin_s?: number;
    near_minimum_separations?: number;
    crowding_vehicle_s?: number;
    crowding_peak_vehicles?: number;
    security_risk?: number;
    security_top_nodes?: Record<string, number>;
    violations_by_code?: Record<string, number>;
    [k: string]: unknown;
  };
  metric_basis: string;
  disclaimer: string;
}

export interface SimulationIn {
  solution_id: number;
  replications: number;
  seed: number;
  dist: 'exponential' | 'lognormal' | 'none';
  running_mean_s: number;
  dwell_mean_s: number;
  p_incident: number;
  incident_mean_s: number;
}
export interface Simulation {
  id: string;
  solution_id: number;
  params: Record<string, unknown>;
  seed: number;
  replications: number;
  status: RunStatus;
  metrics: Record<string, number> | null;
  per_vehicle: Record<string, number> | null;
  error: string | null;
  created_at: string;
  metric_basis: string;
  /** Stop-level event trace of replication 1 (only on GET /simulations/{id}). */
  trace?: { vehicle: string; stop: number; node: string; arrival_s: number; departure_s: number }[] | null;
}

export type BenchmarkAlgorithm = 'fcfs' | 'hho' | 'ga' | 'dhho';
export interface BenchmarkIn {
  name: string;
  dataset_ids: number[];
  algorithms: BenchmarkAlgorithm[];
  repetitions: number;
  max_evals: number;
  base_seed: number;
}
export interface BenchmarkStat {
  dataset: string;
  reference: string;
  versus: string;
  metric: string;
  n: number;
  wins: number;
  ties: number;
  losses: number;
  p_value: number | null;
  'significant_0.05'?: boolean;
  mean_ref?: number;
  mean_other?: number;
}
export interface Benchmark {
  id: string;
  name: string;
  dataset_ids: number[];
  algorithms: string[];
  repetitions: number;
  max_evals: number;
  base_seed: number;
  status: RunStatus;
  progress: number;
  summary: (Record<string, number | string> & { dataset: string; algorithm: string })[] | null;
  stats: BenchmarkStat[] | null;
  results?: Record<string, unknown>[] | null;
  error: string | null;
  created_at: string;
  finished_at: string | null;
}

export interface CompareRun {
  run_id: string;
  algorithm: string;
  label: string | null;
  dataset_id: number;
  dataset_name: string;
  seed: number;
  runtime_s: number | null;
  evals: number | null;
  status: string;
  f_time?: number;
  f_safety?: number;
  f_security?: number;
  [k: string]: unknown;
}
export interface CompareResult {
  runs: CompareRun[];
  vehicles: { vehicle: string; delays: Record<string, number>; delta_vs_baseline: Record<string, number> }[];
}

export interface ApiErrorBody {
  code: string;
  message: string;
  details: unknown[];
  request_id?: string | null;
}
