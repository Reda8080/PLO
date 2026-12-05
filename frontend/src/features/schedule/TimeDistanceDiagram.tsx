import { scaleLinear } from 'd3-scale';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { TimeDistance } from '../../api/types';
import { fmtHMS } from '../../lib/format';
import { timeTicks } from '../../lib/palette';
import { typeColors } from './buildGantt';

/** Railway time–distance (string-line) diagram: one polyline per train, colour by type, dashed = delayed. */
export function TimeDistanceDiagram({ data, height = 420, width: fixedWidth }: { data: TimeDistance; height?: number; width?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(fixedWidth ?? 960);
  const [hover, setHover] = useState<string | null>(null);
  useEffect(() => {
    if (fixedWidth || !ref.current || typeof ResizeObserver === 'undefined') return;
    const el = ref.current;
    const ro = new ResizeObserver(() => setW(el.clientWidth || 960));
    ro.observe(el);
    setW(el.clientWidth || 960);
    return () => ro.disconnect();
  }, [fixedWidth]);
  const width = fixedWidth ?? w;
  const m = { top: 14, right: 16, bottom: 34, left: 120 };
  const iw = Math.max(100, width - m.left - m.right);
  const ih = height - m.top - m.bottom;
  const allT = data.series.flatMap((s) => s.points.map((p) => p.t));
  const maxD = Math.max(1, ...data.stations.map((s) => s.d));
  const x = scaleLinear()
    .domain([Math.min(...allT), Math.max(...allT)])
    .range([0, iw]);
  const y = scaleLinear().domain([0, maxD]).range([0, ih]);
  const colors = useMemo(() => typeColors(data.series.map((s) => s.type)), [data]);
  const ticks = timeTicks(x.domain()[0], x.domain()[1], Math.max(2, Math.floor(iw / 90)));
  return (
    <div ref={ref} className="w-full" data-testid="time-distance">
      <svg width={width} height={height} role="img" aria-label={`Time–distance diagram for ${data.series.length} trains`}>
        <g transform={`translate(${m.left},${m.top})`}>
          {data.stations.map((s) => (
            <g key={s.node}>
              <line x1={0} x2={iw} y1={y(s.d)} y2={y(s.d)} stroke="#e2e8f0" />
              <text x={-8} y={y(s.d) + 4} textAnchor="end" fontSize={11} fill="#334155">
                {s.name} <tspan fill="#94a3b8">({(s.d / 1000).toFixed(1)} km)</tspan>
              </text>
            </g>
          ))}
          {ticks.map((t) => (
            <g key={t} transform={`translate(${x(t)},0)`}>
              <line y1={0} y2={ih} stroke="#f1f5f9" />
              <text y={ih + 16} textAnchor="middle" fontSize={10} fill="#475569">
                {fmtHMS(t).slice(0, 5)}
              </text>
            </g>
          ))}
          <text x={iw / 2} y={ih + 30} textAnchor="middle" fontSize={10} fill="#64748b">
            time (HH:MM)
          </text>
          {data.series.map((s) => {
            const pts = s.points.map((p) => `${x(p.t)},${y(p.d)}`).join(' ');
            const dim = hover && hover !== s.vehicle;
            return (
              <g key={s.vehicle} onMouseEnter={() => setHover(s.vehicle)} onMouseLeave={() => setHover(null)}>
                <polyline points={pts} fill="none" stroke="transparent" strokeWidth={10} />
                <polyline
                  data-testid="td-line"
                  points={pts}
                  fill="none"
                  stroke={colors[s.type]}
                  strokeWidth={hover === s.vehicle ? 3.5 : 2}
                  strokeDasharray={s.delayed ? '6 4' : undefined}
                  strokeOpacity={dim ? 0.2 : 0.95}
                >
                  <title>
                    {s.vehicle} ({s.type}){s.delayed ? ' — delayed' : ''}
                  </title>
                </polyline>
              </g>
            );
          })}
          {hover &&
            (() => {
              const s = data.series.find((q) => q.vehicle === hover);
              if (!s) return null;
              const p = s.points[0];
              return (
                <text x={x(p.t) + 4} y={y(p.d) - 6} fontSize={11} fontWeight={600} fill="#0f172a">
                  {s.vehicle}
                </text>
              );
            })()}
        </g>
      </svg>
      <div className="mt-1 flex flex-wrap gap-4 text-xs text-slate-600">
        {Object.entries(colors).map(([t, c]) => (
          <span key={t} className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-5" style={{ background: c }} /> {t}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <svg width="22" height="4" aria-hidden="true">
            <line x1="0" y1="2" x2="22" y2="2" stroke="#475569" strokeWidth="2" strokeDasharray="5 3" />
          </svg>
          delayed train
        </span>
      </div>
    </div>
  );
}
