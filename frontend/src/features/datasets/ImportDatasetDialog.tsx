import { useMutation, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useRef, useState, type DragEvent } from 'react';
import { api } from '../../api/endpoints';
import type { Dataset } from '../../api/types';
import { Button, InlineError, Modal } from '../../components/ui';
import { Icon } from '../../components/ui/Icon';

export function ImportDatasetDialog({ open, onClose, onImported }: { open: boolean; onClose: () => void; onImported?: (d: Dataset) => void }) {
  const qc = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [drag, setDrag] = useState(false);
  const [result, setResult] = useState<Dataset | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const m = useMutation({
    mutationFn: (f: File) => api.importDataset(f),
    onSuccess: (d) => {
      setResult(d);
      qc.invalidateQueries({ queryKey: ['datasets'] });
      qc.invalidateQueries({ queryKey: ['networks'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      onImported?.(d);
    },
  });
  const close = () => {
    setFile(null);
    setResult(null);
    m.reset();
    onClose();
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    const f = e.dataTransfer.files?.[0];
    if (f) {
      setFile(f);
      setResult(null);
      m.reset();
    }
  };
  return (
    <Modal
      open={open}
      onClose={close}
      title="Import dataset"
      footer={
        result ? (
          <Button onClick={close}>Done</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button disabled={!file} loading={m.isPending} onClick={() => file && m.mutate(file)}>
              Import
            </Button>
          </>
        )
      }
    >
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && inputRef.current?.click()}
        role="button"
        tabIndex={0}
        aria-label="Choose or drop a dataset file"
        className={clsx(
          'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-6 py-10 text-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
          drag ? 'border-brand-500 bg-brand-50' : 'border-slate-300 hover:border-slate-400',
        )}
      >
        <Icon name="upload" className="h-8 w-8 text-slate-400" />
        <div className="text-sm font-medium text-slate-700">{file ? file.name : 'Drop a file here or click to browse'}</div>
        <div className="text-xs text-slate-500">
          JSON dataset (format v1.0) or ZIP bundle of CSV files (nodes, links, resources, vehicle_types, vehicles, stops) · max 5 MB
        </div>
        <input
          ref={inputRef}
          type="file"
          accept=".json,.zip,application/json,application/zip"
          className="hidden"
          data-testid="import-file"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setResult(null);
            m.reset();
          }}
        />
      </div>
      <div className="mt-4 space-y-3">
        <InlineError error={m.error} />
        {result && (
          <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
            Imported <strong>{result.name}</strong> (#{result.id}) — {result.n_vehicles} vehicles, mode {result.mode}.
          </div>
        )}
        {result && result.warnings.length > 0 && (
          <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <div className="mb-1 font-semibold">{result.warnings.length} warning(s)</div>
            <ul className="list-disc space-y-0.5 pl-4">
              {result.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Modal>
  );
}
