// @vitest-environment jsdom
import {
  type Agency,
  type AgencyPayment,
  type AgencyStatsResponse,
  type Locale,
  type SlotsResponse,
  type Sponsorship,
} from "@iran-pass/shared";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RegisterForm } from "~/components/agency/AccountForms";
import { PriceTable } from "~/components/agency/PriceTable";
import { getI18n } from "~/i18n/i18n";
import { useLocale } from "~/i18n/use-locale";
import { clearResources } from "~/lib/resource";
import { findEndingSoon, getSponsorshipState, groupStats } from "~/lib/sponsorships";
import Buy from "~/routes/$lang/agency/buy";
import AgencyLayout from "~/routes/$lang/agency/layout";
import Overview from "~/routes/$lang/agency/overview";
import Payments from "~/routes/$lang/agency/payments";
import Profile from "~/routes/$lang/agency/profile";

const DAY_MS = 24 * 60 * 60 * 1000;
const inDays = (days: number) => new Date(Date.now() + days * DAY_MS).toISOString();

const sponsorship: Sponsorship = {
  id: 1,
  countryIso2: "CA",
  countryName: "Canada",
  position: 1,
  isFeatured: true,
  months: 1,
  startsAt: inDays(-26),
  endsAt: inDays(4),
  status: "ACTIVE",
  amount: 500,
  currency: "IRR",
  paymentId: 1,
  isCountryEligible: true,
};

const stats: AgencyStatsResponse = {
  days: 30,
  countries: [
    { iso2: "CA", name: "Canada" },
    { iso2: "SG", name: "Singapore" },
  ],
  rows: [
    { date: "2026-12-02", countryIso2: "CA", impressions: 10, clicks: 1 },
    { date: "2026-12-02", countryIso2: "SG", impressions: 5, clicks: 0 },
    { date: "2026-12-01", countryIso2: "CA", impressions: 30, clicks: 4 },
  ],
};

const slots: SlotsResponse = {
  country: { iso2: "CA", name: "Canada", tier: "A" },
  slots: [
    { position: 1, isFeatured: true, state: "free", availableFrom: inDays(0) },
    { position: 2, isFeatured: false, state: "free", availableFrom: inDays(0) },
    { position: 3, isFeatured: false, state: "taken", availableFrom: "2027-01-01T08:00:00Z" },
  ],
  prices: [
    { isFeatured: true, months: 1, currency: "IRR", amount: 9000 },
    { isFeatured: true, months: 1, currency: "USDT", amount: 90 },
    { isFeatured: false, months: 3, currency: "IRR", amount: 5000 },
    { isFeatured: false, months: 3, currency: "USDT", amount: 50 },
  ],
};

const payment: AgencyPayment = {
  id: 12,
  amount: 500,
  currency: "IRR",
  gateway: "manual",
  status: "PENDING",
  createdAt: "2026-12-01T08:00:00Z",
  dueAt: "2026-12-04T08:00:00Z",
  paidAt: null,
  receiptUrl: null,
  sponsorships: [{ ...sponsorship, status: "PENDING_PAYMENT" }],
  instructions: "Pay to the test account",
};

let agency: Agency;
let payments: AgencyPayment[];
let isLoggedIn: boolean;
let sent: { method: string; path: string; body: unknown }[];
let fail: (path: string) => Response | undefined;

async function respond(url: string, init: RequestInit = {}): Promise<Response> {
  const { pathname } = new URL(url);
  const method = init.method ?? "GET";
  if (pathname === "/api/sponsorship-prices") {
    return Response.json({ prices: slots.prices.map((price) => ({ ...price, tier: "A" })) });
  }
  const path = pathname.replace("/api/agency", "");
  expect(init.credentials).toBe("include");
  const body = typeof init.body === "string" ? JSON.parse(init.body) : init.body;
  if (method !== "GET") sent.push({ method, path, body });
  const failure = fail(path);
  if (failure) return failure;
  if (path === "/login") isLoggedIn = body.password === "right";
  if (path === "/register") return Response.json({}, { status: 201 });
  if (!isLoggedIn) return Response.json({}, { status: 401 });
  if (path === "/me" && method === "GET") return Response.json(agency);
  if (path === "/me") agency = { ...agency, ...body, status: "PENDING" };
  if (path === "/payments/12/receipt") payments = [{ ...payment, receiptUrl: "/api/files/r" }];
  if (method === "GET" && path === "/payments") return Response.json(payments);
  if (method === "GET" && path === "/sponsorships") return Response.json([sponsorship]);
  if (path === "/stats") return Response.json(stats);
  if (path === "/slots/countries") {
    return Response.json([slots.country, { iso2: "SG", name: "Singapore", tier: "C" }]);
  }
  if (path === "/slots/available") return Response.json(slots);
  if (path === "/sponsorships") return Response.json({ paymentId: 12, redirectUrl: null });
  return new Response(null, { status: 204 });
}

beforeEach(() => {
  isLoggedIn = true;
  sent = [];
  fail = () => undefined;
  payments = [payment];
  agency = {
    id: 1,
    email: "agency@example.com",
    status: "VERIFIED",
    logoUrl: null,
    licenseDocUrl: "/api/files/license",
    nameFa: "آژانس",
    nameEn: "Agency",
    websiteUrl: "https://example.com",
    phone: null,
    telegram: null,
    instagram: null,
    city: null,
    licenseNumber: null,
    descriptionFa: null,
    descriptionEn: null,
    languages: ["fa"],
    locale: "en",
  };
  vi.stubGlobal("fetch", vi.fn(respond));
});

afterEach(() => {
  cleanup();
  clearResources();
  vi.unstubAllGlobals();
});

function Layout() {
  return (
    <I18nextProvider i18n={getI18n(useLocale())}>
      <AgencyLayout />
    </I18nextProvider>
  );
}

function open(page = "", locale: Locale = "en") {
  const router = createMemoryRouter(
    [
      {
        path: "/:lang/agency",
        element: <Layout />,
        children: [
          { index: true, element: <Overview /> },
          { path: "profile", element: <Profile /> },
          { path: "buy", element: <Buy /> },
          { path: "payments", element: <Payments /> },
        ],
      },
    ],
    { initialEntries: [`/${locale}/agency${page}`] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

describe("accounts", () => {
  it("need a login, which explains a wrong password", async () => {
    isLoggedIn = false;
    open();
    await userEvent.type(await screen.findByLabelText("Email"), "agency@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "wrong");
    await userEvent.click(screen.getByRole("button", { name: "Log in" }));
    expect((await screen.findByRole("alert")).textContent).toContain("wrong");
    await userEvent.clear(screen.getByLabelText("Password"));
    await userEvent.type(screen.getByLabelText("Password"), "right");
    await userEvent.click(screen.getByRole("button", { name: "Log in" }));
    expect(await screen.findByRole("heading", { name: "Your slots" })).toBeTruthy();

    isLoggedIn = false;
    await userEvent.click(screen.getByRole("button", { name: "Log out" }));
    expect(await screen.findByLabelText("Password")).toBeTruthy();
  });

  it("ask for a login again when the session ends", async () => {
    fail = (path) => {
      if (path !== "/payments") return undefined;
      isLoggedIn = false;
      return Response.json({}, { status: 401 });
    };
    open("/payments");
    expect(await screen.findByLabelText("Password")).toBeTruthy();
  });

  it("are created in the page's language", async () => {
    const onRegister = vi.fn();
    const router = createMemoryRouter(
      [
        {
          path: "*",
          element: (
            <I18nextProvider i18n={getI18n("fa")}>
              <RegisterForm onRegister={onRegister} />
              <PriceTable />
            </I18nextProvider>
          ),
        },
      ],
      { initialEntries: ["/fa/for-agencies/"] },
    );
    render(<RouterProvider router={router} />);
    expect(await screen.findByText("۹٬۰۰۰ ریال")).toBeTruthy();

    await userEvent.type(screen.getByLabelText("نام فارسی"), "آژانس");
    await userEvent.type(screen.getByLabelText("نام انگلیسی"), "Agency");
    await userEvent.type(screen.getByLabelText("ایمیل"), "new@example.com");
    await userEvent.type(screen.getByLabelText(/^گذرواژه/), "a long enough password");
    const submit = () => userEvent.click(screen.getByRole("button", { name: "ثبت‌نام" }));

    fail = () => Response.json({ code: "EMAIL_TAKEN" }, { status: 409 });
    await submit();
    expect((await screen.findByRole("alert")).textContent).toContain("پیش‌تر");
    expect(onRegister).not.toHaveBeenCalled();
    // The site's daily limit is not the generic error.
    fail = () => Response.json({ code: "SIGNUPS_PAUSED" }, { status: 503 });
    await submit();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("فردا"));
    expect(onRegister).not.toHaveBeenCalled();
    fail = () => undefined;
    await submit();
    await waitFor(() => expect(onRegister).toHaveBeenCalledOnce());
    expect(sent.at(-1)).toMatchObject({ path: "/register", body: { locale: "fa" } });
  });
});

describe("the dashboard", () => {
  it("shows slots, a renewal notice and reports", async () => {
    open();
    const renew = await screen.findByRole("link", { name: "Renew it: Canada" });
    expect(renew.getAttribute("href")).toBe("/en/agency/buy?country=CA");

    const countries = await screen.findByRole("table", { name: "By country" });
    expect(countries.textContent).toContain("Canada40512.5%");
    expect(countries.textContent).toContain("Total45511.1%");
    const daily = screen.getByRole("table", { name: "By day" });
    expect(daily.textContent).toContain("Dec 2, 20261516.7%");
    await userEvent.selectOptions(screen.getByLabelText("Country"), "SG");
    expect(daily.textContent).toContain("Dec 2, 2026500%");
    expect(daily.textContent).not.toContain("Dec 1, 2026");
    expect(document.body.textContent).not.toMatch(/\p{Script=Arabic}/u);
  });

  it("uses Persian digits and Jalali dates in Persian", async () => {
    open("", "fa");
    const daily = await screen.findByRole("table", { name: "به تفکیک روز" });
    expect(daily.textContent).toContain("۱۱ آذر ۱۴۰۵۱۵۱۶٫۷٪");
  });
});

describe("the profile", () => {
  it("warns a verified agency before a change that needs a new review", async () => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal("confirm", confirm);
    open("/profile");
    await userEvent.type(await screen.findByLabelText("Phone"), "123");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(confirm).not.toHaveBeenCalled();
    // Nothing that is not part of the profile is sent.
    expect(Object.keys(sent[0]!.body as object)).not.toContain("status");

    agency.status = "VERIFIED";
    cleanup();
    open("/profile");
    await userEvent.type(await screen.findByLabelText("Name in English"), " Ltd");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(confirm).toHaveBeenCalledOnce();
    expect(sent).toHaveLength(1);

    confirm.mockReturnValue(true);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/waiting for review/)).toBeTruthy();
    expect(sent[1]).toMatchObject({ method: "PUT", body: { nameEn: "Agency Ltd" } });
  });

  it("checks files before uploading them", async () => {
    agency.status = "PENDING";
    open("/profile");
    const input = await screen.findByLabelText(/^License \(/);
    const user = userEvent.setup({ applyAccept: false });
    await user.upload(input, new File(["x"], "x.html", { type: "text/html" }));
    expect((await screen.findByRole("alert")).textContent).toContain("type and size");
    expect(sent).toEqual([]);

    const file = new File(["%PDF-"], "license.pdf", { type: "application/pdf" });
    await user.upload(input, file);
    expect((await screen.findByRole("status")).textContent).toContain("uploaded");
    expect(sent).toEqual([{ method: "POST", path: "/documents", body: file }]);
  });
});

describe("buying", () => {
  it("is not possible before verification", async () => {
    agency.status = "PENDING";
    open("/buy");
    expect(await screen.findByText(/once your agency is verified/)).toBeTruthy();
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("collects slots in one currency and places one order", async () => {
    const router = open("/buy?country=CA");
    const add = () => userEvent.click(screen.getByRole("button", { name: "Add to order" }));
    const taken = await screen.findByRole<HTMLInputElement>("radio", { name: /no\. 3/ });
    expect(taken.disabled).toBe(true);
    expect(screen.getByText("Taken until Jan 1, 2027")).toBeTruthy();

    await userEvent.click(screen.getByRole("radio", { name: /Featured slot/ }));
    await userEvent.click(screen.getByRole("radio", { name: /9,000 rials/ }));
    await add();
    expect(screen.getByRole<HTMLInputElement>("radio", { name: /Featured slot/ }).disabled).toBe(
      true,
    );
    await userEvent.click(screen.getByRole("radio", { name: /no\. 2/ }));
    expect(screen.queryByRole("radio", { name: /USDT/ })).toBeNull();
    await userEvent.click(screen.getByRole("radio", { name: /5,000 rials/ }));
    await add();
    const order = within(screen.getByRole("heading", { name: "Your order" }).closest("section")!);
    expect(order.getByText("14,000 rials")).toBeTruthy();

    fail = (path) =>
      path === "/sponsorships" ? Response.json({ code: "SLOT_TAKEN" }, { status: 409 }) : undefined;
    await userEvent.click(order.getByRole("button", { name: "Place order" }));
    expect((await screen.findByRole("alert")).textContent).toContain("no longer free");
    fail = () => undefined;
    await userEvent.click(
      order.getByRole("button", { name: "Remove: Canada, Standard slot (no. 2)" }),
    );
    await userEvent.click(order.getByRole("button", { name: "Place order" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/en/agency/payments"));
    expect(sent.at(-1)!.body).toEqual({
      currency: "IRR",
      items: [{ countryIso2: "CA", position: 1, months: 1 }],
    });
  });
});

describe("payments", () => {
  it("show how to pay until the receipt is there", async () => {
    open("/payments");
    expect(await screen.findByText("Pay to the test account")).toBeTruthy();
    expect(screen.getByText(/by Dec 4, 2026 at 11:30, Tehran time/)).toBeTruthy();
    const file = new File(["x"], "receipt.png", { type: "image/png" });
    await userEvent.upload(screen.getByLabelText(/^Payment receipt/), file);
    expect(await screen.findByText(/We have your receipt/)).toBeTruthy();
    expect(sent).toEqual([{ method: "POST", path: "/payments/12/receipt", body: file }]);
    expect(screen.queryByRole("button", { name: "Cancel order" })).toBeNull();
  });
});

describe("sponsorship states", () => {
  const now = new Date();

  it.each([
    ["ACTIVE", {}],
    ["EXPIRED", { endsAt: inDays(-1) }],
    ["SCHEDULED", { startsAt: inDays(1) }],
    ["HIDDEN", { isCountryEligible: false }],
    ["CANCELLED", { status: "CANCELLED" }],
  ] as const)("can be %s", (state, values) => {
    expect(getSponsorshipState({ ...sponsorship, ...values }, now)).toBe(state);
  });

  it("only need renewing at the end, and once", () => {
    const renewal = { ...sponsorship, id: 2, startsAt: sponsorship.endsAt, endsAt: inDays(34) };
    expect(findEndingSoon([sponsorship], now)).toEqual([sponsorship]);
    expect(findEndingSoon([{ ...sponsorship, endsAt: inDays(8) }], now)).toEqual([]);
    expect(findEndingSoon([sponsorship, renewal], now)).toEqual([]);
    expect(
      findEndingSoon([sponsorship, { ...renewal, status: "PENDING_PAYMENT" }], now),
    ).toHaveLength(1);
  });

  it("adds up reports", () => {
    expect(groupStats(stats.rows, "date")).toEqual([
      { key: "2026-12-02", impressions: 15, clicks: 1 },
      { key: "2026-12-01", impressions: 30, clicks: 4 },
    ]);
  });
});
