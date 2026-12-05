import { Link } from 'react-router-dom';
import { useUiStore } from '../../store/uiStore';
import { Icon } from '../ui/Icon';
import { HealthIndicator } from './HealthIndicator';
import { ModeSwitch } from './ModeSwitch';

export function TopBar() {
  const toggle = useUiStore((s) => s.toggleSidebar);
  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur">
      <button
        type="button"
        onClick={toggle}
        aria-label="Toggle sidebar"
        className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
      >
        <Icon name="menu" className="h-5 w-5" />
      </button>
      <ModeSwitch />
      <div className="flex-1" />
      <HealthIndicator />
      <Link
        to="/optimize"
        className="hidden items-center gap-1.5 rounded-md bg-brand-500 px-3 py-1.5 text-sm font-medium text-white shadow-sm hover:bg-brand-600 md:inline-flex"
      >
        <Icon name="optimize" /> New optimization
      </Link>
    </header>
  );
}
