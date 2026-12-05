import clsx from 'clsx';
import { NavLink } from 'react-router-dom';
import { useUiStore } from '../../store/uiStore';
import { Icon, type IconName } from '../ui/Icon';

const NAV: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: '/', label: 'Dashboard', icon: 'dashboard', end: true },
  { to: '/datasets', label: 'Datasets', icon: 'datasets' },
  { to: '/networks', label: 'Networks', icon: 'network' },
  { to: '/railway', label: 'Railway workspace', icon: 'railway' },
  { to: '/urban', label: 'Urban workspace', icon: 'urban' },
  { to: '/optimize', label: 'Optimization', icon: 'optimize' },
  { to: '/compare', label: 'Comparison', icon: 'compare' },
  { to: '/benchmarks', label: 'Benchmarks', icon: 'benchmark' },
  { to: '/history', label: 'History', icon: 'history' },
];

export function Sidebar() {
  const collapsed = useUiStore((s) => s.sidebarCollapsed);
  return (
    <nav
      aria-label="Main navigation"
      className={clsx(
        'sticky top-0 flex h-screen shrink-0 flex-col border-r border-slate-200 bg-white transition-[width] duration-150',
        collapsed ? 'w-14' : 'w-56',
      )}
    >
      <div className={clsx('flex h-14 items-center gap-2 border-b border-slate-200', collapsed ? 'justify-center' : 'px-4')}>
        <img src="/favicon.svg" alt="" className="h-7 w-7" />
        {!collapsed && (
          <div className="leading-tight">
            <div className="text-sm font-bold tracking-tight text-slate-900">HawkFlow</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-500">Safety-aware MO-HHO</div>
          </div>
        )}
      </div>
      <ul className="flex-1 space-y-0.5 overflow-y-auto p-2">
        {NAV.map((n) => (
          <li key={n.to}>
            <NavLink
              to={n.to}
              end={n.end}
              title={collapsed ? n.label : undefined}
              className={({ isActive }) =>
                clsx(
                  'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                  collapsed && 'justify-center',
                  isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                )
              }
            >
              <Icon name={n.icon} className="h-[18px] w-[18px] shrink-0" />
              {!collapsed && <span className="truncate">{n.label}</span>}
            </NavLink>
          </li>
        ))}
      </ul>
      {!collapsed && (
        <div className="border-t border-slate-200 p-3 text-[11px] leading-snug text-slate-400">
          Research prototype. Safety/security figures are model-based indicators.
        </div>
      )}
    </nav>
  );
}
