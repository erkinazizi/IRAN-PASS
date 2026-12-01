// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type RefObject, useEffect, useImperativeHandle } from "react";
import { I18nextProvider } from "react-i18next";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import Globe3D from "~/components/map/Globe3D";
import { getI18n } from "~/i18n/i18n";
import { buildPlaces } from "~/lib/places";
import { buildMapLayout } from "~/lib/world-map";

import { stubMedia } from "./browser-stubs";
import { visaCountries } from "./fixtures/api";
import { topology } from "./fixtures/topology";

interface FakeGlobeProps {
  ref: RefObject<unknown>;
  onGlobeReady: () => void;
  onGlobeClick: (position: { lat: number; lng: number }) => void;
  ringsData: object[];
}

const fake = vi.hoisted(() => ({
  controls: { autoRotate: false, enableZoom: true },
  pointOfView: vi.fn(() => ({ altitude: 2 })),
  paint: vi.fn(),
  rings: [] as object[],
  click: (() => {}) as FakeGlobeProps["onGlobeClick"],
}));

// jsdom has neither WebGL nor canvas.
vi.mock("react-globe.gl", () => ({
  default: function FakeGlobe({ ref, onGlobeReady, onGlobeClick, ringsData }: FakeGlobeProps) {
    useImperativeHandle(ref, () => ({
      controls: () => fake.controls,
      pointOfView: fake.pointOfView,
    }));
    useEffect(() => {
      fake.click = onGlobeClick;
      fake.rings = ringsData;
    });
    // Once, like the real globe
    useEffect(() => onGlobeReady(), []);
    return null;
  },
}));
vi.mock("~/lib/globe-surface", () => ({
  GLOBE_MARKER_RADIUS: 1,
  createGlobeSurface: () => ({ material: {}, paint: fake.paint, dispose: () => {} }),
}));

const layout = buildMapLayout(topology, buildPlaces("en", visaCountries("en")));
const onSelect = vi.fn();

function globe(selectedId: string | null) {
  return (
    <I18nextProvider i18n={getI18n("en")}>
      <Globe3D
        layout={layout}
        filter="online"
        selectedId={selectedId}
        onSelect={onSelect}
        onHover={() => {}}
      />
    </I18nextProvider>
  );
}

beforeEach(() => {
  stubMedia();
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(600);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private readonly callback: () => void) {}
      observe() {
        this.callback();
      }
      disconnect() {}
    },
  );
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("rotates slowly until stopped, and starts at Iran", async () => {
  render(globe(null));
  expect(fake.controls).toMatchObject({ autoRotate: true, enableZoom: false });
  expect(fake.rings).toHaveLength(1);
  expect(fake.pointOfView).toHaveBeenCalledOnce();
  expect(fake.pointOfView).toHaveBeenCalledWith(
    expect.objectContaining({ lat: expect.closeTo(32.6, 0), lng: expect.closeTo(54.3, 0) }),
    0,
  );
  expect(fake.paint).toHaveBeenCalledWith({
    layout,
    filter: "online",
    selectedId: null,
    theme: "dark",
  });

  await userEvent.click(screen.getByRole("button", { name: "Stop animation" }));
  expect(fake.controls.autoRotate).toBe(false);
  expect(fake.rings).toEqual([]);
});

it("never rotates or animates with reduced motion", () => {
  stubMedia({ reducedMotion: true });
  const { rerender } = render(globe(null));
  expect(fake.controls.autoRotate).toBe(false);
  expect(fake.rings).toEqual([]);
  expect(screen.queryByRole("button", { name: /animation/ })).toBeNull();

  rerender(globe("GE"));
  expect(fake.pointOfView).toHaveBeenCalledTimes(2);
  expect(fake.pointOfView).toHaveBeenLastCalledWith(expect.anything(), 0);
});

it("turns to a place selected elsewhere, including one without a shape", () => {
  const { rerender } = render(globe(null));
  rerender(globe("SG"));
  expect(fake.pointOfView).toHaveBeenLastCalledWith(
    expect.objectContaining({ lat: expect.closeTo(1.4, 0), lng: expect.closeTo(103.8, 0) }),
    1000,
  );
  expect(fake.controls.autoRotate).toBe(false);
});

it("selects the country that was clicked, and nothing in the sea", () => {
  render(globe(null));
  act(() => fake.click({ lat: 0, lng: -30 }));
  expect(onSelect).not.toHaveBeenCalled();
  act(() => fake.click({ lat: 41.7, lng: 44.8 }));
  expect(onSelect).toHaveBeenCalledExactlyOnceWith("GE");
});
