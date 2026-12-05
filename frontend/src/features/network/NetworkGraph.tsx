import cytoscape, { type Core, type ElementDefinition } from 'cytoscape';
import { useEffect, useMemo, useRef } from 'react';
import type { GraphEdge, GraphNode, NetworkGraphData } from '../../api/types';
import { riskColor } from '../../lib/palette';
import { Icon } from '../../components/ui/Icon';

export type GraphSelection = { kind: 'node'; data: GraphNode } | { kind: 'edge'; data: GraphEdge } | null;

const SHAPES: Record<string, string> = {
  station: 'round-rectangle',
  junction: 'diamond',
  intersection: 'diamond',
  stop: 'ellipse',
  depot: 'rectangle',
};

/** Cytoscape network graph: preset x/y positions scaled to fit, colour = risk, dashed = single track. */
export function NetworkGraph({
  graph,
  height = 460,
  onSelect,
  selectedId,
}: {
  graph: NetworkGraphData;
  height?: number;
  onSelect?: (sel: GraphSelection) => void;
  selectedId?: string | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const cyRef = useRef<Core | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const elements = useMemo<ElementDefinition[]>(() => {
    const xs = graph.nodes.map((n) => n.x);
    const ys = graph.nodes.map((n) => n.y);
    const w = Math.max(...xs) - Math.min(...xs) || 1;
    const h = Math.max(...ys) - Math.min(...ys) || 1;
    const scale = 1000 / Math.max(w, h);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const nodes: ElementDefinition[] = graph.nodes.map((n) => ({
      group: 'nodes',
      data: {
        id: n.id,
        label: n.label && n.label !== n.id ? `${n.id} · ${n.label}` : n.id,
        color: riskColor(n.security_risk),
        shape: SHAPES[n.kind] ?? 'ellipse',
        nres: n.resources.length,
        size: 18 + Math.min(n.resources.length, 6) * 3,
      },
      position: { x: (n.x - minX) * scale, y: (n.y - minY) * scale },
    }));
    // merge parallel / opposite edges visually via bezier
    const edges: ElementDefinition[] = graph.edges.map((e) => ({
      group: 'edges',
      data: {
        id: `e:${e.id}`,
        source: e.source,
        target: e.target,
        color: riskColor(e.safety_risk),
        style: e.single_track ? 'dashed' : 'solid',
        width: 2 + Math.min(e.capacity, 6) * 0.6,
      },
    }));
    return [...nodes, ...edges];
  }, [graph]);

  useEffect(() => {
    if (!ref.current) return;
    const cy = cytoscape({
      container: ref.current,
      elements,
      layout: { name: 'preset', fit: true, padding: 40 },
      minZoom: 0.05,
      maxZoom: 6,
      wheelSensitivity: 0.25,
      boxSelectionEnabled: false,
      style: [
        {
          selector: 'node',
          style: {
            'background-color': 'data(color)',
            shape: 'data(shape)' as never,
            width: 'data(size)',
            height: 'data(size)',
            label: 'data(label)',
            'font-size': 11,
            color: '#1e293b',
            'text-valign': 'bottom',
            'text-margin-y': 4,
            'text-background-color': '#ffffff',
            'text-background-opacity': 0.85,
            'text-background-padding': '2px',
            'border-width': 1.5,
            'border-color': '#334155',
          },
        },
        {
          selector: 'edge',
          style: {
            width: 'data(width)',
            'line-color': 'data(color)',
            'line-style': 'data(style)' as never,
            'line-dash-pattern': [8, 5],
            'curve-style': 'bezier',
            opacity: 0.9,
          },
        },
        { selector: ':selected', style: { 'border-width': 4, 'border-color': '#0b2a3f', 'line-color': '#0b2a3f', 'overlay-opacity': 0 } },
        { selector: 'edge:selected', style: { width: 7 } },
      ],
    });
    cy.on('tap', 'node', (evt) => {
      const n = graph.nodes.find((x) => x.id === evt.target.id());
      if (n) onSelectRef.current?.({ kind: 'node', data: n });
    });
    cy.on('tap', 'edge', (evt) => {
      const id = String(evt.target.id()).slice(2);
      const e = graph.edges.find((x) => x.id === id);
      if (e) onSelectRef.current?.({ kind: 'edge', data: e });
    });
    cy.on('tap', (evt) => {
      if (evt.target === cy) onSelectRef.current?.(null);
    });
    cyRef.current = cy;
    const ro = new ResizeObserver(() => {
      cy.resize();
      cy.fit(undefined, 40);
    });
    ro.observe(ref.current);
    return () => {
      ro.disconnect();
      cy.destroy();
      cyRef.current = null;
    };
  }, [elements, graph]);

  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.elements().unselect();
    if (selectedId) cy.getElementById(selectedId).select();
  }, [selectedId]);

  return (
    <div className="relative">
      <div
        ref={ref}
        style={{ height }}
        className="w-full rounded-md border border-slate-200 bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] [background-size:16px_16px]"
        data-testid="network-graph"
        role="img"
        aria-label={`Network graph with ${graph.nodes.length} nodes and ${graph.edges.length} links`}
      />
      <div className="absolute right-2 top-2 flex gap-1">
        <button type="button" aria-label="Fit graph" title="Fit" onClick={() => cyRef.current?.fit(undefined, 40)} className="rounded border border-slate-300 bg-white p-1 text-slate-600 shadow-sm hover:bg-slate-50">
          <Icon name="fit" />
        </button>
      </div>
      <GraphLegend mode={graph.mode} />
    </div>
  );
}

function GraphLegend({ mode }: { mode: string }) {
  const grad = [0, 0.25, 0.5, 0.75, 1].map((v) => riskColor(v)).join(',');
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600">
      <span className="flex items-center gap-1.5">
        Risk (node = security, link = safety)
        <span className="inline-block h-2.5 w-24 rounded" style={{ background: `linear-gradient(to right, ${grad})` }} />
        <span className="text-slate-400">0 → 1</span>
      </span>
      <span className="flex items-center gap-1.5">
        <svg width="28" height="6" aria-hidden="true">
          <line x1="0" y1="3" x2="28" y2="3" stroke="#475569" strokeWidth="2.5" strokeDasharray="6 4" />
        </svg>
        single track
      </span>
      <span className="flex items-center gap-1.5">
        <svg width="28" height="6" aria-hidden="true">
          <line x1="0" y1="3" x2="28" y2="3" stroke="#475569" strokeWidth="2.5" />
        </svg>
        {mode === 'railway' ? 'double track' : 'road link'}
      </span>
      <span>node size ∝ number of {mode === 'railway' ? 'platforms' : 'bays / conflict zones'}</span>
    </div>
  );
}
