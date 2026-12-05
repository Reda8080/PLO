import type { ObjectiveConfig, Strategy } from '../../api/types';
import { OBJECTIVES } from '../../api/types';

export const defaultObjectives = (multi = false): ObjectiveConfig => ({
  time: { enabled: true, weight: 1, epsilon: null },
  safety: { enabled: multi, weight: 1, epsilon: null },
  security: { enabled: false, weight: 1, epsilon: null },
  strategy: multi ? 'pareto' : 'weighted',
});

export function enabledObjectives(cfg: ObjectiveConfig) {
  return OBJECTIVES.filter((o) => cfg[o].enabled);
}

/** Validation rules mirroring the backend (MOHHO ≥ 2 objectives, pareto only for multi-objective). */
export function validateObjectives(cfg: ObjectiveConfig, multi: boolean): string | null {
  const n = enabledObjectives(cfg).length;
  if (n === 0) return 'Enable at least one objective.';
  if (multi && n < 2) return 'MOHHO needs at least two enabled objectives.';
  if (!multi && cfg.strategy === 'pareto') return 'Pareto strategy is only available for the multi-objective algorithm.';
  for (const o of OBJECTIVES) {
    const t = cfg[o];
    if (t.enabled && (t.weight < 0 || t.weight > 100 || Number.isNaN(t.weight))) return `Weight of ${o} must be within 0–100.`;
    if (t.epsilon != null && t.epsilon < 0) return `ε of ${o} must be ≥ 0.`;
  }
  return null;
}

/** Adapt an objective config when switching algorithm family. */
export function coerceObjectives(cfg: ObjectiveConfig, multi: boolean): ObjectiveConfig {
  const next = { ...cfg };
  if (multi) {
    next.strategy = 'pareto' as Strategy;
    if (enabledObjectives(next).length < 2) {
      next.time = { ...next.time, enabled: true };
      next.safety = { ...next.safety, enabled: true };
    }
  } else if (next.strategy === 'pareto') {
    next.strategy = 'weighted';
  }
  return next;
}
