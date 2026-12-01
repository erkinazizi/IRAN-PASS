// @vitest-environment jsdom
import { isLocale, VISA_COLORS } from "@iran-pass/shared";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  waitForElementToBeRemoved,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { I18nextProvider } from "react-i18next";
import { createMemoryRouter, MemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { VisaExplorer } from "~/components/map/VisaExplorer";
import { MotionRoot } from "~/components/motion/MotionRoot";
import { LanguageSwitcher } from "~/components/ui/language-switcher";
import { getI18n } from "~/i18n/i18n";
import { useLocale } from "~/i18n/use-locale";
import { DIMMED_OPACITY } from "~/lib/category-visuals";
import { clearResources } from "~/lib/resource";

import { stubMedia, stubVisibility } from "./browser-stubs";
import {
  changesList,
  changesPage,
  countryResponse,
  currentResponse,
  visaCountries,
} from "./fixtures/api";
import { topology } from "./fixtures/topology";

// jsdom has no WebGL or canvas. Both of these have their own tests.
vi.mock("~/components/map/Globe3D", () => ({ default: () => <div>Globe</div> }));

vi.mock("~/components/motion/LottieIcon", () => ({ LottieIcon: () => null }));

const PERSIAN = /\p{Script=Arabic}/u;

function respond(url: string): Response {
  if (url === "/geo/countries-110m.json") return Response.json(topology);
  const { pathname, searchParams } = new URL(url);
  const lang = searchParams.get("lang");
  if (!isLocale(lang)) return new Response(null, { status: 400 });
  if (pathname === "/api/changes") return Response.json(changesList(lang));
  if (pathname.startsWith("/api/changes/")) return Response.json(changesPage(lang));
  if (pathname === "/api/visa/current") return Response.json(currentResponse(lang));
  const country = countryResponse(pathname.replace("/api/visa/", ""), lang);
  return country ? Response.json(country) : new Response(null, { status: 404 });
}

const fetchMock = vi.fn<(url: string) => Promise<Response>>();
/** Requests for visa data. The latest changes are a separate part of the page. */
const requested = () =>
  fetchMock.mock.calls.map(([url]) => url).filter((url) => url.includes("/api/visa/"));

function stubDevice({ reducedMotion = false, cores = 8 } = {}) {
  stubMedia({ reducedMotion });
  stubVisibility();
  vi.spyOn(navigator, "hardwareConcurrency", "get").mockReturnValue(cores);
}

beforeEach(() => {
  fetchMock.mockImplementation(async (url) => respond(url));
  vi.stubGlobal("fetch", fetchMock);
  stubDevice();
});

afterEach(() => {
  cleanup();
  clearResources();
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function Page() {
  return (
    <I18nextProvider i18n={getI18n(useLocale())}>
      <MotionRoot>
        <LanguageSwitcher />
        <main>
          <VisaExplorer />
        </main>
      </MotionRoot>
    </I18nextProvider>
  );
}

function open(path: string) {
  const router = createMemoryRouter([{ path: "*", element: <Page /> }], {
    initialEntries: [path],
  });
  render(<RouterProvider router={router} />);
  return router;
}

const pressedView = async () =>
  (await screen.findByRole("group", { name: "Choose view" })).querySelector("[aria-pressed=true]")
    ?.textContent;

describe("default view", () => {
  it("is the globe", async () => {
    open("/en");
    expect(await pressedView()).toBe("Globe");
    expect(await screen.findByText("Globe", { selector: "div" })).toBeTruthy();
  });

  it.each([
    ["low-end devices", { cores: 4 }],
    ["devices that hide their core count", { cores: 0 }],
    ["reduced motion", { reducedMotion: true }],
  ])("is the flat map for %s", async (_, device) => {
    stubDevice(device);
    open("/en");
    expect(await pressedView()).toBe("Flat map");
  });

  it("never overrides the view in the URL", async () => {
    stubDevice({ reducedMotion: true });
    open("/en?view=globe");
    expect(await pressedView()).toBe("Globe");
  });
});

describe("flat map", () => {
  it("colors every shape and marker, and dims what the filter excludes", async () => {
    open("/en?view=map&status=online");
    const map = await screen.findByRole("img", { name: /world map/i });
    const drawn = [...map.querySelectorAll("[data-category]")];
    expect(map.querySelectorAll("[data-shape]")).toHaveLength(177);
    // 198 destinations, 7 territories, 2 areas without a code and Iran
    expect(drawn).toHaveLength(208);

    for (const element of drawn) {
      const id = /^url\(#(.+)\)$/.exec(element.getAttribute("fill") ?? "")?.[1] ?? "";
      const pattern = map.querySelector(`pattern[id="${id}"]`);
      expect(pattern?.querySelector("rect")?.getAttribute("fill")).toMatch(/^#[0-9A-F]{6}$/);
      expect(Number(getComputedStyle(element).opacity)).toBe(
        element.getAttribute("data-category") === "online" ? 1 : DIMMED_OPACITY,
      );
    }
    const online = map.querySelector("[data-category=online]")?.getAttribute("fill") ?? "";
    const rect = map.querySelector(`pattern[id="${online.slice(5, -1)}"] rect`);
    expect(rect?.getAttribute("fill")).toBe(VISA_COLORS.E_VISA);
  });

  it("opens the panel when a shape or a small country's marker is clicked", async () => {
    open("/en?view=map");
    const map = await screen.findByRole("img", { name: /world map/i });
    for (const [selector, name] of [
      ['[data-shape="Kosovo"]', "Kosovo"],
      ['[data-marker="SG"]', "Singapore"],
    ] as const) {
      const element = map.querySelector(selector);
      if (!element) throw new Error(`${selector} is missing`);
      // Not userEvent: its mouse events have no "view", which d3-zoom needs on mousedown.
      fireEvent.click(element);
      expect(await screen.findByRole("dialog", { name })).toBeTruthy();
    }
  });
});

describe("list view", () => {
  it("has every destination, the map's other territories and the home country", async () => {
    open("/en?view=list");
    const table = await screen.findByRole("table");
    const names = within(table)
      .getAllByRole("button")
      .map((button) => button.textContent);

    expect(names).toEqual(expect.arrayContaining(visaCountries("en").map(({ name }) => name)));
    expect(names).toEqual(
      expect.arrayContaining(["Greenland", "Western Sahara", "Northern Cyprus", "Somaliland"]),
    );
    expect(names).toHaveLength(208);
    expect(names).toEqual([...names].sort(new Intl.Collator("en").compare));

    const row = (name: string) => within(table).getByRole("row", { name: new RegExp(`^${name}`) });
    expect(row("Georgia").textContent).toContain("45 days");
    expect(row("Greenland").textContent).toContain("No data");
    expect(row("Iran").textContent).toContain("Passport's home country");
    expect(screen.getByText("208 countries and territories")).toBeTruthy();
  });

  it("shows only what the filter matches, and keeps the filter in the URL", async () => {
    const router = open("/en?view=list");
    await userEvent.click(await screen.findByRole("button", { name: /^Online/ }));

    const expected = visaCountries("en").filter(({ status }) => ["E_VISA", "ETA"].includes(status));
    expect(within(screen.getByRole("table")).getAllByRole("button")).toHaveLength(expected.length);
    expect(router.state.location.search).toBe("?view=list&status=online");

    await userEvent.click(screen.getByRole("button", { name: "All" }));
    expect(within(screen.getByRole("table")).getAllByRole("button")).toHaveLength(208);
    expect(router.state.location.search).toBe("?view=list");
  });

  it("uses Persian digits on the Persian page", async () => {
    open("/fa?view=list");
    expect(await screen.findByText("۲۰۸ کشور و قلمرو")).toBeTruthy();
    expect(screen.getByRole("row", { name: /^گرجستان/ }).textContent).toContain("۴۵ روز");
    expect(screen.getByText("آخرین به‌روزرسانی: ۱۰ آذر ۱۴۰۵")).toBeTruthy();
  });
});

describe("country panel", () => {
  it("shows all details, takes focus, and returns it when closed with Escape", async () => {
    const router = open("/en?view=list");
    const opener = await screen.findByRole("button", { name: "Georgia" });
    await userEvent.click(opener);

    const panel = await screen.findByRole("dialog", { name: "Georgia" });
    const source = await within(panel).findByRole("link", { name: "Open the official source" });
    expect(source.getAttribute("href")).toBe("https://example.com/georgia");
    expect(source.getAttribute("rel")).toContain("noopener");
    expect(panel.textContent).toContain("45 days");
    expect(panel.textContent).toContain("Test note");
    expect(panel.textContent).toContain("Nov 30, 2026");
    expect(panel.querySelector("img")?.getAttribute("src")).toBe("/flags/GE.svg");
    expect(document.activeElement).toBe(within(panel).getByRole("heading", { name: "Georgia" }));
    expect(within(panel).getByRole("link", { name: "All visa details" }).getAttribute("href")).toBe(
      "/en/country/georgia/",
    );

    await userEvent.keyboard("{Escape}");
    await waitForElementToBeRemoved(panel);
    expect(document.activeElement).toBe(opener);
    expect(router.state.location.search).toBe("?view=list");
  });

  it("leaves out details that do not exist", async () => {
    open("/en?view=list&country=SG");
    const panel = await screen.findByRole("dialog", { name: "Singapore" });
    await waitFor(() => expect(within(panel).queryByRole("status")).toBeNull());
    expect(within(panel).queryByRole("link", { name: "Open the official source" })).toBeNull();
    expect(panel.textContent).not.toMatch(/Verified|Notes|Maximum stay/);
  });

  it.each([
    ["IR", "Iran", "Passport's home country"],
    ["somaliland", "Somaliland", "No data"],
    ["northern-cyprus", "Northern Cyprus", "No data"],
  ])("never requests details for %s", async (id, name, text) => {
    open(`/en?view=list&country=${id}`);
    expect((await screen.findByRole("dialog", { name })).textContent).toContain(text);
    await waitFor(() => expect(requested()).toHaveLength(2));
    expect(requested().every((url) => url.includes("/api/visa/current"))).toBe(true);
  });

  it("ignores an unknown country in the URL", async () => {
    open("/en?view=list&country=nowhere");
    await screen.findByRole("table");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("can retry when only the details fail", async () => {
    let failing = true;
    fetchMock.mockImplementation(async (url) =>
      failing && url.includes("/api/visa/GE") ? new Response(null, { status: 500 }) : respond(url),
    );
    open("/en?view=list&country=GE");
    const panel = await screen.findByRole("dialog", { name: "Georgia" });
    expect((await within(panel).findByRole("alert")).textContent).toContain("could not be loaded");

    failing = false;
    await userEvent.click(within(panel).getByRole("button", { name: "Try again" }));
    expect(
      await within(panel).findByRole("link", { name: "Open the official source" }),
    ).toBeTruthy();
  });
});

describe("search", () => {
  it("finds Persian names on the English page without showing any Persian", async () => {
    open("/en?view=list");
    const input = await screen.findByRole("combobox", { name: "Search for a country" });
    await waitFor(() => expect(requested()).toHaveLength(2));

    await userEvent.type(input, "سنگاپور");
    const option = await screen.findByRole("option", { name: /^Singapore/ });
    expect(input.getAttribute("aria-activedescendant")).toBe(option.id);
    expect(document.querySelector("main")?.textContent).not.toMatch(PERSIAN);

    await userEvent.keyboard("{Enter}");
    expect(await screen.findByRole("dialog", { name: "Singapore" })).toBeTruthy();
    expect(document.activeElement?.textContent).toBe("Singapore");
  });

  it("finds English names on the Persian page, with the arrow keys", async () => {
    const router = open("/fa?view=list");
    await waitFor(() => expect(requested()).toHaveLength(2));
    await userEvent.type(await screen.findByRole("combobox"), "korea");
    expect(await screen.findAllByRole("option")).toHaveLength(2);

    await userEvent.keyboard("{ArrowDown}");
    const active = screen.getByRole("option", { selected: true });
    expect(screen.getAllByRole("option").indexOf(active)).toBe(1);
    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(router.state.location.search).toMatch(/country=K[PR]$/);
  });

  it("closes the results with Escape before it closes the panel", async () => {
    open("/en?view=list&country=GE");
    await userEvent.type(await screen.findByRole("combobox"), "fran");
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("option")).toBeNull();
    expect(screen.getByRole("dialog", { name: "Georgia" })).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("says when nothing matches", async () => {
    open("/en?view=list");
    await userEvent.type(await screen.findByRole("combobox"), "zzzz");
    expect(screen.getByText("No country found.")).toBeTruthy();
  });
});

it("removes the panel at once with reduced motion", async () => {
  stubDevice({ reducedMotion: true });
  open("/en?view=list&country=GE");
  await screen.findByRole("dialog");
  await userEvent.click(screen.getByRole("button", { name: "Close" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull(), { timeout: 100 });
});

it("keeps the selected country, view and filter when the language changes", async () => {
  const router = open("/fa?view=list&status=online&country=GE");
  expect(await screen.findByRole("dialog", { name: "گرجستان" })).toBeTruthy();

  const english = screen.getByRole("link", { name: "English" });
  await userEvent.click(english);

  const panel = await screen.findByRole("dialog", { name: "Georgia" });
  await within(panel).findByRole("link", { name: "Open the official source" });
  const { pathname, search } = router.state.location;
  expect(pathname + search).toBe("/en?view=list&status=online&country=GE");
  expect(document.querySelector("main")?.textContent).not.toMatch(PERSIAN);
  expect(document.activeElement).toBe(english);
});

describe("latest changes", () => {
  it.each([
    ["/en?view=list", "Latest changes: December 2026", "Georgia", "/en/changes/2026-12/"],
    ["/fa?view=list", "تازه‌ترین تغییرات: آذر ۱۴۰۵", "گرجستان", "/fa/changes/1405-09/"],
  ])("are shown on %s with a link to their page", async (path, title, name, href) => {
    open(path);
    const section = (await screen.findByRole("heading", { name: title })).closest("section")!;
    expect(section.textContent).toContain(name);
    const hrefs = within(section)
      .getAllByRole("link")
      .map((link) => link.getAttribute("href"));
    expect(hrefs).toContain(href);
  });

  it("are left out if there are none or they fail, without an error", async () => {
    fetchMock.mockImplementation(async (url) =>
      url.includes("/api/changes") ? new Response(null, { status: 500 }) : respond(url),
    );
    open("/en?view=list");
    await screen.findByRole("table");
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => url.includes("/api/changes"))).toBe(true),
    );
    expect(screen.queryByText(/Latest changes/)).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("loading problems", () => {
  it("shows an error and can retry", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    open("/en?view=list");
    expect((await screen.findByRole("alert")).textContent).toContain("could not be loaded");

    fetchMock.mockImplementation(async (url) => respond(url));
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("table")).toBeTruthy();
  });

  it("says when nothing is published yet", async () => {
    fetchMock.mockImplementation(async () => new Response(null, { status: 404 }));
    open("/en");
    expect(await screen.findByText(/No visa information has been published yet/)).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("can retry when only the map fails", async () => {
    let failing = true;
    fetchMock.mockImplementation(async (url) =>
      failing && url.startsWith("/geo/") ? new Response(null, { status: 500 }) : respond(url),
    );
    open("/en?view=map");
    await screen.findByRole("alert");
    failing = false;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("img", { name: /world map/i })).toBeTruthy();
  });
});

it("hydrates the prerendered page without a mismatch, then applies the URL", async () => {
  const container = document.createElement("div");
  document.body.append(container);
  // Prerendering knows neither the query string nor the device.
  container.innerHTML = renderToString(
    <MemoryRouter initialEntries={["/en"]}>
      <Page />
    </MemoryRouter>,
  );
  expect(container.textContent).toContain("Loading visa information");

  const onRecoverableError = vi.fn();
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  const root = hydrateRoot(
    container,
    <MemoryRouter initialEntries={["/en?view=list&country=GE"]}>
      <Page />
    </MemoryRouter>,
    { onRecoverableError },
  );
  try {
    expect(await screen.findByRole("table")).toBeTruthy();
    expect(screen.getByRole("dialog", { name: "Georgia" })).toBeTruthy();
    expect(onRecoverableError).not.toHaveBeenCalled();
    // This test does not wrap hydration in act(), so only look for hydration errors.
    expect(consoleError.mock.calls.filter(([text]) => /hydrat/i.test(String(text)))).toEqual([]);
  } finally {
    act(() => root.unmount());
    container.remove();
  }
});
