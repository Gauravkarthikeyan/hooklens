import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import type { RequestSummary } from "./types";

export type LiveStatus = "connecting" | "live" | "offline";

/** History from the API, then new arrivals from the SSE stream, newest first. */
export function useLiveRequests(inboxId: string | undefined, onArrival?: () => void) {
  const arrival = useRef(onArrival);
  arrival.current = onArrival;
  const [requests, setRequests] = useState<RequestSummary[] | null>(null);
  const [status, setStatus] = useState<LiveStatus>("connecting");
  /** Ids that arrived while the page was open, so the list can flash them once. */
  const fresh = useRef(new Set<string>());

  const reload = useCallback(async () => {
    if (!inboxId) return;
    setRequests(await api.requests(inboxId));
  }, [inboxId]);

  useEffect(() => {
    if (!inboxId) return;
    let closed = false;
    setRequests(null);
    setStatus("connecting");
    fresh.current.clear();
    void api.requests(inboxId).then((list) => !closed && setRequests(list));

    const es = new EventSource(api.streamUrl(inboxId));
    es.addEventListener("ready", () => setStatus("live"));
    es.addEventListener("request", (e) => {
      const r = JSON.parse((e as MessageEvent<string>).data) as RequestSummary;
      fresh.current.add(r.id);
      setRequests((list) => (list?.some((x) => x.id === r.id) ? list : [r, ...(list ?? [])]));
      arrival.current?.();
    });
    // EventSource reconnects by itself; just reflect the state.
    es.onerror = () => setStatus(es.readyState === EventSource.CLOSED ? "offline" : "connecting");
    es.onopen = () => setStatus("live");
    return () => {
      closed = true;
      es.close();
    };
  }, [inboxId]);

  const remove = (id: string) => setRequests((list) => list?.filter((r) => r.id !== id) ?? null);
  return { requests, status, reload, remove, isFresh: (id: string) => fresh.current.has(id) };
}
