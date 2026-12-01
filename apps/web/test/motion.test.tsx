// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Counter } from "~/components/motion/Counter";
import { inlineEndOffset } from "~/components/motion/direction";
import { LottieIcon } from "~/components/motion/LottieIcon";
import { PAGE_SLIDE, PageTransition } from "~/components/motion/PageTransition";

import { stubMedia, stubVisibility } from "./browser-stubs";

const mocks = vi.hoisted(() => ({
  pageAnimate: vi.fn(),
  animate: vi.fn(),
  destroy: vi.fn(),
  loadAnimation: vi.fn(),
}));

vi.mock("motion/react-mini", async () => {
  const { useRef } = await import("react");
  return { useAnimate: () => [useRef(null), mocks.pageAnimate] };
});
vi.mock("animejs/animation", () => ({ animate: mocks.animate }));
vi.mock("lottie-web/build/player/lottie_light", () => ({
  default: { loadAnimation: mocks.loadAnimation },
}));

beforeEach(() => {
  stubMedia();
  stubVisibility();
  mocks.animate.mockReturnValue({ cancel: () => {} });
  mocks.loadAnimation.mockReturnValue({ destroy: mocks.destroy });
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

it("mirrors horizontal movement: from the left in Persian, from the right in English", () => {
  expect(inlineEndOffset("fa", 20)).toBe(-20);
  expect(inlineEndOffset("en", 20)).toBe(20);
});

describe("PageTransition", () => {
  function open(path: string) {
    const element = (
      <PageTransition>
        <input aria-label="Field" {...PAGE_SLIDE} />
      </PageTransition>
    );
    const router = createMemoryRouter([{ path: "*", element }], { initialEntries: [path] });
    render(<RouterProvider router={router} />);
    return router;
  }

  it.each([
    ["/fa", "/en", "translateX(32px)"],
    ["/en", "/fa", "translateX(-32px)"],
  ])("slides from %s to %s without remounting the page", async (from, to, transform) => {
    const router = open(from);
    const field = screen.getByLabelText("Field");
    expect(mocks.pageAnimate).not.toHaveBeenCalled();

    await act(() => router.navigate(to));
    expect(screen.getByLabelText("Field")).toBe(field);
    const [whole, sliding] = mocks.pageAnimate.mock.calls;
    // The fixed country panel would move with the page if the whole page had a transform.
    expect(whole?.[1]).toEqual({ opacity: [0, 1] });
    expect([...(sliding?.[0] ?? [])]).toEqual([field]);
    expect(sliding?.[1]).toEqual({ transform: [transform, "none"] });
  });

  it("ignores changes to the query string and the trailing slash", async () => {
    const router = open("/fa/");
    await act(() => router.navigate("/fa?country=GE"));
    expect(mocks.pageAnimate).not.toHaveBeenCalled();
  });

  it("does nothing with reduced motion", async () => {
    stubMedia({ reducedMotion: true });
    const router = open("/fa");
    await act(() => router.navigate("/en"));
    expect(mocks.pageAnimate).not.toHaveBeenCalled();
  });
});

describe("Counter", () => {
  async function open() {
    const router = createMemoryRouter([{ path: "*", element: <Counter value={113} /> }], {
      initialEntries: ["/fa"],
    });
    const { container } = render(<RouterProvider router={router} />);
    // Lets the dynamic import finish.
    await act(() => vi.dynamicImportSettled());
    return container;
  }

  it("counts up in the page's digits, and always gives screen readers the final value", async () => {
    const container = await open();
    const visible = container.querySelector("[aria-hidden]");
    const spoken = container.querySelector(".sr-only");
    await waitFor(() => expect(mocks.animate).toHaveBeenCalledOnce());

    const [counter, options] = mocks.animate.mock.calls[0] ?? [];
    expect(options.value).toBe(113);
    counter.value = 12.4;
    act(() => options.onUpdate());
    expect(visible?.textContent).toBe("۱۲");
    expect(spoken?.textContent).toBe("۱۱۳");

    act(() => options.onComplete());
    expect(visible?.textContent).toBe("۱۱۳");
  });

  it("shows the final value in time even if frames are too slow to finish counting", async () => {
    const cancel = vi.fn();
    mocks.animate.mockReturnValue({ cancel });
    const container = await open();
    const visible = container.querySelector("[aria-hidden]");
    await waitFor(() => expect(mocks.animate).toHaveBeenCalledOnce());
    const [counter, options] = mocks.animate.mock.calls[0] ?? [];
    counter.value = 101;
    act(() => options.onUpdate());
    expect(visible?.textContent).toBe("۱۰۱");

    // Neither another frame nor onComplete ever comes.
    await waitFor(() => expect(visible?.textContent).toBe("۱۱۳"), { timeout: 2000 });
    expect(cancel).toHaveBeenCalled();
  });

  it("shows the final value at once with reduced motion", async () => {
    stubMedia({ reducedMotion: true });
    const container = await open();
    expect(container.querySelector("[aria-hidden]")?.textContent).toBe("۱۱۳");
    expect(mocks.animate).not.toHaveBeenCalled();
  });
});

describe("LottieIcon", () => {
  it("plays once, and cleans up", async () => {
    const { container, unmount } = render(<LottieIcon name="plane" />);
    await waitFor(() => expect(mocks.loadAnimation).toHaveBeenCalledOnce());
    expect(mocks.loadAnimation.mock.calls[0]?.[0]).toMatchObject({
      container: container.firstChild,
      loop: false,
      animationData: { nm: "plane" },
    });
    unmount();
    expect(mocks.destroy).toHaveBeenCalledOnce();
  });

  it("loads nothing with reduced motion", async () => {
    stubMedia({ reducedMotion: true });
    const { container } = render(<LottieIcon name="check" />);
    await act(() => vi.dynamicImportSettled());
    expect(container.childElementCount).toBe(0);
    expect(mocks.loadAnimation).not.toHaveBeenCalled();
  });
});
