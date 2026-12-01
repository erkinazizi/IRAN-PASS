import { useCallback, useEffect, useState } from "react";

import { API_URL } from "./api";

const TIMEOUT_MS = 60_000;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    /** Set for problems that the person can fix. See `AppError` in the API. */
    readonly code: string | null,
  ) {
    super(`Request failed with status ${status}`);
  }
}

/** A file is sent as it is. The API checks what it really contains. */
function getBody(body: object | File | undefined): RequestInit {
  if (!body) return {};
  if (body instanceof File) return { headers: { "content-type": body.type }, body };
  return { headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

/** Sends the session cookie. Unlike `useResource`, nothing is ever cached. */
export async function privateRequest<T>(
  method: "GET" | "POST" | "PUT" | "PATCH",
  path: string,
  body?: object | File,
): Promise<T> {
  const response = await fetch(API_URL + path, {
    method,
    credentials: "include",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    ...getBody(body),
  });
  if (response.ok) {
    return (response.status === 204 ? undefined : await response.json()) as T;
  }
  const error: { code?: unknown } = await response.json().catch(() => ({}));
  throw new ApiError(response.status, typeof error.code === "string" ? error.code : null);
}

export type RemoteData<T> =
  { status: "loading" } | { status: "error"; error: unknown } | { status: "ready"; data: T };

async function load<T>(path: string): Promise<RemoteData<T>> {
  try {
    return { status: "ready", data: await privateRequest<T>("GET", path) };
  } catch (error) {
    return { status: "error", error };
  }
}

/** Loads data when the page opens, and again after `reload`, which keeps the old data visible. */
export function usePrivateData<T>(path: string): {
  result: RemoteData<T>;
  reload: () => Promise<void>;
} {
  const [loaded, setLoaded] = useState<{ path: string; result: RemoteData<T> } | null>(null);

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
