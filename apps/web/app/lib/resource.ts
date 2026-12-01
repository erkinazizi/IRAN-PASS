import { useEffect, useSyncExternalStore } from "react";

/** "empty" means the server answered 404: there is nothing to show, but nothing went wrong. */
export type Resource<T> =
  { status: "loading" } | { status: "ready"; data: T } | { status: "empty" } | { status: "error" };

const TIMEOUT_MS = 20_000;
const LOADING: Resource<never> = { status: "loading" };

// Every URL is fetched once per page load, so switching view or language back is instant.
const cache = new Map<string, Resource<unknown>>();
const listeners = new Set<() => void>();

function store(url: string, resource: Resource<unknown>) {
  cache.set(url, resource);
  for (const listener of listeners) listener();
}

async function request(url: string): Promise<Resource<unknown>> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (response.status === 404) return { status: "empty" };
    if (!response.ok) return { status: "error" };
    return { status: "ready", data: await response.json() };
  } catch {
    return { status: "error" };
  }
}

/** Fetches a URL unless it is loaded or loading. Call it again to retry. */
export async function loadResource(url: string): Promise<void> {
  const status = cache.get(url)?.status;
  if (status === "loading" || status === "ready") return;
  store(url, LOADING);
  store(url, await request(url));
}

/** For tests. */
export function clearResources() {
  cache.clear();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Loads JSON in the browser only: the server and hydration always see "loading". */
export function useResource<T>(url: string): Resource<T> {
  const resource = useSyncExternalStore(
    subscribe,
    () => cache.get(url) ?? LOADING,
    () => LOADING,
  );
  useEffect(() => {
    void loadResource(url);
  }, [url]);
  return resource as Resource<T>;
}
