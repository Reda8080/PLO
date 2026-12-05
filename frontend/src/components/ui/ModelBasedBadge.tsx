import clsx from 'clsx';

/** Mandatory disclaimer shown on all safety / security panels (Dev-Plan §9.2). */
export function ModelBasedBadge({ className, label = 'Model-based indicator — not a certified safety assessment' }: { className?: string; label?: string }) {
  return (
    <span
      data-testid="model-based-badge"
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-900',
        className,
      )}
    >
      <svg aria-hidden="true" viewBox="0 0 20 20" className="h-3.5 w-3.5 fill-current">
        <path d="M10 1.5 19 18H1L10 1.5Zm0 5a1 1 0 0 0-1 1v4a1 1 0 1 0 2 0v-4a1 1 0 0 0-1-1Zm0 7.5a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Z" />
      </svg>
      {label}
    </span>
  );
}

export function SimulatedBadge() {
  return (
    <span className="inline-flex items-center rounded-md border border-sky-300 bg-sky-50 px-2 py-1 text-xs font-medium text-sky-900">
      Simulated — stochastic replications, not observed data
    </span>
  );
}
