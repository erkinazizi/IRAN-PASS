// @vitest-environment jsdom
import {
  isLocale,
  type Locale,
  type Sponsor,
  SPONSORED_STATUSES,
  VisaStatus,
} from "@iran-pass/shared";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LazySponsors } from "~/components/sponsors/LazySponsors";
import { getI18n } from "~/i18n/i18n";
import { clearImpressions } from "~/lib/impressions";
import { clearResources } from "~/lib/resource";

import { countryResponse } from "./fixtures/api";

const featured: Sponsor = {
  id: 7,
  name: "First agency",
  logoUrl: "/api/files/logo",
  description: "About us",
  languages: ["fa", "en"],
  isFeatured: true,
};
const normal: Sponsor = {
  id: 8,
  name: "Second agency",
  logoUrl: null,
  description: null,
  languages: [],
  isFeatured: false,
};

let sponsors: Sponsor[];
let reportStatus: number;
let posts: { path: string; body: unknown; init: RequestInit }[];
let observed: { element: Element; show: () => void }[];

beforeEach(() => {
  sponsors = [featured, normal];
  reportStatus = 204;
  posts = [];
  observed = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const { pathname, searchParams } = new URL(url);
      if (init.method === "POST") {
        posts.push({ path: pathname, body: JSON.parse(init.body as string), init });
        return new Response(null, { status: reportStatus });
      }
      const lang = searchParams.get("lang");
      const response = isLocale(lang) ? countryResponse("CA", lang) : null;
      if (!response) return new Response(null, { status: 404 });
      return Response.json({ ...response, country: { ...response.country, sponsors } });
    }),
  );
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(readonly callback: (entries: { isIntersecting: boolean }[]) => void) {}
      observe(element: Element) {
        observed.push({ element, show: () => this.callback([{ isIntersecting: true }]) });
      }
      disconnect() {}
    },
  );
});

afterEach(() => {
  cleanup();
  clearResources();
  clearImpressions();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function open(locale: Locale = "en", status: VisaStatus = VisaStatus.VISA_REQUIRED) {
  render(
    <MemoryRouter initialEntries={[`/${locale}`]}>
      <I18nextProvider i18n={getI18n(locale)}>
        <LazySponsors iso2="CA" name="Canada" status={status} heading="h2" />
      </I18nextProvider>
    </MemoryRouter>,
  );
}

describe("sponsors", () => {
  it.each([
    ["en", "Sponsored"],
    ["fa", "حامی"],
  ] as const)("always have a label and a safe, counted link (%s)", async (locale, label) => {
    open(locale);
    const links = await screen.findAllByRole<HTMLAnchorElement>("link");
    expect(links.map(({ href }) => new URL(href).pathname)).toEqual(["/go/7", "/go/8"]);
    for (const link of links) {
      expect(link.rel).toBe("sponsored noopener");
      expect(within(link.closest("li")!).getByText(label)).toBeTruthy();
    }
    if (locale === "en") expect(document.body.textContent).not.toMatch(/\p{Script=Arabic}/u);
  });

  it("show nothing without sponsors, or for a country that cannot have any", async () => {
    sponsors = [];
    open();
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(screen.queryByRole("heading")).toBeNull();
    cleanup();

    vi.mocked(fetch).mockClear();
    for (const status of Object.values(VisaStatus)) {
      if (!SPONSORED_STATUSES.includes(status)) open("en", status);
    }
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("impressions", () => {
  it("are sent together, once, and only for sponsors that were on the screen", async () => {
    open();
    await waitFor(() => expect(observed).toHaveLength(2));
    vi.useFakeTimers();
    act(() => {
      for (const { show } of observed) show();
      observed[0]?.show();
    });
    expect(posts).toEqual([]);
    vi.advanceTimersByTime(1000);
    expect(posts).toMatchObject([
      {
        path: "/api/events/impression",
        body: { sponsorshipIds: [7, 8] },
        init: { keepalive: true, credentials: "omit" },
      },
    ]);
    observed[0]?.show();
    vi.advanceTimersByTime(5000);
    expect(posts).toHaveLength(1);
  });

  it("are sent at once when the visitor leaves", async () => {
    open();
    await waitFor(() => expect(observed).toHaveLength(2));
    observed[1]?.show();
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    document.dispatchEvent(new Event("visibilitychange"));
    visibility.mockRestore();
    expect(posts.map(({ body }) => body)).toEqual([{ sponsorshipIds: [8] }]);
  });
});

describe("reports", () => {
  it("can be sent, and sent again after a problem", async () => {
    open();
    await userEvent.click(
      await screen.findByRole("button", { name: "Report this agency: First agency" }),
    );
    await userEvent.selectOptions(screen.getByLabelText("What is the problem?"), "other");
    await userEvent.type(screen.getByLabelText("Details (optional)"), "Details");

    reportStatus = 429;
    await userEvent.click(screen.getByRole("button", { name: "Send report" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    reportStatus = 204;
    await userEvent.click(screen.getByRole("button", { name: "Send report" }));
    expect((await screen.findByRole("status")).textContent).toContain("Thank you");
    expect(posts.at(-1)).toMatchObject({
      path: "/api/reports",
      body: { sponsorshipId: 7, reason: "other", details: "Details" },
    });
  });
});
