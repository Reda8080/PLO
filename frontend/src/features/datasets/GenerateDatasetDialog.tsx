import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api } from '../../api/endpoints';
import type { Dataset, GenerateDatasetIn, Mode } from '../../api/types';
import { Button, Field, InlineError, Input, Modal, Select } from '../../components/ui';

export function GenerateDatasetDialog({ open, onClose, mode, onCreated }: { open: boolean; onClose: () => void; mode: Mode; onCreated?: (d: Dataset) => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<GenerateDatasetIn>({ mode, size: 'small', perturbation: 'medium', seed: 42, name: '', n_vehicles: null });
  useEffect(() => {
    if (open) setForm((f) => ({ ...f, mode }));
  }, [open, mode]);
  const m = useMutation({
    mutationFn: (body: GenerateDatasetIn) => api.generateDataset(body),
    onSuccess: (d) => {
      qc.invalidateQueries({ queryKey: ['datasets'] });
      qc.invalidateQueries({ queryKey: ['networks'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      onCreated?.(d);
      onClose();
      m.reset();
    },
  });
  const submit = () =>
    m.mutate({ ...form, name: form.name?.trim() || null, n_vehicles: form.n_vehicles || null });
  const set = <K extends keyof GenerateDatasetIn>(k: K, v: GenerateDatasetIn[K]) => setForm((f) => ({ ...f, [k]: v }));
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Generate synthetic dataset"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={m.isPending} data-testid="generate-submit">
            Generate
          </Button>
        </>
      }
    >
      <form
        className="grid grid-cols-2 gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Field label="Mode" htmlFor="gen-mode">
          <Select id="gen-mode" value={form.mode} onChange={(e) => set('mode', e.target.value as Mode)}>
            <option value="railway">Railway</option>
            <option value="urban">Urban</option>
          </Select>
        </Field>
        <Field label="Size" htmlFor="gen-size" hint="Network & fleet size preset">
          <Select id="gen-size" value={form.size} onChange={(e) => set('size', e.target.value as GenerateDatasetIn['size'])}>
            <option value="tiny">Tiny</option>
            <option value="small">Small</option>
            <option value="medium">Medium</option>
            <option value="large">Large</option>
          </Select>
        </Field>
        <Field label="Vehicles (optional)" htmlFor="gen-nv" hint="2–500; blank = preset default">
          <Input
            id="gen-nv"
            type="number"
            min={2}
            max={500}
            value={form.n_vehicles ?? ''}
            onChange={(e) => set('n_vehicles', e.target.value ? Number(e.target.value) : null)}
          />
        </Field>
        <Field label="Perturbation" htmlFor="gen-pert" hint="Initial delay disturbance level">
          <Select id="gen-pert" value={form.perturbation} onChange={(e) => set('perturbation', e.target.value as GenerateDatasetIn['perturbation'])}>
            <option value="none">None</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </Select>
        </Field>
        <Field label="Seed" htmlFor="gen-seed">
          <Input id="gen-seed" type="number" min={0} value={form.seed} onChange={(e) => set('seed', Number(e.target.value))} />
        </Field>
        <Field label="Name (optional)" htmlFor="gen-name">
          <Input id="gen-name" value={form.name ?? ''} placeholder="auto" onChange={(e) => set('name', e.target.value)} />
        </Field>
        <button type="submit" hidden />
        <div className="col-span-2">
          <InlineError error={m.error} />
        </div>
      </form>
    </Modal>
  );
}
