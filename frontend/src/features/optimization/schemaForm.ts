import type { JsonSchema, JsonSchemaProperty } from '../../api/types';

export type FieldKind = 'integer' | 'number' | 'boolean' | 'enum' | 'string' | 'string-array' | 'enum-array';

export interface FieldSpec {
  name: string;
  kind: FieldKind;
  title: string;
  description?: string;
  nullable: boolean;
  default: unknown;
  hasDefault: boolean;
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  exclusiveMaximum?: number;
  options?: string[];
  unit?: string;
}

function humanize(name: string): string {
  const s = name.replace(/_s$/, '').replace(/_/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Parse `^(a|b|c)$` style patterns into a list of alternatives. */
export function patternOptions(pattern?: string): string[] | undefined {
  if (!pattern) return undefined;
  const m = /^\^\(([\w|-]+)\)\$$/.exec(pattern);
  return m ? m[1].split('|') : undefined;
}

export function fieldsFromSchema(schema: JsonSchema): FieldSpec[] {
  return Object.entries(schema.properties ?? {}).map(([name, raw]) => {
    let p: JsonSchemaProperty = raw;
    let nullable = false;
    if (raw.anyOf) {
      const nonNull = raw.anyOf.filter((x) => x.type !== 'null');
      nullable = nonNull.length < raw.anyOf.length;
      p = { ...raw, ...(nonNull[0] ?? {}) };
    }
    const options = (p.enum as string[] | undefined) ?? patternOptions(p.pattern);
    let kind: FieldKind;
    if (p.type === 'integer') kind = 'integer';
    else if (p.type === 'number') kind = 'number';
    else if (p.type === 'boolean') kind = 'boolean';
    else if (p.type === 'array') kind = p.items?.enum ? 'enum-array' : 'string-array';
    else if (options) kind = 'enum';
    else kind = 'string';
    return {
      name,
      kind,
      title: humanize(name),
      description: p.description ?? raw.description,
      nullable,
      default: raw.default,
      hasDefault: 'default' in raw,
      minimum: p.minimum,
      maximum: p.maximum,
      exclusiveMinimum: p.exclusiveMinimum,
      exclusiveMaximum: p.exclusiveMaximum,
      options: kind === 'enum-array' ? (p.items?.enum as string[]) : options,
      unit: name.endsWith('_s') ? 's' : undefined,
    };
  });
}

export type ParamValues = Record<string, unknown>;

export function defaultValues(schema: JsonSchema): ParamValues {
  const out: ParamValues = {};
  for (const f of fieldsFromSchema(schema)) {
    if (f.hasDefault) out[f.name] = f.default;
  }
  return out;
}

/** Validate values against schema bounds; returns map field → message. */
export function validateParams(schema: JsonSchema, values: ParamValues): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const f of fieldsFromSchema(schema)) {
    const v = values[f.name];
    if (f.kind === 'integer' || f.kind === 'number') {
      if (v === null || v === undefined || v === '') {
        if (!f.nullable && f.hasDefault && f.default !== null) errors[f.name] = 'Required';
        continue;
      }
      if (typeof v !== 'number' || Number.isNaN(v)) {
        errors[f.name] = 'Must be a number';
        continue;
      }
      if (f.kind === 'integer' && !Number.isInteger(v)) errors[f.name] = 'Must be an integer';
      else if (f.minimum !== undefined && v < f.minimum) errors[f.name] = `Must be ≥ ${f.minimum}`;
      else if (f.maximum !== undefined && v > f.maximum) errors[f.name] = `Must be ≤ ${f.maximum}`;
      else if (f.exclusiveMinimum !== undefined && v <= f.exclusiveMinimum) errors[f.name] = `Must be > ${f.exclusiveMinimum}`;
      else if (f.exclusiveMaximum !== undefined && v >= f.exclusiveMaximum) errors[f.name] = `Must be < ${f.exclusiveMaximum}`;
    } else if (f.kind === 'enum' && v != null && f.options && !f.options.includes(String(v))) {
      errors[f.name] = `Must be one of ${f.options.join(', ')}`;
    }
  }
  return errors;
}

/** Build the params payload: drops undefined values and empty arrays without defaults. */
export function cleanParams(schema: JsonSchema, values: ParamValues): ParamValues {
  const out: ParamValues = {};
  for (const f of fieldsFromSchema(schema)) {
    const v = values[f.name];
    if (v === undefined || v === '') continue;
    if (Array.isArray(v) && v.length === 0 && !f.hasDefault) continue;
    out[f.name] = v;
  }
  return out;
}
