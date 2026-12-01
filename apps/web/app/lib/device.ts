import { useCallback, useSyncExternalStore } from "react";

/** Follows a media query live. False on the server and during hydration. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export function usePrefersReducedMotion(): boolean {
  return useMediaQuery("(prefers-reduced-motion: reduce)");
}

/** Browsers that do not report a core count are treated as low-end. */
export function isLowEndDevice(): boolean {
  return (navigator.hardwareConcurrency || 0) <= 4;
}
