import { domAnimation, LazyMotion, MotionConfig } from "motion/react";
import type { ReactNode } from "react";

import { usePrefersReducedMotion } from "~/lib/device";

/**
 * The features are not loaded on demand: elements that animate in start out hidden, and would
 * stay hidden if that download failed.
 */
export function MotionRoot({ children }: { children: ReactNode }) {
  // Motion's own reducedMotion="user" still fades. This turns every animation off.
  const reducedMotion = usePrefersReducedMotion();
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig
        skipAnimations={reducedMotion}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      >
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}
