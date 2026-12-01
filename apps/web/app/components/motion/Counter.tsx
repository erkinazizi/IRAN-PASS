import { useInView } from "motion/react";
import { useEffect, useRef, useState } from "react";

import { formatNumber } from "~/i18n/format";
import { useLocale } from "~/i18n/use-locale";
import { usePrefersReducedMotion } from "~/lib/device";

const COUNT_MS = 1200;
/** Frames can be so slow that counting takes far longer. The real number must not wait for it. */
const DEADLINE_MS = 1500;

/**
 * Counts up to its value when it first scrolls into view. Screen readers only get the final value.
 * It shows the final value right away with reduced motion, or if anime.js fails to load.
 */
export function Counter({ value }: { value: number }) {
  const locale = useLocale();
  const reducedMotion = usePrefersReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  /** Null when not counting. */
  const [counted, setCounted] = useState<number | null>(null);

  useEffect(() => {
    if (!inView || reducedMotion) return;
    let cancelled = false;
    let stop = () => {};

    void import("animejs/animation").then(
      ({ animate }) => {
        if (cancelled) return;
        const counter = { value: 0 };
        const animation = animate(counter, {
          value,
          duration: COUNT_MS,
          ease: "outExpo",
          onUpdate: () => setCounted(Math.round(counter.value)),
          onComplete: () => setCounted(null),
        });
        const finish = () => {
          animation.cancel();
          setCounted(null);
        };
        const deadline = setTimeout(finish, DEADLINE_MS);
        stop = () => {
          clearTimeout(deadline);
          finish();
        };
      },
      () => {},
    );
    return () => {
      cancelled = true;
      stop();
    };
  }, [inView, reducedMotion, value]);

  return (
    <span ref={ref}>
      <span aria-hidden className="tabular-nums">
        {formatNumber(locale, counted ?? value)}
      </span>
      <span className="sr-only">{formatNumber(locale, value)}</span>
    </span>
  );
}
