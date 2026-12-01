import { type RefObject, useEffect } from "react";

import { impressionUrl } from "./api";

const DELAY_MS = 1000;
/** The API's limit for one request. */
const BATCH_SIZE = 20;

// Once per page load. The API also counts each visitor only once a day.
const seen = new Set<number>();
let queue: number[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

/** Sends what is waiting. A failed request is not repeated: counting must never bother anyone. */
export function sendImpressions() {
  clearTimeout(timer);
  timer = undefined;
  while (queue.length > 0) {
    const sponsorshipIds = queue.slice(0, BATCH_SIZE);
    queue = queue.slice(BATCH_SIZE);
    void fetch(impressionUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sponsorshipIds }),
      credentials: "omit",
      // Lets it finish after the visitor leaves the page.
      keepalive: true,
    }).catch(() => {});
  }
}

function record(id: number) {
  if (seen.has(id)) return;
  seen.add(id);
  queue.push(id);
  timer ??= setTimeout(sendImpressions, DELAY_MS);
}

/** For tests. */
export function clearImpressions() {
  clearTimeout(timer);
  timer = undefined;
  seen.clear();
  queue = [];
}

/** Counts a sponsor once at least half of it is on the screen. */
export function useImpression(ref: RefObject<HTMLElement | null>, id: number) {
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some(({ isIntersecting }) => isIntersecting)) record(id);
      },
      { threshold: 0.5 },
    );
    observer.observe(element);

    const sendIfHidden = () => {
      if (document.visibilityState === "hidden") sendImpressions();
    };
    document.addEventListener("visibilitychange", sendIfHidden);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", sendIfHidden);
    };
  }, [ref, id]);
}
