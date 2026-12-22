import { API_BASE } from '@shared/apiBase';

/** `code` is the reason the server gave; NETWORK means there was no answer, so nobody knows whether it was carried out. */
export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly field?: string,
  ) {
    super(code);
  }
}

interface Answer<Data> {
  data?: Data;
  code?: string;
  details?: { field?: string };
}

const TIMEOUT_MS = 20_000;

export async function request(path: string, init: RequestInit = {}, timeoutMs = TIMEOUT_MS): Promise<Response> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeoutMs);
  let response: Response;
  let answer: Answer<unknown>;
  try {
    response = await fetch(`${API_BASE}${path}`, { ...init, signal: abort.signal });
    if (response.ok) return response;
    answer = (await response.json().catch(() => ({}))) as Answer<unknown>;
  } catch {
    throw new ApiError('NETWORK');
  } finally {
    clearTimeout(timer);
  }
  // A proxy that gave up waiting (502, 504) says nothing about what the server did.
  throw new ApiError(answer.code ?? (response.status >= 500 ? 'NETWORK' : 'UNKNOWN'), answer.details?.field);
}

export async function requestData<Data>(path: string, init?: RequestInit, timeoutMs?: number): Promise<Data> {
  const response = await request(path, init, timeoutMs);
  const answer = (await response.json().catch(() => null)) as Answer<Data> | null;
  if (!answer || answer.data === undefined) throw new ApiError('NETWORK');
  return answer.data;
}
