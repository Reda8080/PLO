import { api } from '../../api/endpoints';
import { Card, LinkButton } from '../../components/ui';
import { Icon } from '../../components/ui/Icon';

export function ExportMenu({ runId, solutionId }: { runId: string; solutionId?: number | null }) {
  return (
    <Card title="Export results" subtitle={solutionId != null ? `Selected solution #${solutionId}` : 'Best solution'}>
      <div className="flex flex-wrap gap-3" data-testid="export-menu">
        <LinkButton href={api.exportRunUrl(runId, 'csv', solutionId)} download variant="primary" icon={<Icon name="download" />} data-testid="export-csv">
          CSV bundle (ZIP)
        </LinkButton>
        <LinkButton href={api.exportRunUrl(runId, 'json', solutionId)} download icon={<Icon name="download" />} data-testid="export-json">
          JSON
        </LinkButton>
      </div>
      <p className="mt-3 text-xs text-slate-500">
        The ZIP bundle contains run.json, schedule.csv, metrics.csv, convergence.csv and pareto.csv. All times are seconds from scenario
        start; safety and security values are model-based indicators.
      </p>
    </Card>
  );
}
