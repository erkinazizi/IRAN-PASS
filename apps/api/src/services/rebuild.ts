import type { RebuildStatus } from "@iran-pass/shared";

const TIMEOUT_MS = 15_000;

export interface RebuildWebhook {
  url: string;
  /** Sent as a bearer token, if the service needs one. */
  token: string | null;
}

/**
 * Asks the hosting service to build the website again. The data is already published by then, so
 * a failure is reported for a retry and never undoes it. The URL can contain a secret, so errors
 * must not include it.
 */
export async function triggerRebuild(
  webhook: RebuildWebhook | null,
  logFailure: (reason: string) => void,
): Promise<RebuildStatus> {
  if (!webhook) return "not-configured";
  try {
    const response = await fetch(webhook.url, {
      method: "POST",
      redirect: "error",
      headers: webhook.token ? { authorization: `Bearer ${webhook.token}` } : {},
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) return "triggered";
    logFailure(`HTTP ${response.status}`);
  } catch (error) {
    logFailure(error instanceof Error ? error.name : "unknown error");
  }
  return "failed";
}
