import clsx from 'clsx';
import type { ReactNode } from 'react';

export type BadgeTone = 'neutral' | 'blue' | 'green' | 'amber' | 'red' | 'purple';
const tones: Record<BadgeTone, string> = {
  neutral: 'bg-slate-100 text-slate-700 ring-slate-200',
  blue: 'bg-sky-50 text-sky-800 ring-sky-200',
  green: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  amber: 'bg-amber-50 text-amber-800 ring-amber-200',
  red: 'bg-red-50 text-red-800 ring-red-200',
  purple: 'bg-fuchsia-50 text-fuchsia-800 ring-fuchsia-200',
};

export function Badge({ tone = 'neutral', children, className, title }: { tone?: BadgeTone; children: ReactNode; className?: string; title?: string }) {
  return (
    <span
      title={title}
      className={clsx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset', tones[tone], className)}
    >
      {children}
    </span>
  );
}

const statusTone: Record<string, BadgeTone> = {
  queued: 'neutral',
  running: 'blue',
  completed: 'green',
  cancelled: 'amber',
  failed: 'red',
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <Badge tone={statusTone[status] ?? 'neutral'}>
      {status === 'running' && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-600" />}
      {status}
    </Badge>
  );
}

export function ModeBadge({ mode }: { mode?: string | null }) {
  if (!mode) return null;
  return <Badge tone={mode === 'railway' ? 'blue' : 'purple'}>{mode}</Badge>;
}
