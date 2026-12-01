import { useCallback, useEffect, useState } from "react";

import { API_URL } from "./api";

const TIMEOUT_MS = 60_000;

export class AdminApiError extends Error {
  constructor(
    readonly status: number,
    /** Set for problems that an admin can fix. See `AdminError` in the API. */
    readonly code: string | null,
  ) {
    super(`Admin request failed with status ${status}`);
  }
}

/** Sends the session cookie. Unlike `useResource`, nothing is ever cached. */
export async function adminRequest<T>(
  method: "GET" | "POST" | "PATCH",
  path: string,
  body?: object,
): Promise<T> {
  const response = await fetch(`${API_URL}/api/admin${path}`, {
    method,
    credentials: "include",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    ...(body
      ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }
      : {}),
  });
  if (response.ok) {
    return (response.status === 204 ? undefined : await response.json()) as T;
  }
  const error: { code?: unknown } = await response.json().catch(() => ({}));
  throw new AdminApiError(response.status, typeof error.code === "string" ? error.code : null);
}

export type AdminData<T> =
  { status: "loading" } | { status: "error"; error: unknown } | { status: "ready"; data: T };

async function load<T>(path: string): Promise<AdminData<T>> {
  try {
    return { status: "ready", data: await adminRequest<T>("GET", path) };
  } catch (error) {
    return { status: "error", error };
  }
}

/** Loads data when the page opens, and again after `reload`, which keeps the old data visible. */
export function useAdminData<T>(path: string): {
  result: AdminData<T>;
  reload: () => Promise<void>;
} {
  const [loaded, setLoaded] = useState<{ path: string; result: AdminData<T> } | null>(null);

  useEffect(() => {
    let current = true;
    void load<T>(path).then((result) => {
      if (current) setLoaded({ path, result });
    });
    return () => {
      current = false;
    };
  }, [path]);

  const reload = useCallback(async () => {
    setLoaded({ path, result: await load<T>(path) });
  }, [path]);

  return { result: loaded?.path === path ? loaded.result : { status: "loading" }, reload };
}
