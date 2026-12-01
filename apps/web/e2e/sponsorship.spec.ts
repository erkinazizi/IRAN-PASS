import { type BrowserContext, devices, expect, type Page, test } from "@playwright/test";

// All of this is made up, and only exists in the test database.
const AGENCY = {
  email: "agency@example.com",
  password: "a made up test password",
  nameFa: "آژانس آزمایشی",
  nameEn: "Test Agency",
  website: "https://agency.example.com/visa",
};
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const PDF = Buffer.from("%PDF-1.4 test");
const PERSIAN = /\p{Script=Arabic}/u;

function getEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is missing`);
  return value;
}

async function runDailyJob(page: Page) {
  const response = await page.request.post("/api/internal/sponsorships/daily", {
    headers: { authorization: `Bearer ${getEnv("E2E_TOKEN")}` },
  });
  expect(response.ok()).toBe(true);
  return response.json();
}

async function endInDays(page: Page, days: number) {
  expect((await page.request.post(`/test/end-in-days/${days}`)).ok()).toBe(true);
}

/** The page must never be wider than the screen. */
async function expectNoOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
}

/** Presses a button, and then the same one in the confirmation. */
async function confirm(page: Page, button: string, subject: string) {
  // Browsers add a space before text that only screen readers get.
  await page.getByRole("button", { name: new RegExp(`^${button}\\s*: ${subject}$`) }).click();
  await page.getByRole("dialog").getByRole("button", { name: button }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

test("registration, verification, purchase, payment, display, report and expiry", async ({
  browser,
}) => {
  const contexts: BrowserContext[] = [];
  const openContext = async (options: Parameters<typeof browser.newContext>[0] = {}) => {
    const context = await browser.newContext(options);
    contexts.push(context);
    // Never visit a real website.
    await context.route(`${new URL(AGENCY.website).origin}/**`, (route) =>
      route.fulfill({ body: "The agency's website" }),
    );
    return context.newPage();
  };
  const agency = await openContext();
  const admin = await openContext();
  agency.on("dialog", (dialog) => void dialog.accept());

  await test.step("an agency registers in Persian", async () => {
    await agency.goto("/fa/");
    await expect(agency.locator("html")).toHaveAttribute("dir", "rtl");
    await agency.getByRole("link", { name: "شرایط و ثبت‌نام" }).click();
    await agency.getByLabel("نام فارسی").fill(AGENCY.nameFa);
    await agency.getByLabel("نام انگلیسی").fill(AGENCY.nameEn);
    await agency.getByLabel("ایمیل").fill(AGENCY.email);
    await agency.getByLabel(/^گذرواژه/).fill(AGENCY.password);
    await agency.getByRole("button", { name: "ثبت‌نام" }).click();
    await expect(agency).toHaveURL(/\/fa\/agency\/profile$/);

    await agency.getByLabel(/^وب‌سایت/).fill(AGENCY.website);
    await agency.getByLabel(/^توضیح فارسی/).fill("توضیح آزمایشی");
    await agency.getByRole("button", { name: "ذخیره" }).click();
    await expect(agency.getByText("ذخیره شد.")).toBeVisible();
    const license = { name: "license.pdf", mimeType: "application/pdf", buffer: PDF };
    await agency.getByLabel(/^مجوز \(/).setInputFiles(license);
    await expect(agency.getByText("فایل ارسال شد.")).toHaveCount(1);
    const logo = { name: "logo.png", mimeType: "image/png", buffer: PNG };
    await agency.getByLabel(/^لوگو \(/).setInputFiles(logo);
    await expect(agency.getByText("فایل ارسال شد.")).toHaveCount(2);

    await agency.getByRole("link", { name: "خرید جایگاه" }).click();
    await expect(agency.getByText("پس از تأیید شرکت می‌توانید جایگاه بخرید.")).toBeVisible();
  });

  await test.step("an admin sets prices and verifies the agency", async () => {
    await admin.goto("/admin/agencies");
    await admin.getByLabel("ایمیل").fill(getEnv("E2E_ADMIN_EMAIL"));
    await admin.getByLabel("گذرواژه").fill(getEnv("E2E_ADMIN_PASSWORD"));
    await admin.getByRole("button", { name: "ورود" }).click();

    await admin.getByRole("link", { name: "قیمت‌ها و تنظیمات" }).click();
    await admin.getByLabel("ریال، سطح C، جایگاه ویژه، ۱ ماه").fill("25000000");
    await admin.getByRole("button", { name: "ذخیره‌ی قیمت‌ها" }).click();
    await expect(admin.getByText("ذخیره شد.")).toHaveCount(1);
    const instructions = admin.getByRole("group", { name: "ریال" });
    await instructions.getByLabel("متن فارسی").fill("به حساب آزمایشی واریز کنید");
    await instructions.getByLabel("متن انگلیسی").fill("Pay to the test account");
    await instructions.getByRole("button", { name: "ذخیره" }).click();
    await expect(admin.getByText("ذخیره شد.")).toHaveCount(2);

    await admin.getByRole("link", { name: "شرکت‌ها" }).click();
    await confirm(admin, "تأیید", AGENCY.nameFa);
    await expect(admin.getByText("تأییدشده", { exact: true })).toBeVisible();
  });

  await test.step("the agency buys a slot in English and sends a receipt", async () => {
    await agency.goto("/en/agency/buy");
    await expect(agency.locator("html")).toHaveAttribute("dir", "ltr");
    await agency.getByLabel("Country").selectOption({ label: "Singapore (Tier C)" });
    await agency.getByRole("radio", { name: /^Featured slot/ }).check();
    await agency.getByRole("radio", { name: /25,000,000 rials/ }).check();
    await agency.getByRole("button", { name: "Add to order" }).click();
    await agency.getByRole("button", { name: "Place order" }).click();

    await expect(agency.getByText("Pay to the test account")).toBeVisible();
    const receipt = { name: "receipt.png", mimeType: "image/png", buffer: PNG };
    await agency.getByLabel(/^Payment receipt/).setInputFiles(receipt);
    await expect(agency.getByText("We have your receipt.")).toBeVisible();
    expect(await agency.locator("main").innerText()).not.toMatch(PERSIAN);
  });

  const visitor = await openContext();
  const label = { en: "Sponsored", fa: "حامی" };

  await test.step("nobody sees the sponsor before an admin confirms the payment", async () => {
    const loaded = visitor.waitForResponse("**/api/visa/SG?lang=en");
    await visitor.goto("/en/country/singapore/");
    await loaded;
    await expect(visitor.getByText(label.en, { exact: true })).toHaveCount(0);

    await admin.getByRole("link", { name: "پرداخت‌ها" }).click();
    await admin.getByLabel(/^شماره‌ی پیگیری/).fill("bank-1");
    await confirm(admin, "پرداخت شد", "سفارش ۱");
    await expect(admin.getByText("پرداخت‌شده", { exact: true })).toBeVisible();
  });

  await test.step("visitors see the sponsor, and the click reaches the agency", async () => {
    const counted = visitor.waitForResponse("**/api/events/impression");
    await visitor.reload();
    await expect(visitor.getByText(label.en, { exact: true })).toBeVisible();
    const link = visitor.getByRole("link", { name: AGENCY.nameEn });
    await expect(link).toHaveAttribute("rel", "sponsored noopener");
    await expect(link).toHaveAttribute("href", /^\/go\/\d+$/);
    // The Persian description has no English version, so there is none.
    expect(await visitor.locator("main").innerText()).not.toMatch(PERSIAN);
    await link.scrollIntoViewIfNeeded();
    expect((await counted).status()).toBe(204);
    const image = link.locator("img");
    await expect
      .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
      .toBe(1);

    const popup = visitor.waitForEvent("popup");
    await link.click();
    const site = await popup;
    await expect(site).toHaveURL(
      `${AGENCY.website}?utm_source=iran-pass&utm_medium=sponsored&utm_campaign=singapore`,
    );
    await site.close();
  });

  await test.step("the sponsor is in the country panel, in both languages and on phones", async () => {
    const { userAgent, viewport, isMobile, hasTouch, deviceScaleFactor } = devices["Pixel 7"];
    const phone = await openContext({
      userAgent,
      viewport,
      isMobile,
      hasTouch,
      deviceScaleFactor,
    });
    for (const page of [visitor, phone]) {
      for (const [locale, name] of [
        ["fa", AGENCY.nameFa],
        ["en", AGENCY.nameEn],
      ] as const) {
        await page.goto(`/${locale}/?view=list&country=SG`);
        const panel = page.getByRole("dialog");
        await expect(panel.getByText(label[locale], { exact: true })).toBeVisible();
        const link = panel.getByRole("link", { name });
        await expect(link).toBeVisible();
        await expectNoOverflow(page);
        if (page === phone) {
          // It is below the visible part of the panel, so it only counts after scrolling to it.
          const counted = page.waitForResponse("**/api/events/impression");
          await link.scrollIntoViewIfNeeded();
          expect((await counted).status()).toBe(204);
        }
        await page.goto(`/${locale}/for-agencies/`);
        await expect(page.getByRole("table")).toBeVisible();
        await expectNoOverflow(page);
      }
    }
  });

  await test.step("a visitor reports the agency to the admin", async () => {
    await visitor.goto("/en/country/singapore/");
    await visitor.getByRole("button", { name: /^Report this agency/ }).click();
    await visitor.getByLabel("Details (optional)").fill("A test report");
    await visitor.getByRole("button", { name: "Send report" }).click();
    await expect(visitor.getByText("Thank you.")).toBeVisible();
    await admin.getByRole("link", { name: "گزارش تخلف" }).click();
    await expect(admin.getByText("A test report")).toBeVisible();
    await confirm(admin, "بررسی شد", AGENCY.nameFa);
    await expect(admin.getByText("گزارش بازی وجود ندارد.")).toBeVisible();
  });

  await test.step("the agency sees its views and clicks", async () => {
    await agency.getByRole("link", { name: "Dashboard" }).click();
    await expect(agency.getByRole("cell", { name: "Active", exact: true })).toBeVisible();
    const row = agency
      .getByRole("table", { name: "By country" })
      .getByRole("row", { name: /^Singapore/ });
    // The desktop visitor and the phone count as two people. Each counts once, however many pages
    // and languages they open.
    await expect(row.getByRole("cell")).toHaveText(["2", "1", "50%"]);
  });

  await test.step("the agency gets one reminder, in its own language", async () => {
    await endInDays(agency, 3);
    expect(await runDailyJob(agency)).toMatchObject({ remindersSent: 1, expired: 0 });
    expect(await runDailyJob(agency)).toMatchObject({ remindersSent: 0, remindersFailed: 0 });
    const emails: string[] = await (await agency.request.get("/test/emails")).json();
    expect(emails).toHaveLength(1);
    expect(emails[0]).toContain(`To: ${AGENCY.email}`);
    await agency.reload();
    await expect(agency.getByRole("link", { name: /^Renew it\s*: Singapore$/ })).toBeVisible();
  });

  await test.step("the sponsor disappears when its time is over, and the slot is free", async () => {
    await endInDays(agency, -1);
    // Even before the daily job.
    const loaded = visitor.waitForResponse("**/api/visa/SG?lang=en");
    await visitor.goto("/en/country/singapore/");
    expect((await (await loaded).json()).country.sponsors).toEqual([]);
    await expect(visitor.getByText(label.en, { exact: true })).toHaveCount(0);

    expect(await runDailyJob(agency)).toMatchObject({ expired: 1 });
    await agency.reload();
    await expect(agency.getByRole("cell", { name: "Ended", exact: true })).toBeVisible();
    await agency.goto("/en/agency/buy?country=SG");
    await expect(
      agency.getByRole("radio", { name: /^Featured slot \(no\. 1\) Free/ }),
    ).toBeEnabled();
  });

  for (const context of contexts) await context.close();
});
