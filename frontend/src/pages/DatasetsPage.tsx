import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { DatasetSummary } from '../api/types';
import { PageHeader } from '../components/layout/AppShell';
import { Badge, Button, Card, EmptyState, ErrorState, LoadingState, Modal, Table, type Column } from '../components/ui';
import { Icon } from '../components/ui/Icon';
import { DatasetDetail } from '../features/datasets/DatasetDetail';
import { GenerateDatasetDialog } from '../features/datasets/GenerateDatasetDialog';
import { ImportDatasetDialog } from '../features/datasets/ImportDatasetDialog';
import { useDatasets } from '../features/datasets/hooks';
import { fmtDate, fmtHMS } from '../lib/format';
import { useMode } from '../store/uiStore';

export function DatasetsPage() {
  const mode = useMode();
  const navigate = useNavigate();
  const { id } = useParams();
  const selectedId = id ? Number(id) : null;
  const [genOpen, setGenOpen] = useState(false);
  const [impOpen, setImpOpen] = useState(false);
  const q = useDatasets(mode);
  const items = q.data?.items ?? [];
  const selected = items.find((d) => d.id === selectedId);
  const cols: Column<DatasetSummary>[] = [
    { key: 'id', header: 'ID', render: (d) => <span className="text-slate-500">#{d.id}</span> },
    { key: 'name', header: 'Name', render: (d) => <span className="font-medium text-slate-800">{d.name}</span> },
    {
      key: 'src',
      header: 'Source',
      render: (d) => (
        <span className="flex gap-1">
          <Badge>{d.source}</Badge>
          {d.synthetic && <Badge tone="amber">synthetic</Badge>}
        </span>
      ),
    },
    { key: 'veh', header: 'Vehicles', align: 'right', render: (d) => d.n_vehicles },
    { key: 'hor', header: 'Horizon', align: 'right', render: (d) => <span className="font-mono text-xs">{fmtHMS(d.horizon_s)}</span> },
    { key: 'runs', header: 'Runs', align: 'right', render: (d) => d.n_runs },
    {
      key: 'net',
      header: 'Network',
      render: (d) => (
        <Link to={`/networks/${d.network_id}`} onClick={(e) => e.stopPropagation()} className="text-xs font-medium text-brand-600 hover:underline">
          network #{d.network_id}
        </Link>
      ),
    },
    { key: 'created', header: 'Created', render: (d) => <span className="text-xs text-slate-500">{fmtDate(d.created_at)}</span> },
  ];
  return (
    <div className="space-y-5">
      <PageHeader
        title="Datasets"
        description={`Scenario datasets (network + vehicles + planned routes) for ${mode} mode. Click a row for missions, routes and validation.`}
        actions={
          <>
            <Button variant="secondary" icon={<Icon name="upload" />} onClick={() => setImpOpen(true)}>
              Import
            </Button>
            <Button icon={<Icon name="plus" />} onClick={() => setGenOpen(true)} data-testid="open-generate">
              Generate
            </Button>
          </>
        }
      />
      <Card padded={false}>
        {q.isLoading ? (
          <LoadingState />
        ) : q.isError ? (
          <div className="p-4">
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          </div>
        ) : items.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title={`No ${mode} datasets`}
              description="Generate a synthetic dataset or import a JSON / CSV-ZIP file."
              action={<Button onClick={() => setGenOpen(true)}>Generate dataset</Button>}
            />
          </div>
        ) : (
          <Table columns={cols} rows={items} rowKey={(d) => d.id} onRowClick={(d) => navigate(`/datasets/${d.id}`)} caption="Datasets" testId="datasets-table" />
        )}
      </Card>
      <Modal open={selectedId != null} onClose={() => navigate('/datasets')} variant="drawer" size="xl" title={selected ? selected.name : `Dataset #${selectedId}`}>
        {selectedId != null && <DatasetDetail id={selectedId} onDeleted={() => navigate('/datasets')} />}
      </Modal>
      <GenerateDatasetDialog open={genOpen} onClose={() => setGenOpen(false)} mode={mode} onCreated={(d) => navigate(`/datasets/${d.id}`)} />
      <ImportDatasetDialog open={impOpen} onClose={() => setImpOpen(false)} />
    </div>
  );
}
