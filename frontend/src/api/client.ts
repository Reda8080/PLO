import type { ApiErrorBody } from './types';

export const API_BASE: string = (import.meta.env?.VITE_API_BASE as string | undefined) ?? '/api/v1';

/** Error thrown for any non-2xx API response; carries the backend error envelope. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown[];
  readonly requestId?: string | null;

  constructor(status: number, body: ApiErrorBody) {
    super(body.message || `Request failed (${status})`);
    this.name = 'ApiError';
    this.status = status;
    this.code = body.code;
    this.details = body.details ?? [];
    this.requestId = body.request_id;
  }

  /** Human readable message including field-level validation details. */
  get detailText(): string {
    const parts = this.details
      .map((d) => {
        if (d && typeof d === 'object' && 'msg' in d) {
          const loc = Array.isArray((d as { loc?: unknown[] }).loc)
            ? (d as { loc: unknown[] }).loc.filter((x) => x !== 'body').join('.')
            : '';
          return loc ? `${loc}: ${(d as { msg: string }).msg}` : (d as { msg: string }).msg;
        }
        return typeof d === 'string' ? d : '';
      })
      .filter(Boolean);
    return parts.join('; ');
  }
}

function parseErrorBody(status: number, text: string): ApiErrorBody {
  try {
    const parsed = JSON.parse(text) as { error?: ApiErrorBody; detail?: unknown };
    if (parsed && parsed.error && typeof parsed.error.message === 'string') return parsed.error;
    if (parsed && parsed.detail) {
      return { code: 'http_error', message: String(parsed.detail), details: [] };
    }
  } catch {
    /* non-JSON body */
  }
  return { code: 'http_error', message: text || `HTTP ${status}`, details: [] };
}

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  query?: Record<string, string | number | boolean | null | undefined>;
  json?: unknown;
  body?: BodyInit;
}

export function buildUrl(path: string, query?: RequestOptions['query']): string {
  const url = `${API_BASE}${path}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== '') params.set(k, String(v));
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

export async function apiFetch<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { query, json, headers, ...rest } = opts;
  const init: RequestInit = { ...rest, headers: { Accept: 'application/json', ...(headers ?? {}) } };
  if (json !== undefined) {
    init.body = JSON.stringify(json);
    (init.headers as Record<string, string>)['Content-Type'] = 'application/json';
  }
  let res: Response;
  try {
    res = await fetch(buildUrl(path, query), init);
  } catch (e) {
    throw new ApiError(0, {
      code: 'network_error',
      message: 'Cannot reach the HawkFlow API. Is the backend running?',
      details: [String(e)],
    });
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!res.ok) throw new ApiError(res.status, parseErrorBody(res.status, text));
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    const d = err.detailText;
    return d ? `${err.message} — ${d}` : err.message;
  }
  if (err instanceof Error) return err.message;
  return String(err);
}
