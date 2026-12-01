export interface ResponseSettings {
  status: number;
  contentType: string;
  body: string;
  delayMs: number;
}

export interface Inbox {
  id: string;
  name: string;
  createdAt: number;
  requestCount: number;
  lastRequestAt: number | null;
  response: ResponseSettings;
}

export interface RequestSummary {
  id: string;
  inboxId: string;
  receivedAt: number;
  method: string;
  path: string;
  query: string;
  headers: [string, string][];
  bodySize: number;
  contentType: string | null;
  ip: string | null;
  /** Event name worked out by the server (e.g. "invoice.paid"), if any. */
  hint?: string | null;
}

export interface CapturedRequest extends RequestSummary {
  bodyBase64: string;
}

export interface ReplayResult {
  url: string;
  status?: number;
  statusText?: string;
  headers?: [string, string][];
  body?: string;
  truncated?: boolean;
  error?: string;
  durationMs: number;
}
