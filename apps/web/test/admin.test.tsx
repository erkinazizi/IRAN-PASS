// @vitest-environment jsdom
import {
  type AdminEntry,
  type AdminSnapshotDetail,
  VERIFICATION_MAX_AGE_DAYS,
} from "@iran-pass/shared";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getI18n } from "~/i18n/i18n";
import { isStale } from "~/lib/admin-entries";
import AdminLayout from "~/routes/admin/layout";
import SnapshotPage from "~/routes/admin/snapshot";
import Snapshots from "~/routes/admin/snapshots";

const snapshot = {
  periodJalali: "1405-09",
  periodGregorian: "2026-12",
  createdAt: "2026-12-01T08:00:00.000Z",
};

const changed: AdminEntry = {
  id: 10,
  iso2: "GE",
  nameFa: "گرجستان",
  nameEn: "Georgia",
  status: "E_VISA",
  maxStayDays: null,
  notesFa: null,
  notesEn: null,
  sourceUrl: null,
  sourceA: "e-visa",
  sourceB: "45",
  hasConflict: true,
  verifiedAt: null,
  before: { status: "VISA_FREE", maxStayDays: 45, notesFa: null, notesEn: null },
  isChanged: true,
  needsReview: true,
};

/** Checked today. */
const unchanged: AdminEntry = {
  ...changed,
  id: 11,
  iso2: "AM",
  nameFa: "ارمنستان",
  nameEn: "Armenia",
  status: "VISA_FREE",
  sourceA: "90",
  sourceB: null,
  hasConflict: false,
  verifiedAt: new Date().toISOString(),
  isChanged: false,
  needsReview: false,
};

let detail: AdminSnapshotDetail;
let loggedIn: boolean;
/** Method, path and body of every change. */
let sent: [method: string, path: string, body: unknown][];
/** Overrides the answer to a request. */
let fail: (method: string, path: string) => Response | undefined;

const json = (body: object, status = 200) => Response.json(body, { status });

async function respond(url: string, init: RequestInit = {}): Promise<Response> {
  const method = init.method ?? "GET";
  const path = new URL(url).pathname.replace("/api/admin", "");
  const body = typeof init.body === "string" ? JSON.parse(init.body) : undefined;
  expect(init.credentials).toBe("include");
  const failure = fail(method, path);
  if (failure) return failure;

  if (path === "/login") {
    loggedIn = body.password === "right";
    return loggedIn ? json({ id: 1, email: body.email }) : json({}, 401);
  }
  if (!loggedIn) return json({}, 401);
  if (method !== "GET") sent.push([method, path, body]);
  if (path === "/logout") loggedIn = false;
  if (path === "/me") return json({ id: 1, email: "admin@example.com" });
  if (path === "/snapshots") return json([detail.snapshot]);
  if (method === "GET") return json(detail);
  if (path === "/entries/10") {
    const { verified, ...values } = body;
    const verifiedAt = verified ? new Date().toISOString() : null;
    detail.entries[0] = { ...changed, ...values, verifiedAt, needsReview: !verified };
  }
  if (path.endsWith("/publish")) {
    detail.snapshot = { ...detail.snapshot, status: "PUBLISHED", publishedAt: snapshot.createdAt };
    return json({ publishedAt: snapshot.createdAt, rebuild: "failed" });
  }
  if (path === "/rebuild") return json({ rebuild: "triggered" });
  return new Response(null, { status: 204 });
}

beforeEach(() => {
  loggedIn = true;
  sent = [];
  fail = () => undefined;
  detail = {
    snapshot: {
      ...snapshot,
      id: 2,
      status: "DRAFT",
      publishedAt: null,
      summaryFa: null,
      summaryEn: null,
    },
    base: { ...snapshot, id: 1, status: "PUBLISHED", publishedAt: "2026-11-01T08:00:00.000Z" },
    isOutdated: false,
    entries: [changed, unchanged],
    removed: [],
  };
  vi.stubGlobal("fetch", vi.fn(respond));
  // jsdom does not implement modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function open(path: string) {
  const router = createMemoryRouter(
    [
      {
        path: "/admin",
        element: (
          <I18nextProvider i18n={getI18n("fa")}>
            <AdminLayout />
          </I18nextProvider>
        ),
        children: [
          { path: "snapshots", element: <Snapshots /> },
          { path: "snapshots/:id", element: <SnapshotPage /> },
        ],
      },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

const publishButton = () =>
  screen.findByRole<HTMLButtonElement>("button", { name: "انتشار این نسخه" });

describe("logging in", () => {
  it("shows nothing private until then, and explains a wrong password", async () => {
    loggedIn = false;
    open("/admin/snapshots");
    await userEvent.type(await screen.findByLabelText("ایمیل"), "admin@example.com");
    await userEvent.type(screen.getByLabelText("گذرواژه"), "wrong");
    expect(screen.queryByRole("table")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "ورود" }));
    expect((await screen.findByRole("alert")).textContent).toContain("اشتباه");

    await userEvent.clear(screen.getByLabelText("گذرواژه"));
    await userEvent.type(screen.getByLabelText("گذرواژه"), "right");
    await userEvent.click(screen.getByRole("button", { name: "ورود" }));
    expect(await screen.findByRole("link", { name: "آذر ۱۴۰۵" })).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "خروج" }));
    expect(await screen.findByLabelText("گذرواژه")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("is asked for again when the session ends", async () => {
    let calls = 0;
    // The session ends right after the page checks it.
    fail = (_method, path) => {
      if (path === "/me" && calls++ === 0) return undefined;
      return json({}, 401);
    };
    open("/admin/snapshots");
    expect(await screen.findByLabelText("گذرواژه")).toBeTruthy();
  });
});

describe("reviewing a draft", () => {
  it("shows each change before and after, the sources, and what still needs a review", async () => {
    open("/admin/snapshots/2");
    const card = (await screen.findByRole("heading", { name: /^گرجستان/ })).closest("article")!;
    expect(card.textContent).toMatch(/قبل.*بدون ویزا.*۴۵ روز.*بعد.*ویزای آنلاین/);
    expect(card.textContent).toContain("e-visa");
    expect(card.textContent).toContain("اختلاف منابع");
    // Only what needs a review is shown at first.
    expect(screen.queryByRole("heading", { name: /^ارمنستان/ })).toBeNull();
    expect((await publishButton()).disabled).toBe(true);
    expect(screen.getByText(/۱ کشور باید با منبع رسمی/)).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: /^همه/ }));
    expect(screen.getByRole("heading", { name: /^ارمنستان/ })).toBeTruthy();
  });

  it("saves a checked entry, warns about a missing English note, then allows publishing", async () => {
    open("/admin/snapshots/2");
    await userEvent.click(await screen.findByRole("button", { name: /^ویرایش/ }));
    expect((await publishButton()).disabled).toBe(true);

    await userEvent.type(screen.getByLabelText("یادداشت فارسی"), "یادداشت");
    expect(screen.getByText("یادداشت انگلیسی خالی است.")).toBeTruthy();
    const checkbox = screen.getByRole<HTMLInputElement>("checkbox");
    await userEvent.click(checkbox);
    expect(checkbox.checked).toBe(true);
    // A value changed after the check was not checked.
    await userEvent.type(screen.getByLabelText("نشانی منبع رسمی"), "https://example.com");
    expect(checkbox.checked).toBe(false);
    await userEvent.click(checkbox);
    const form = within(checkbox.closest("form")!);
    await userEvent.click(form.getByRole("button", { name: "ذخیره" }));

    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toEqual([
      "PATCH",
      "/entries/10",
      {
        status: "E_VISA",
        maxStayDays: null,
        notesFa: "یادداشت",
        notesEn: "",
        sourceUrl: "https://example.com",
        verified: true,
      },
    ]);
    await waitFor(async () => expect((await publishButton()).disabled).toBe(false));
  });

  it("publishes only after a confirmation, and can retry a failed rebuild", async () => {
    detail.entries = [unchanged];
    open("/admin/snapshots/2");
    await userEvent.click(await publishButton());
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "انصراف" }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(sent).toEqual([]);

    await userEvent.click(await publishButton());
    await userEvent.click(screen.getByRole("button", { name: "بله، منتشر شود" }));
    expect(await screen.findByText(/درخواست بازسازی سایت ناموفق بود/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "انتشار این نسخه" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^ویرایش/ })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "تلاش دوباره برای بازسازی" }));
    expect(await screen.findByText(/بازسازی سایت آغاز شد/)).toBeTruthy();
    expect(sent.map(([, path]) => path)).toEqual(["/snapshots/2/publish", "/rebuild"]);
  });

  it("explains why the server refused to publish", async () => {
    detail.entries = [unchanged];
    fail = (_method, path) =>
      path.endsWith("/publish") ? json({ code: "OUTDATED" }, 409) : undefined;
    open("/admin/snapshots/2");
    await userEvent.click(await publishButton());
    await userEvent.click(screen.getByRole("button", { name: "بله، منتشر شود" }));
    expect((await screen.findByRole("alert")).textContent).toContain("نسخه‌ی دیگری منتشر شده");
  });

  it.each([
    ["it is outdated", () => (detail.isOutdated = true)],
    [
      "a country was removed",
      () => detail.removed.push({ iso2: "SG", nameFa: "سنگاپور", nameEn: "Singapore" }),
    ],
  ])("cannot be published if %s", async (_, change) => {
    detail.entries = [unchanged];
    change();
    open("/admin/snapshots/2");
    expect((await publishButton()).disabled).toBe(true);
  });

  it("keeps unsaved changes unless the admin agrees to lose them", async () => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal("confirm", confirm);
    const router = open("/admin/snapshots/2");
    await userEvent.type(await screen.findByLabelText("خلاصه‌ی فارسی"), "خلاصه");
    expect((await publishButton()).disabled).toBe(true);

    await userEvent.click(screen.getByRole("link", { name: "بازگشت به فهرست" }));
    await waitFor(() => expect(confirm).toHaveBeenCalledOnce());
    expect(router.state.location.pathname).toBe("/admin/snapshots/2");

    confirm.mockReturnValue(true);
    await userEvent.click(screen.getByRole("link", { name: "بازگشت به فهرست" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/admin/snapshots"));
  });

  it("cannot edit a published snapshot", async () => {
    detail.snapshot = { ...detail.snapshot, status: "PUBLISHED", publishedAt: snapshot.createdAt };
    open("/admin/snapshots/2");
    expect(await screen.findByText(/قابل ویرایش نیست/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^ویرایش/ })).toBeNull();
    expect(screen.getByLabelText("خلاصه‌ی فارسی").closest("fieldset")?.disabled).toBe(true);
  });
});

it("treats entries as out of date after the same time as the API", () => {
  const day = 24 * 60 * 60 * 1000;
  const now = new Date("2026-12-01T00:00:00Z");
  const ago = (days: number) => ({
    verifiedAt: new Date(now.getTime() - days * day).toISOString(),
  });
  expect(isStale({ verifiedAt: null }, now)).toBe(true);
  expect(isStale(ago(VERIFICATION_MAX_AGE_DAYS), now)).toBe(false);
  expect(isStale(ago(VERIFICATION_MAX_AGE_DAYS + 1), now)).toBe(true);
});
