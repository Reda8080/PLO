import type { Run, RunCreate } from '../../api/types';

/** Build a POST /runs payload reproducing a previous run (same params, objectives and seed). */
export function rerunPayload(r: Run): RunCreate {
  return {
    dataset_id: r.dataset_id,
    algorithm: r.algorithm,
    params: r.params,
    objectives: r.objectives,
    seed: r.seed,
    infeasible_policy: r.infeasible_policy,
    label: r.label ? `${r.label} (re-run)` : null,
  };
}
