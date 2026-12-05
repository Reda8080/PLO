import clsx from 'clsx';
import type { Mode } from '../../api/types';
import { useUiStore } from '../../store/uiStore';

const MODES: { id: Mode; label: string }[] = [
  { id: 'railway', label: 'Railway' },
  { id: 'urban', label: 'Urban' },
];

/** Global railway / urban mode switch (persisted in localStorage via zustand). */
export function ModeSwitch() {
  const mode = useUiStore((s) => s.mode);
  const setMode = useUiStore((s) => s.setMode);
  return (
    <div role="radiogroup" aria-label="Transport mode" className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-0.5">
      {MODES.map((m) => (
        <button
          key={m.id}
          type="button"
          role="radio"
          aria-checked={mode === m.id}
          onClick={() => setMode(m.id)}
          className={clsx(
            'rounded-md px-3 py-1 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
            mode === m.id ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600 hover:text-slate-800',
          )}
        >
          {m.label}
        </button>
      ))}
    </div>
  );
}
