import clsx from 'clsx';
import type { ObjectiveConfig, ObjectiveName, Strategy } from '../../api/types';
import { OBJECTIVES } from '../../api/types';
import { Input } from '../../components/ui';
import { OBJECTIVE_LABEL } from '../../lib/format';

const STRATEGIES: { id: Strategy; label: string; help: string }[] = [
  { id: 'pareto', label: 'Pareto front', help: 'External archive of non-dominated solutions (MOHHO only)' },
  { id: 'weighted', label: 'Weighted sum', help: 'Minimise Σ wᵢ·fᵢ (normalised by the FCFS reference)' },
  { id: 'epsilon', label: 'ε-constraint', help: 'Minimise the first enabled objective subject to fᵢ ≤ εᵢ' },
];

export function ObjectiveConfigPanel({
  value,
  onChange,
  multi,
  error,
  disabled,
}: {
  value: ObjectiveConfig;
  onChange: (v: ObjectiveConfig) => void;
  multi: boolean;
  error?: string | null;
  disabled?: boolean;
}) {
  const setTerm = (o: ObjectiveName, patch: Partial<ObjectiveConfig[ObjectiveName]>) =>
    onChange({ ...value, [o]: { ...value[o], ...patch } });
  return (
    <div className="space-y-4" data-testid="objective-panel">
      <fieldset>
        <legend className="mb-2 text-xs font-medium text-slate-700">Strategy</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {STRATEGIES.map((s) => {
            const allowed = multi ? s.id === 'pareto' : s.id !== 'pareto';
            return (
              <label
                key={s.id}
                className={clsx(
                  'flex cursor-pointer flex-col rounded-md border px-3 py-2 text-sm',
                  value.strategy === s.id ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500' : 'border-slate-200 bg-white',
                  !allowed && 'cursor-not-allowed opacity-40',
                )}
              >
                <span className="flex items-center gap-2 font-medium text-slate-800">
                  <input
                    type="radio"
                    name="strategy"
                    value={s.id}
                    checked={value.strategy === s.id}
                    disabled={!allowed || disabled}
                    onChange={() => onChange({ ...value, strategy: s.id })}
                    className="text-brand-500 focus:ring-brand-500"
                  />
                  {s.label}
                </span>
                <span className="mt-0.5 text-xs text-slate-500">{s.help}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <table className="w-full text-sm">
        <caption className="sr-only">Objective configuration</caption>
        <thead>
          <tr className="text-left text-xs text-slate-500">
            <th className="py-1 font-medium">Objective</th>
            <th className="w-28 py-1 font-medium">Weight w</th>
            <th className="w-36 py-1 font-medium">Bound ε</th>
          </tr>
        </thead>
        <tbody>
          {OBJECTIVES.map((o) => {
            const t = value[o];
            return (
              <tr key={o} className="border-t border-slate-100">
                <td className="py-2 pr-2">
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      data-testid={`objective-${o}`}
                      checked={t.enabled}
                      disabled={disabled}
                      onChange={(e) => setTerm(o, { enabled: e.target.checked })}
                      className="h-4 w-4 rounded border-slate-300 text-brand-500 focus:ring-brand-500"
                    />
                    <span className={clsx(!t.enabled && 'text-slate-400')}>{OBJECTIVE_LABEL[o]}</span>
                  </label>
                </td>
                <td className="py-2 pr-2">
                  <Input
                    aria-label={`${o} weight`}
                    type="number"
                    min={0}
                    max={100}
                    step="any"
                    value={t.weight}
                    disabled={disabled || !t.enabled || value.strategy !== 'weighted'}
                    onChange={(e) => setTerm(o, { weight: Number(e.target.value) })}
                  />
                </td>
                <td className="py-2">
                  <Input
                    aria-label={`${o} epsilon`}
                    type="number"
                    min={0}
                    step="any"
                    placeholder="none"
                    value={t.epsilon ?? ''}
                    disabled={disabled || !t.enabled || value.strategy !== 'epsilon'}
                    onChange={(e) => setTerm(o, { epsilon: e.target.value === '' ? null : Number(e.target.value) })}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {error && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-800">
          {error}
        </p>
      )}
      <p className="text-xs text-slate-500">
        Hard safety constraints (HC-1…HC-10) are always enforced and never traded against time; f₂/f₃ are model-based risk indicators.
      </p>
    </div>
  );
}
