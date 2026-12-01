import { vi } from "vitest";

/** jsdom has no media queries. */
export function stubMedia({ reducedMotion = false, wide = true } = {}) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches:
      (reducedMotion && query === "(prefers-reduced-motion: reduce)") ||
      (wide && query.startsWith("(min-width")),
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

/** jsdom has no IntersectionObserver. Everything counts as visible. */
export function stubVisibility() {
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(private readonly callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        const entry = { target, isIntersecting: true } as IntersectionObserverEntry;
        this.callback([entry], this as unknown as IntersectionObserver);
      }
      unobserve() {}
      disconnect() {}
    },
  );
}
