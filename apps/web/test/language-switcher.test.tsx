// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, expect, it } from "vitest";

import { LanguageSwitcher } from "~/components/ui/language-switcher";
import { getI18n } from "~/i18n/i18n";
import { useLocale } from "~/i18n/use-locale";

function LocalizedPage({ children }: { children: ReactNode }) {
  return <I18nextProvider i18n={getI18n(useLocale())}>{children}</I18nextProvider>;
}

afterEach(cleanup);

it("uses a page's own address in each language when they differ", () => {
  const paths = { fa: "/fa/changes/1405-09/", en: "/en/changes/2026-12/" };
  const element = (
    <LocalizedPage>
      <LanguageSwitcher paths={paths} />
    </LocalizedPage>
  );
  const router = createMemoryRouter([{ path: "*", element }], {
    initialEntries: [paths.fa],
  });
  render(<RouterProvider router={router} />);
  expect(screen.getByRole("link", { name: "English" }).getAttribute("href")).toBe(paths.en);
});

it("keeps the page, query and hash, updates the text and remembers the choice", async () => {
  const router = createMemoryRouter(
    [
      {
        path: "*",
        element: (
          <LocalizedPage>
            <LanguageSwitcher />
          </LocalizedPage>
        ),
      },
    ],
    { initialEntries: ["/fa/country/georgia?view=list#visa"] },
  );
  render(<RouterProvider router={router} />);

  expect(screen.getByRole("navigation", { name: "انتخاب زبان" })).toBeTruthy();
  expect(screen.getByRole("link", { current: true }).textContent).toBe("فارسی");

  await userEvent.click(screen.getByRole("link", { name: "English" }));

  const { pathname, search, hash } = router.state.location;
  expect(pathname + search + hash).toBe("/en/country/georgia?view=list#visa");
  expect(screen.getByRole("navigation", { name: "Choose language" })).toBeTruthy();
  expect(screen.getByRole("link", { current: true }).textContent).toBe("English");
  expect(document.cookie).toContain("locale=en");
});
