import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ModeSwitch } from '../components/layout/ModeSwitch';
import { ParamsForm } from '../features/optimization/ParamsForm';
import { validateParams } from '../features/optimization/schemaForm';
import { GanttChart } from '../features/schedule/GanttChart';
import { useUiStore } from '../store/uiStore';
import type { JsonSchema } from '../api/types';

const schema: JsonSchema = {
  properties: {
    population: { type: 'integer', default: 30, minimum: 2, maximum: 200, title: 'Population' },
    max_evals: { anyOf: [{ type: 'integer', minimum: 1 }, { type: 'null' }], default: null },
    seed_with_fcfs: { type: 'boolean', default: true },
    leader_selection: { type: 'string', default: 'random', pattern: '^(crowding_tournament|random)$' },
  },
};

describe('ParamsForm', () => {
  it('renders fields from schema and validates bounds', () => {
    const onChange = vi.fn();
    render(<ParamsForm schema={schema} values={{ population: 30 }} onChange={onChange} />);
    expect(screen.getByRole('spinbutton', { name: /population/i })).toBeInTheDocument();
    expect(screen.getByRole('checkbox')).toBeInTheDocument();
    expect(screen.getByRole('combobox')).toBeInTheDocument();
    expect(validateParams(schema, { population: 1 }).population).toMatch(/≥ 2/);
    expect(validateParams(schema, { population: 300 }).population).toMatch(/≤ 200/);
    expect(validateParams(schema, { population: 50, max_evals: null })).toEqual({});
  });
});

describe('GanttChart', () => {
  it('renders N bars and highlights delayed', () => {
    const bars = [0, 1, 2].map((i) => ({ id: `b${i}`, lane: 'L1', start: i * 100, end: i * 100 + 50, color: '#000', delayed: i === 1 }));
    render(<GanttChart lanes={[{ id: 'L1', label: 'L1' }]} bars={bars} timeRange={[0, 400]} width={800} />);
    const rects = screen.getAllByTestId('gantt-bar');
    expect(rects).toHaveLength(3);
    expect(rects.filter((r) => r.getAttribute('data-delayed') === 'true')).toHaveLength(1);
  });
});

describe('ModeSwitch', () => {
  it('switches mode', () => {
    render(<ModeSwitch />);
    fireEvent.click(screen.getByRole('radio', { name: 'Urban' }));
    expect(useUiStore.getState().mode).toBe('urban');
  });
});
