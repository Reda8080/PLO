import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ConvergencePoint, ObjectiveName } from '../../api/types';
import { Card } from '../../components/ui';
import { fmtNum, OBJECTIVE_LABEL } from '../../lib/format';
import { OKABE_ITO } from '../../lib/palette';

function SmallLine({ data, dataKey, name, color, unit, height = 220 }: { data: Record<string, unknown>[]; dataKey: string; name: string; color: string; unit?: string; height?: number }) {
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 16, bottom: 18, left: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="iteration" tick={{ fontSize: 11 }} label={{ value: 'iteration', position: 'insideBottom', offset: -8, fontSize: 11 }} />
          <YAxis tick={{ fontSize: 11 }} width={64} domain={['auto', 'auto']} tickFormatter={(v: number) => fmtNum(v, 2)} />
          <Tooltip formatter={(v: number) => [`${fmtNum(v, 4)}${unit ? ` ${unit}` : ''}`, name]} labelFormatter={(l) => `iteration ${l}`} />
          <Line type="stepAfter" dataKey={dataKey} name={name} stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ConvergenceChart({ points, objectives, multi }: { points: ConvergencePoint[]; objectives: ObjectiveName[]; multi: boolean }) {
  const data = points.map((p) => ({
    iteration: p.iteration,
    evals: p.evals,
    best_scalar: p.best_scalar,
    mean_scalar: p.mean_scalar,
    archive_size: p.archive_size,
    hypervolume: p.hypervolume,
    ...Object.fromEntries(objectives.map((o) => [`best_${o}`, p.best[o]])),
  }));
  const scalarLabel = multi ? 'scalarised (normalised)' : objectives.length === 1 && objectives[0] === 'time' ? 'weighted delay (s)' : 'scalarised objective';
  return (
    <div className="space-y-4" data-testid="convergence-chart">
      <Card title="Best vs population mean" subtitle={`Objective value per iteration — ${scalarLabel}`}>
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 20, bottom: 20, left: 12 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="iteration" tick={{ fontSize: 11 }} label={{ value: 'iteration', position: 'insideBottom', offset: -10, fontSize: 12 }} />
              <YAxis tick={{ fontSize: 11 }} width={72} domain={['auto', 'auto']} tickFormatter={(v: number) => fmtNum(v, 2)} label={{ value: scalarLabel, angle: -90, position: 'insideLeft', offset: -2, fontSize: 11, style: { textAnchor: 'middle' } }} />
              <Tooltip formatter={(v: number, n) => [fmtNum(v, 3), n]} labelFormatter={(l) => `iteration ${l}`} />
              <Legend verticalAlign="top" height={28} wrapperStyle={{ fontSize: 12 }} />
              <Line type="stepAfter" dataKey="best_scalar" name="best" stroke="#0072B2" strokeWidth={2.2} dot={false} isAnimationActive={false} />
              <Line type="monotone" dataKey="mean_scalar" name="population mean" stroke="#E69F00" strokeWidth={1.6} strokeDasharray="5 3" dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>
      {multi && (
        <div className="grid gap-4 lg:grid-cols-2">
          {objectives.map((o, i) => (
            <Card key={o} title={`Best ${OBJECTIVE_LABEL[o]}`} subtitle="Best archive value per iteration">
              <SmallLine data={data} dataKey={`best_${o}`} name={`best ${o}`} color={OKABE_ITO[(i + 2) % OKABE_ITO.length]} />
            </Card>
          ))}
          <Card title="Hypervolume" subtitle="Normalised hypervolume of the archive (higher is better)">
            <SmallLine data={data} dataKey="hypervolume" name="hypervolume" color="#009E73" />
          </Card>
          <Card title="Archive size" subtitle="Non-dominated solutions kept">
            <SmallLine data={data} dataKey="archive_size" name="archive size" color="#CC79A7" unit="solutions" />
          </Card>
        </div>
      )}
    </div>
  );
}
