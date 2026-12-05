import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { API_BASE } from '../api/client';
import type { ProgressEvent, Run, RunStatus } from '../api/types';
import { TERMINAL_STATUSES } from '../api/types';

export type ProgressTransport = 'idle' | 'ws' | 'sse' | 'poll';

export interface RunProgressState {
  /** Latest event received (any transport). */
  event: ProgressEvent | null;
  /** Progress events received so far (for live mini-convergence). */
  history: ProgressEvent[];
  status: RunStatus | null;
  transport: ProgressTransport;
  /** True once a terminal event (completed / failed / cancelled) was observed. */
  done: boolean;
}

export interface UseRunProgressOptions {
  /** Initial status of the run, if known; terminal statuses skip streaming entirely. */
  initialStatus?: RunStatus | null;
  pollIntervalMs?: number;
  /** Number of WebSocket connection failures before falling back to SSE. */
  wsMaxFailures?: number;
  wsBackoffMs?: number;
  /** Disable a transport (mainly for tests). */
  disableWebSocket?: boolean;
  disableSse?: boolean;
}

const isTerminal = (s: string | null | undefined): s is RunStatus =>
  !!s && (TERMINAL_STATUSES as string[]).includes(s);

function wsUrl(runId: string): string {
  const loc = window.location;
  const proto = loc.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${loc.host}/ws/runs/${runId}`;
}

/**
 * Live progress for a run: WebSocket `/ws/runs/{id}` → fallback SSE `/runs/{id}/events`
 * → fallback 2 s polling of `GET /runs/{id}`. WebSocket reconnects with exponential backoff.
 */
export function useRunProgress(runId: string | null | undefined, opts: UseRunProgressOptions = {}) {
  const {
    initialStatus = null,
    pollIntervalMs = 2000,
    wsMaxFailures = 2,
    wsBackoffMs = 500,
    disableWebSocket = false,
    disableSse = false,
  } = opts;
  const qc = useQueryClient();
  const [state, setState] = useState<RunProgressState>({
    event: null,
    history: [],
    status: initialStatus,
    transport: 'idle',
    done: isTerminal(initialStatus),
  });
  const initialTerminal = isTerminal(initialStatus);
  const optsRef = useRef({ pollIntervalMs, wsMaxFailures, wsBackoffMs, disableWebSocket, disableSse });
  optsRef.current = { pollIntervalMs, wsMaxFailures, wsBackoffMs, disableWebSocket, disableSse };

  useEffect(() => {
    if (!runId || initialTerminal) return;
    let disposed = false;
    let finished = false;
    let ws: WebSocket | null = null;
    let es: EventSource | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let wsFailures = 0;
    const o = optsRef.current;

    setState({ event: null, history: [], status: initialStatus, transport: 'idle', done: false });

    const cleanupTransports = () => {
      if (timer) clearTimeout(timer);
      timer = null;
      if (ws) {
        ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null;
        try {
          ws.close();
        } catch {
          /* ignore */
        }
        ws = null;
      }
      if (es) {
        es.close();
        es = null;
      }
    };

    const finish = (status: RunStatus) => {
      if (finished) return;
      finished = true;
      cleanupTransports();
      setState((s) => ({ ...s, status, done: true }));
      qc.invalidateQueries({ queryKey: ['runs'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    };

    const handleEvent = (ev: ProgressEvent) => {
      if (disposed || finished) return;
      if (ev.type === 'log') return;
      setState((s) => {
        const status: RunStatus | null =
          ev.type === 'progress' ? 'running' : isTerminal(ev.type) ? ev.type : ((ev.status as RunStatus) ?? s.status);
        const history =
          ev.type === 'progress' && ev.iteration != null && s.history.at(-1)?.iteration !== ev.iteration
            ? [...s.history, ev].slice(-500)
            : s.history;
        return { ...s, event: ev.type === 'progress' || !s.event ? ev : { ...s.event, ...ev }, history, status };
      });
      if (isTerminal(ev.type)) finish(ev.type);
    };

    const startPolling = () => {
      if (disposed || finished) return;
      setState((s) => ({ ...s, transport: 'poll' }));
      let delay = o.pollIntervalMs;
      const tick = async () => {
        if (disposed || finished) return;
        try {
          const res = await fetch(`${API_BASE}/runs/${runId}`, { headers: { Accept: 'application/json' } });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const run = (await res.json()) as Run;
          delay = o.pollIntervalMs;
          qc.setQueryData(['runs', 'detail', runId], run);
          if (run.last_event) handleEvent({ ...run.last_event, type: 'progress' });
          else setState((s) => ({ ...s, status: run.status }));
          if (isTerminal(run.status)) {
            handleEvent({ type: run.status as ProgressEvent['type'], run_id: run.id, progress: run.progress });
            return;
          }
        } catch {
          delay = Math.min(delay * 2, 10000);
        }
        if (!disposed && !finished) timer = setTimeout(tick, delay);
      };
      void tick();
    };

    const startSse = () => {
      if (disposed || finished) return;
      if (o.disableSse || typeof window.EventSource === 'undefined') {
        startPolling();
        return;
      }
      setState((s) => ({ ...s, transport: 'sse' }));
      try {
        es = new EventSource(`${API_BASE}/runs/${runId}/events`);
      } catch {
        startPolling();
        return;
      }
      es.onmessage = (m) => {
        try {
          handleEvent(JSON.parse(m.data) as ProgressEvent);
        } catch {
          /* ignore malformed */
        }
      };
      es.onerror = () => {
        if (finished || disposed) return;
        es?.close();
        es = null;
        startPolling();
      };
    };

    const startWs = () => {
      if (disposed || finished) return;
      if (o.disableWebSocket || typeof window.WebSocket === 'undefined') {
        startSse();
        return;
      }
      let opened = false;
      try {
        ws = new WebSocket(wsUrl(runId));
      } catch {
        wsFailures += 1;
        scheduleWsRetry();
        return;
      }
      setState((s) => ({ ...s, transport: 'ws' }));
      ws.onopen = () => {
        opened = true;
        wsFailures = 0;
      };
      ws.onmessage = (m) => {
        try {
          handleEvent(JSON.parse(String(m.data)) as ProgressEvent);
        } catch {
          /* ignore malformed */
        }
      };
      ws.onerror = () => {
        /* onclose follows */
      };
      ws.onclose = () => {
        ws = null;
        if (disposed || finished) return;
        if (!opened) wsFailures += 1;
        scheduleWsRetry();
      };
    };

    const scheduleWsRetry = () => {
      if (wsFailures >= o.wsMaxFailures) {
        startSse();
        return;
      }
      const backoff = Math.min(o.wsBackoffMs * 2 ** wsFailures, 8000);
      timer = setTimeout(startWs, backoff);
    };

    startWs();
    return () => {
      disposed = true;
      cleanupTransports();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runId, initialTerminal, qc]);

  return state;
}
