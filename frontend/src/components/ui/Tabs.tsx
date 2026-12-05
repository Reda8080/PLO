import clsx from 'clsx';
import { useRef, type KeyboardEvent, type ReactNode } from 'react';

export interface TabItem {
  id: string;
  label: ReactNode;
  disabled?: boolean;
}

/** Accessible tab list (WAI-ARIA tabs pattern: arrow keys, Home/End). */
export function Tabs({ tabs, value, onChange, idPrefix = 'tab', className }: { tabs: TabItem[]; value: string; onChange: (id: string) => void; idPrefix?: string; className?: string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const enabled = tabs.filter((t) => !t.disabled);
  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const idx = enabled.findIndex((t) => t.id === value);
    let next = -1;
    if (e.key === 'ArrowRight') next = (idx + 1) % enabled.length;
    else if (e.key === 'ArrowLeft') next = (idx - 1 + enabled.length) % enabled.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = enabled.length - 1;
    if (next >= 0) {
      e.preventDefault();
      const id = enabled[next].id;
      onChange(id);
      refs.current[tabs.findIndex((t) => t.id === id)]?.focus();
    }
  };
  return (
    <div role="tablist" className={clsx('flex gap-1 overflow-x-auto border-b border-slate-200', className)}>
      {tabs.map((t, i) => {
        const active = t.id === value;
        return (
          <button
            key={t.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            role="tab"
            id={`${idPrefix}-${t.id}`}
            aria-selected={active}
            aria-controls={`${idPrefix}-panel-${t.id}`}
            tabIndex={active ? 0 : -1}
            disabled={t.disabled}
            onClick={() => onChange(t.id)}
            onKeyDown={onKey}
            className={clsx(
              '-mb-px whitespace-nowrap border-b-2 px-3.5 py-2 text-sm font-medium transition-colors focus:outline-none focus-visible:bg-brand-50',
              active ? 'border-brand-500 text-brand-700' : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700',
              t.disabled && 'cursor-not-allowed opacity-40',
            )}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

export function TabPanel({ id, idPrefix = 'tab', children, className }: { id: string; idPrefix?: string; children: ReactNode; className?: string }) {
  return (
    <div role="tabpanel" id={`${idPrefix}-panel-${id}`} aria-labelledby={`${idPrefix}-${id}`} className={className}>
      {children}
    </div>
  );
}
