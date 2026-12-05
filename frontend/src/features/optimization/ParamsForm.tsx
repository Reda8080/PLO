import { useEffect, useId, useState } from 'react';
import type { JsonSchema } from '../../api/types';
import { Checkbox, Field, Input, Select } from '../../components/ui';
import { fieldsFromSchema, type FieldSpec, type ParamValues } from './schemaForm';

function rangeHint(f: FieldSpec): string {
  const lo = f.minimum ?? (f.exclusiveMinimum !== undefined ? `>${f.exclusiveMinimum}` : undefined);
  const hi = f.maximum ?? (f.exclusiveMaximum !== undefined ? `<${f.exclusiveMaximum}` : undefined);
  const range = lo !== undefined && hi !== undefined ? `${lo} – ${hi}` : lo !== undefined ? `≥ ${lo}` : hi !== undefined ? `≤ ${hi}` : '';
  const parts = [f.description, range && `range ${range}${f.unit ? ` ${f.unit}` : ''}`, f.nullable && 'blank = unlimited'];
  return parts.filter(Boolean).join(' · ');
}

/**
 * Renders an algorithm's parameter form directly from its pydantic JSON-Schema
 * (integer / number / boolean / enum-pattern / string array). No hardcoded parameter list.
 */
export function ParamsForm({
  schema,
  values,
  onChange,
  errors = {},
  disabled,
}: {
  schema: JsonSchema;
  values: ParamValues;
  onChange: (v: ParamValues) => void;
  errors?: Record<string, string>;
  disabled?: boolean;
}) {
  const uid = useId();
  const fields = fieldsFromSchema(schema);
  const set = (name: string, v: unknown) => onChange({ ...values, [name]: v });
  if (!fields.length) return <p className="text-sm text-slate-500">This algorithm has no tunable parameters.</p>;
  return (
    <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2" data-testid="params-form">
      {fields.map((f) => {
        const id = `${uid}-${f.name}`;
        const v = values[f.name];
        const label = (
          <>
            {f.title}
            {f.unit && <span className="font-normal text-slate-400"> ({f.unit})</span>}
            <span className="ml-1 font-mono text-[10px] font-normal text-slate-400">{f.name}</span>
          </>
        );
        if (f.kind === 'boolean') {
          return (
            <div key={f.name} className="flex flex-col justify-center gap-1 sm:pt-4">
              <Checkbox id={id} label={f.title} checked={Boolean(v)} disabled={disabled} onChange={(e) => set(f.name, e.target.checked)} />
              {f.description && <p className="pl-6 text-xs text-slate-500">{f.description}</p>}
            </div>
          );
        }
        if (f.kind === 'integer' || f.kind === 'number') {
          return (
            <Field key={f.name} label={label} htmlFor={id} hint={rangeHint(f)} error={errors[f.name]}>
              <Input
                id={id}
                name={f.name}
                type="number"
                inputMode={f.kind === 'integer' ? 'numeric' : 'decimal'}
                step={f.kind === 'integer' ? 1 : 'any'}
                min={f.minimum}
                max={f.maximum}
                placeholder={f.nullable ? 'unlimited' : undefined}
                value={v === null || v === undefined ? '' : String(v)}
                invalid={!!errors[f.name]}
                disabled={disabled}
                onChange={(e) => {
                  const raw = e.target.value;
                  set(f.name, raw === '' ? (f.nullable ? null : '') : Number(raw));
                }}
              />
            </Field>
          );
        }
        if (f.kind === 'enum') {
          return (
            <Field key={f.name} label={label} htmlFor={id} hint={f.description} error={errors[f.name]}>
              <Select id={id} name={f.name} value={String(v ?? '')} disabled={disabled} onChange={(e) => set(f.name, e.target.value)}>
                {f.options?.map((o) => (
                  <option key={o} value={o}>
                    {o.replace(/_/g, ' ')}
                  </option>
                ))}
              </Select>
            </Field>
          );
        }
        if (f.kind === 'enum-array') {
          const arr = Array.isArray(v) ? (v as string[]) : [];
          return (
            <Field key={f.name} label={label} hint={f.description} error={errors[f.name]} className="sm:col-span-2">
              <div className="flex flex-wrap gap-3">
                {f.options?.map((o) => (
                  <Checkbox
                    key={o}
                    label={o}
                    checked={arr.includes(o)}
                    disabled={disabled}
                    onChange={(e) => set(f.name, e.target.checked ? [...arr, o] : arr.filter((x) => x !== o))}
                  />
                ))}
              </div>
            </Field>
          );
        }
        if (f.kind === 'string-array') {
          const arr = Array.isArray(v) ? (v as string[]) : [];
          return (
            <Field
              key={f.name}
              label={label}
              htmlFor={id}
              hint={`${f.description ?? ''} · comma-separated; blank = server default`}
              error={errors[f.name]}
              className="sm:col-span-2"
            >
              <ArrayTextInput id={id} name={f.name} value={arr} disabled={disabled} onChange={(a) => set(f.name, a)} />
            </Field>
          );
        }
        return (
          <Field key={f.name} label={label} htmlFor={id} hint={f.description} error={errors[f.name]}>
            <Input id={id} name={f.name} value={String(v ?? '')} disabled={disabled} onChange={(e) => set(f.name, e.target.value)} />
          </Field>
        );
      })}
    </div>
  );
}

function ArrayTextInput({ id, name, value, disabled, onChange }: { id: string; name: string; value: string[]; disabled?: boolean; onChange: (v: string[]) => void }) {
  const [text, setText] = useState(value.join(', '));
  const joined = value.join(', ');
  useEffect(() => {
    setText((t) => (parse(t).join(', ') === joined ? t : joined));
  }, [joined]);
  return (
    <Input
      id={id}
      name={name}
      placeholder="server default"
      value={text}
      disabled={disabled}
      onChange={(e) => {
        setText(e.target.value);
        onChange(parse(e.target.value));
      }}
    />
  );
}

function parse(t: string): string[] {
  return t
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}
