import { scaleLinear } from 'd3-scale';
import clsx from 'clsx';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../../components/ui/Icon';
import { fmtHMS } from '../../lib/format';
import { DELAY_COLOR, timeTicks } from '../../lib/palette';

export interface GanttLane {
  id: string;
  label: string;
  group?: string;
}

export interface GanttBar {
  id: string;
  lane: string;
  start: number;
  end: number;
  color: string;
  label?: string;
  delayed?: boolean;
  /** 'occupy' = solid bar (default); 'run' = thin connector (e.g. running between stops). */
  variant?: 'occupy' | 'run';
  tooltip?: ReactNode;
}

export interface GanttChartProps {
  lanes: GanttLane[];
  bars: GanttBar[];
  timeRange: [number, number];
  onSelect?: (bar: GanttBar) => void;
  selectedId?: string | null;
  /** Max height of the scrollable lane area (px). */
  height?: number;
  laneHeight?: number;
  labelWidth?: number;
  /** Fixed width (tests); otherwise measured from container. */
  width?: number;
  /** Virtualize lanes above this many rows. */
  virtualizeAbove?: number;
  ariaLabel?: string;
}

type Row = { kind: 'group'; group: string } | { kind: 'lane'; lane: GanttLane };

const AXIS_H = 28;

/**
 * Custom SVG Gantt chart: lanes grouped by `group`, bars over a time axis (seconds),
 * zoom (Ctrl/⌘ + wheel, wheel over the axis, or buttons) and drag-to-pan, tooltips,
 * delayed bars highlighted, lane virtualization above `virtualizeAbove` rows.
 */
export function GanttChart({
  lanes,
  bars,
  timeRange,
  onSelect,
  selectedId,
  height = 480,
  laneHeight = 22,
  labelWidth = 150,
  width: fixedWidth,
  virtualizeAbove = 60,
  ariaLabel = 'Gantt chart',
}: GanttChartProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const axisRef = useRef<SVGSVGElement>(null);
  const [measured, setMeasured] = useState(fixedWidth ?? 960);
  const [view, setView] = useState<[number, number]>(timeRange);
  const [scrollTop, setScrollTop] = useState(0);
  const [hover, setHover] = useState<{ bar: GanttBar; x: number; y: number } | null>(null);
  const drag = useRef<{ x: number; view: [number, number]; moved: boolean } | null>(null);

  const [t0, t1] = timeRange;
  useEffect(() => setView([t0, t1]), [t0, t1]);

  useEffect(() => {
    if (fixedWidth || !wrapRef.current || typeof ResizeObserver === 'undefined') return;
    const el = wrapRef.current;
    const ro = new ResizeObserver(() => setMeasured(el.clientWidth || 960));
    ro.observe(el);
    setMeasured(el.clientWidth || 960);
    return () => ro.disconnect();
  }, [fixedWidth]);

  const width = fixedWidth ?? measured;
  const plotW = Math.max(100, width - labelWidth - 12);

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    let last: string | undefined;
    const hasGroups = lanes.some((l) => l.group);
    for (const l of lanes) {
      if (hasGroups && l.group !== last) {
        out.push({ kind: 'group', group: l.group ?? '' });
        last = l.group;
      }
      out.push({ kind: 'lane', lane: l });
    }
    return out;
  }, [lanes]);

  const laneIndex = useMemo(() => {
    const m = new Map<string, number>();
    rows.forEach((r, i) => r.kind === 'lane' && m.set(r.lane.id, i));
    return m;
  }, [rows]);

  const x = useMemo(() => scaleLinear().domain(view).range([0, plotW]), [view, plotW]);
  const ticks = timeTicks(view[0], view[1], Math.max(2, Math.floor(plotW / 90)));

  const fullSpan = Math.max(1, t1 - t0);
  const clampView = useCallback(
    (a: number, b: number): [number, number] => {
      let span = Math.min(Math.max(b - a, 30), fullSpan * 1.2);
      const lo = t0 - fullSpan * 0.1;
      const hi = t1 + fullSpan * 0.1;
      span = Math.min(span, hi - lo);
      let s = Math.max(lo, a);
      if (s + span > hi) s = hi - span;
      return [s, s + span];
    },
    [t0, t1, fullSpan],
  );

  const zoom = useCallback(
    (factor: number, centerPx?: number) => {
      setView(([a, b]) => {
        const c = centerPx != null ? a + ((b - a) * centerPx) / plotW : (a + b) / 2;
        return clampView(c - (c - a) * factor, c + (b - c) * factor);
      });
    },
    [clampView, plotW],
  );
  const pan = (frac: number) =>
    setView(([a, b]) => {
      const d = (b - a) * frac;
      return clampView(a + d, b + d);
    });

  // Native non-passive wheel listeners (React's onWheel is passive).
  useEffect(() => {
    const body = scrollRef.current;
    const axis = axisRef.current;
    const handler = (always: boolean) => (e: WheelEvent) => {
      if (!always && !(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const target = e.currentTarget as Element;
      const rect = target.getBoundingClientRect();
      const px = e.clientX - rect.left - labelWidth;
      zoom(e.deltaY > 0 ? 1.2 : 1 / 1.2, Math.max(0, Math.min(plotW, px)));
    };
    const hb = handler(false);
    const ha = handler(true);
    body?.addEventListener('wheel', hb, { passive: false });
    axis?.addEventListener('wheel', ha, { passive: false });
    return () => {
      body?.removeEventListener('wheel', hb);
      axis?.removeEventListener('wheel', ha);
    };
  }, [zoom, labelWidth, plotW]);

  const onMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    drag.current = { x: e.clientX, view, moved: false };
  };
  const onMouseMove = (e: React.MouseEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > 3) d.moved = true;
    if (!d.moved) return;
    const span = d.view[1] - d.view[0];
    const shift = (-dx / plotW) * span;
    setView(clampView(d.view[0] + shift, d.view[1] + shift));
    setHover(null);
  };
  const endDrag = () => {
    setTimeout(() => (drag.current = null), 0);
  };

  const totalH = rows.length * laneHeight;
  const virtual = rows.length > virtualizeAbove;
  const viewportH = Math.min(height, totalH);
  const overscan = 8;
  const first = virtual ? Math.max(0, Math.floor(scrollTop / laneHeight) - overscan) : 0;
  const last = virtual ? Math.min(rows.length, Math.ceil((scrollTop + height) / laneHeight) + overscan) : rows.length;

  const visibleBars = useMemo(() => {
    const [a, b] = view;
    return bars.filter((bar) => {
      const li = laneIndex.get(bar.lane);
      if (li == null || li < first || li >= last) return false;
      return bar.end >= a && bar.start <= b;
    });
  }, [bars, laneIndex, first, last, view]);

  const fmtTick = (t: number) => {
    const s = fmtHMS(t);
    return s.endsWith(':00') && ticks.every((t) => t % 60 === 0) ? s.slice(0, 5) : s;
  };
  const clipId = useMemo(() => `gclip-${Math.random().toString(36).slice(2, 8)}`, []);

  return (
    <div ref={wrapRef} className="relative w-full select-none" data-testid="gantt-chart">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>
          Window {fmtHMS(view[0])} – {fmtHMS(view[1])} · Ctrl/⌘ + wheel or wheel over the axis to zoom, drag to pan
        </span>
        <div className="flex items-center gap-1" role="group" aria-label="Gantt zoom controls">
          <GBtn label="Pan left" onClick={() => pan(-0.25)}>
            ◀
          </GBtn>
          <GBtn label="Zoom in" onClick={() => zoom(1 / 1.5)}>
            <Icon name="zoomIn" />
          </GBtn>
          <GBtn label="Zoom out" onClick={() => zoom(1.5)}>
            <Icon name="zoomOut" />
          </GBtn>
          <GBtn label="Reset zoom" onClick={() => setView([t0, t1])}>
            <Icon name="fit" />
          </GBtn>
          <GBtn label="Pan right" onClick={() => pan(0.25)}>
            ▶
          </GBtn>
        </div>
      </div>
      <svg ref={axisRef} width={width} height={AXIS_H} className="block cursor-ew-resize" aria-hidden="true">
        <g transform={`translate(${labelWidth},0)`}>
          <line x1={0} x2={plotW} y1={AXIS_H - 1} y2={AXIS_H - 1} stroke="#cbd5e1" />
          {ticks.map((t) => (
            <g key={t} transform={`translate(${x(t)},0)`}>
              <line y1={AXIS_H - 6} y2={AXIS_H - 1} stroke="#94a3b8" />
              <text y={AXIS_H - 10} textAnchor="middle" fontSize={10} fill="#475569" className="tabular-nums">
                {fmtTick(t)}
              </text>
            </g>
          ))}
        </g>
        <text x={4} y={AXIS_H - 10} fontSize={10} fill="#64748b">
          time
        </text>
      </svg>
      <div
        ref={scrollRef}
        className="overflow-y-auto overflow-x-hidden rounded-b-md border-t border-slate-200"
        style={{ maxHeight: height }}
        onScroll={(e) => setScrollTop((e.target as HTMLDivElement).scrollTop)}
      >
        <svg
          width={width}
          height={Math.max(totalH, laneHeight)}
          role="img"
          aria-label={`${ariaLabel}: ${lanes.length} lanes, ${bars.length} bars`}
          className="block cursor-grab active:cursor-grabbing"
          onMouseDown={onMouseDown}
          onMouseMove={onMouseMove}
          onMouseUp={endDrag}
          onMouseLeave={() => {
            endDrag();
            setHover(null);
          }}
        >
          <defs>
            <clipPath id={clipId}>
              <rect x={0} y={0} width={plotW} height={Math.max(totalH, laneHeight)} />
            </clipPath>
          </defs>
          {rows.slice(first, last).map((r, k) => {
            const i = first + k;
            const y = i * laneHeight;
            if (r.kind === 'group') {
              return (
                <g key={`g-${r.group}-${i}`}>
                  <rect x={0} y={y} width={width} height={laneHeight} fill="#f1f5f9" />
                  <text x={6} y={y + laneHeight / 2 + 4} fontSize={11} fontWeight={600} fill="#334155">
                    {r.group}
                  </text>
                </g>
              );
            }
            return (
              <g key={`l-${r.lane.id}`}>
                <rect x={0} y={y} width={width} height={laneHeight} fill={i % 2 ? '#ffffff' : '#fafbfc'} />
                <text x={16} y={y + laneHeight / 2 + 4} fontSize={11} fill="#475569" className="font-mono">
                  {r.lane.label.length > 20 ? `${r.lane.label.slice(0, 19)}…` : r.lane.label}
                </text>
              </g>
            );
          })}
          <g transform={`translate(${labelWidth},0)`}>
            {ticks.map((t) => (
              <line key={t} x1={x(t)} x2={x(t)} y1={first * laneHeight} y2={last * laneHeight} stroke="#e2e8f0" />
            ))}
            <g clipPath={`url(#${clipId})`}>
              {visibleBars.map((b) => {
                const li = laneIndex.get(b.lane) as number;
                const bx = x(b.start);
                const bw = Math.max(2, x(b.end) - bx);
                if (b.variant === 'run') {
                  const cy = li * laneHeight + laneHeight / 2;
                  return (
                    <line
                      key={b.id}
                      x1={bx}
                      x2={bx + bw}
                      y1={cy}
                      y2={cy}
                      stroke={b.color}
                      strokeOpacity={0.55}
                      strokeWidth={2}
                      strokeDasharray={b.delayed ? '4 2' : undefined}
                      data-testid="gantt-run"
                    />
                  );
                }
                const selected = selectedId === b.id;
                return (
                  <g key={b.id}>
                    <rect
                      data-testid="gantt-bar"
                      data-delayed={b.delayed ? 'true' : 'false'}
                      x={bx}
                      y={li * laneHeight + 3}
                      width={bw}
                      height={laneHeight - 6}
                      rx={2}
                      fill={b.color}
                      fillOpacity={0.9}
                      stroke={b.delayed ? DELAY_COLOR : selected ? '#0b2a3f' : 'none'}
                      strokeWidth={b.delayed || selected ? 2 : 0}
                      className={clsx('cursor-pointer', b.delayed && 'gantt-delayed')}
                      onMouseMove={(e) => {
                        if (drag.current?.moved) return;
                        const rect = wrapRef.current?.getBoundingClientRect();
                        setHover({ bar: b, x: e.clientX - (rect?.left ?? 0), y: e.clientY - (rect?.top ?? 0) });
                      }}
                      onMouseLeave={() => setHover(null)}
                      onClick={() => {
                        if (drag.current?.moved) return;
                        onSelect?.(b);
                      }}
                    >
                      <title>{b.label ?? b.id}</title>
                    </rect>
                    {b.delayed && (
                      <rect x={bx - 1} y={li * laneHeight + laneHeight - 3} width={bw + 2} height={2.5} fill={DELAY_COLOR} pointerEvents="none" />
                    )}
                    {b.delayed && bw > 6 && (
                      <polygon
                        points={`${bx + bw - 6},${li * laneHeight + 3} ${bx + bw},${li * laneHeight + 3} ${bx + bw},${li * laneHeight + 9}`}
                        fill={DELAY_COLOR}
                        pointerEvents="none"
                      />
                    )}
                    {b.label && bw > 34 && (
                      <text
                        x={bx + 4}
                        y={li * laneHeight + laneHeight / 2 + 3.5}
                        fontSize={10}
                        fill="#fff"
                        pointerEvents="none"
                        className="font-mono"
                      >
                        {b.label.length * 6 > bw - 6 ? b.label.slice(0, Math.max(1, Math.floor((bw - 6) / 6))) : b.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          </g>
          <line x1={labelWidth - 0.5} x2={labelWidth - 0.5} y1={0} y2={Math.max(totalH, viewportH)} stroke="#cbd5e1" />
        </svg>
      </div>
      {hover && (
        <div
          role="tooltip"
          className="pointer-events-none absolute z-20 max-w-xs rounded-md border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg"
          style={{ left: Math.min(hover.x + 14, width - 230), top: hover.y + 14 }}
        >
          {hover.bar.tooltip ?? hover.bar.label}
        </div>
      )}
    </div>
  );
}

function GBtn({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex h-7 min-w-7 items-center justify-center rounded border border-slate-300 bg-white px-1.5 text-slate-600 shadow-sm hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
    >
      {children}
    </button>
  );
}
