import { useEffect, useRef } from "react";

import { usePrefersReducedMotion } from "~/lib/device";

const ANIMATIONS = {
  check: () => import("./lottie/check.json"),
  plane: () => import("./lottie/plane.json"),
  passport: () => import("./lottie/passport.json"),
};

export type LottieIconName = keyof typeof ANIMATIONS;

/**
 * A decorative icon that plays once, in the text color. The player and the icon load on demand. If
 * that fails, the space stays empty, and nothing loads at all with reduced motion.
 */
export function LottieIcon({ name }: { name: LottieIconName }) {
  const reducedMotion = usePrefersReducedMotion();
  const containerRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || reducedMotion) return;
    let cancelled = false;
    let destroy = () => {};

    void Promise.all([
      // The light build only draws SVG, and has no expressions, which would need eval().
      import("lottie-web/build/player/lottie_light"),
      ANIMATIONS[name](),
    ]).then(
      ([{ default: lottie }, { default: animationData }]) => {
        if (cancelled) return;
        const animation = lottie.loadAnimation({
          container,
          // lottie-web changes the data it is given.
          animationData: structuredClone(animationData),
          renderer: "svg",
          loop: false,
          autoplay: true,
        });
        destroy = () => animation.destroy();
      },
      () => {},
    );
    return () => {
      cancelled = true;
      destroy();
    };
  }, [name, reducedMotion]);

  if (reducedMotion) return null;
  return <span ref={containerRef} aria-hidden className="block size-12 [&_path]:stroke-current" />;
}
