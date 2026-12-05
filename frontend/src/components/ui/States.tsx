import clsx from 'clsx';
import type { ReactNode } from 'react';
import { errorMessage } from '../../api/client';
import { Button } from './Button';

export function EmptyState({ title, description, action, className }: { title: string; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={clsx('flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50/50 px-6 py-10 text-center', className)}>
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-8 w-8 text-slate-300" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M3 7h18M3 12h18M3 17h10" strokeLinecap="round" />
      </svg>
      <div className="text-sm font-medium text-slate-700">{title}</div>
      {description && <div className="max-w-md text-xs text-slate-500">{description}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, title = 'Something went wrong', onRetry, className }: { error: unknown; title?: string; onRetry?: () => void; className?: string }) {
  return (
    <div role="alert" className={clsx('rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800', className)}>
      <div className="font-medium">{title}</div>
      <div className="mt-1 break-words text-xs">{errorMessage(error)}</div>
      {onRetry && (
        <Button size="sm" variant="secondary" className="mt-2" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

export function InlineError({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-800">
      {errorMessage(error)}
    </p>
  );
}
