import { useSyncExternalStore } from "react";

export type Route = { inboxId?: string; requestId?: string };

export function parseRoute(path: string): Route {
  const m = path.match(/^\/inbox\/([\w-]+)(?:\/r\/([\w-]+))?\/?$/);
  return m ? { inboxId: m[1], requestId: m[2] } : {};
}

export function routePath(r: Route): string {
  if (!r.inboxId) return "/";
  return `/inbox/${r.inboxId}${r.requestId ? `/r/${r.requestId}` : ""}`;
}

const listeners = new Set<() => void>();
window.addEventListener("popstate", () => listeners.forEach((l) => l()));

export function navigate(r: Route, replace = false): void {
  const path = routePath(r);
  if (path === window.location.pathname) return;
  history[replace ? "replaceState" : "pushState"](null, "", path);
  listeners.forEach((l) => l());
}

export function useRoute(): Route {
  const path = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => window.location.pathname,
  );
  return parseRoute(path);
}
