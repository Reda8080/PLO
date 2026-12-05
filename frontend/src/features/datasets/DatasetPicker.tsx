import { useEffect, useId } from 'react';
import type { Mode } from '../../api/types';
import { Field, Select } from '../../components/ui';
import { useDatasets } from './hooks';

export function DatasetPicker({
  mode,
  value,
  onChange,
  label = 'Dataset',
  autoSelect = true,
}: {
  mode: Mode;
  value: number | null;
  onChange: (id: number | null) => void;
  label?: string;
  autoSelect?: boolean;
}) {
  const id = useId();
  const { data, isLoading } = useDatasets(mode);
  const items = data?.items ?? [];
  useEffect(() => {
    if (!autoSelect || isLoading) return;
    if (items.length && (value == null || !items.some((d) => d.id === value))) onChange(items[0].id);
  }, [autoSelect, isLoading, items, value, onChange]);
  return (
    <Field label={label} htmlFor={id}>
      <Select
        id={id}
        value={value ?? ''}
        disabled={isLoading || !items.length}
        onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
        data-testid="dataset-select"
      >
        {isLoading && <option value="">Loading…</option>}
        {!isLoading && !items.length && <option value="">No {mode} datasets</option>}
        {items.map((d) => (
          <option key={d.id} value={d.id}>
            #{d.id} · {d.name} ({d.n_vehicles} vehicles)
          </option>
        ))}
      </Select>
    </Field>
  );
}
