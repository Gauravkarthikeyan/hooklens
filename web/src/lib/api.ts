import type { CapturedRequest, Inbox, Provider, ReplayResult, RequestSummary, ResponseSettings } from "./types";

const TOKEN_KEY = "hooklens:token";

export class AuthError extends Error {}

export function getToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? "";
  } catch {
    return "";
  }
}

export function setToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    /* private mode: the token lasts for this page only */
  }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: {
      ...(init.body ? { "content-type": "application/json" } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  if (res.status === 401) throw new AuthError("This hooklens is protected. Enter its access token.");
  if (res.status === 204) return undefined as T;
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok && res.status !== 502) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
}

const json = (body: unknown) => ({ body: JSON.stringify(body) });

export const api = {
  inboxes: () => call<Inbox[]>("/inboxes"),
  inbox: (id: string) => call<Inbox>(`/inboxes/${id}`),
  createInbox: (name: string) => call<Inbox>("/inboxes", { method: "POST", ...json({ name }) }),
  renameInbox: (id: string, name: string) => call<Inbox>(`/inboxes/${id}`, { method: "PATCH", ...json({ name }) }),
  deleteInbox: (id: string) => call<void>(`/inboxes/${id}`, { method: "DELETE" }),
  setResponse: (id: string, r: ResponseSettings) => call<Inbox>(`/inboxes/${id}/response`, { method: "PUT", ...json(r) }),
  setVerify: (id: string, v: { provider: Provider; secret: string } | { provider: null }) =>
    call<Inbox>(`/inboxes/${id}/verify`, { method: "PUT", ...json(v) }),
  requests: (inboxId: string, before?: number, q?: string) =>
    call<RequestSummary[]>(`/inboxes/${inboxId}/requests?limit=100${before ? `&before=${before}` : ""}${q ? `&q=${encodeURIComponent(q)}` : ""}`),
  clear: (inboxId: string) => call<{ deleted: number }>(`/inboxes/${inboxId}/requests`, { method: "DELETE" }),
  request: (id: string) => call<CapturedRequest>(`/requests/${id}`),
  deleteRequest: (id: string) => call<void>(`/requests/${id}`, { method: "DELETE" }),
  replay: (id: string, target: string, resign = false) =>
    call<ReplayResult>(`/requests/${id}/replay`, { method: "POST", ...json({ target, resign }) }),
  /** The whole inbox as a JSON file; fetched (not linked) so the token header goes along. */
  exportInbox: async (inboxId: string) => {
    const token = getToken();
    const res = await fetch(`/api/inboxes/${inboxId}/export`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "hooklens-export.json";
    return { name, blob: await res.blob() };
  },
  /** EventSource can't send headers, so the token goes in the query string. */
  streamUrl: (inboxId: string) => {
    const token = getToken();
    return `/api/inboxes/${inboxId}/stream${token ? `?token=${encodeURIComponent(token)}` : ""}`;
  },
};

/** The public URL senders post to. */
export function captureUrl(inboxId: string): string {
  return `${window.location.origin}/h/${inboxId}`;
}
