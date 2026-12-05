import { Bar, BarChart, CartesianGrid, ErrorBar, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export interface HeadwayStat {
  line: string;
  mean_min: number;
  std_min: number;
  cv: number;
  min_min: number;
  max_min: number;
  n: number;
}

export function headwayStats(h: Record<string, Record<string, number[]>>): HeadwayStat[] {
  return Object.entries(h)
    .map(([line, stops]) => {
      const all = Object.values(stops).flat();
      const n = all.length;
      const mean = n ? all.reduce((a, b) => a + b, 0) / n : 0;
      const std = n ? Math.sqrt(all.reduce((a, b) => a + (b - mean) ** 2, 0) / n) : 0;
      return {
        line,
        mean_min: mean / 60,
        std_min: std / 60,
        cv: mean ? std / mean : 0,
        min_min: n ? Math.min(...all) / 60 : 0,
        max_min: n ? Math.max(...all) / 60 : 0,
        n,
      };
    })
    .sort((a, b) => a.line.localeCompare(b.line));
}

/** Urban headway regularity: mean headway per line with ±1σ error bars, plus coefficient of variation. */
export function HeadwayChart({ headways }: { headways: Record<string, Record<string, number[]>> }) {
  const stats = headwayStats(headways);
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]" data-testid="headway-chart">
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={stats} margin={{ top: 8, right: 12, bottom: 18, left: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="line" tick={{ fontSize: 11 }} label={{ value: 'line', position: 'insideBottom', offset: -10, fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} label={{ value: 'headway (min)', angle: -90, position: 'insideLeft', fontSize: 11 }} />
            <Tooltip formatter={(v: number, n) => [`${v.toFixed(1)} min`, n]} />
            <Bar dataKey="mean_min" name="mean headway" fill="#0072B2" isAnimationActive={false}>
              <ErrorBar dataKey="std_min" width={6} stroke="#D55E00" strokeWidth={1.5} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="self-start text-sm">
        <caption className="mb-1 text-left text-xs text-slate-500">Headway regularity per line (CV = σ / mean; lower is more regular)</caption>
        <thead className="text-xs uppercase text-slate-500">
          <tr>
            <th className="pr-3 text-left">Line</th>
            <th className="pr-3 text-right">Mean</th>
            <th className="pr-3 text-right">σ</th>
            <th className="pr-3 text-right">Range</th>
            <th className="text-right">CV</th>
          </tr>
        </thead>
        <tbody>
          {stats.map((s) => (
            <tr key={s.line} className="border-t border-slate-100">
              <td className="py-1 pr-3 font-mono">{s.line}</td>
              <td className="pr-3 text-right tabular-nums">{s.mean_min.toFixed(1)} min</td>
              <td className="pr-3 text-right tabular-nums">{s.std_min.toFixed(1)} min</td>
              <td className="pr-3 text-right tabular-nums">
                {s.min_min.toFixed(1)}–{s.max_min.toFixed(1)}
              </td>
              <td className={`text-right tabular-nums ${s.cv > 0.4 ? 'font-semibold text-[#D55E00]' : ''}`}>{s.cv.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
