import { useAnimate } from "motion/react-mini";
import { type ReactNode, useEffect, useRef } from "react";
import { useLocation } from "react-router";

import { useLocale } from "~/i18n/use-locale";
import { usePrefersReducedMotion } from "~/lib/device";

import { inlineEndOffset } from "./direction";

/** Marks the parts of a page that slide. */
export const PAGE_SLIDE = { "data-page-slide": "" };

/**
 * Animates the page after navigation. It never remounts the page, so switching language keeps the
 * globe and everything else as it was. The first page does not animate, so it appears at once.
 *
 * The whole page only fades. Moving it would also move the fixed country panel inside it, because
 * a transform becomes the reference for fixed elements. Only marked parts slide.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const [scope, animate] = useAnimate<HTMLDivElement>();
  const locale = useLocale();
  const reducedMotion = usePrefersReducedMotion();
  // Static hosts serve "/fa" as "/fa/": that is the same page.
  const page = useLocation().pathname.replace(/\/+$/, "");
  const previousPageRef = useRef(page);

  useEffect(() => {
    if (previousPageRef.current === page) return;
    previousPageRef.current = page;
    if (reducedMotion) return;

    const options = { duration: 0.35, ease: "easeOut" } as const;
    animate(scope.current, { opacity: [0, 1] }, options);
    const sliding = scope.current.querySelectorAll("[data-page-slide]");
    if (sliding.length) {
      const offset = inlineEndOffset(locale, 32);
      animate(sliding, { transform: [`translateX(${offset}px)`, "none"] }, options);
    }
  }, [page, locale, reducedMotion, animate, scope]);

  return <div ref={scope}>{children}</div>;
}
