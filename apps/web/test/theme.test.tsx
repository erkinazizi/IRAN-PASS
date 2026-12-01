// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ThemeToggle } from "~/components/ui/theme-toggle";
import { getI18n } from "~/i18n/i18n";
import { THEME_SCRIPT } from "~/lib/theme";

const html = document.documentElement;
const runThemeScript = () => new Function(THEME_SCRIPT)();

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
  delete html.dataset.theme;
});

function open() {
  render(
    <I18nextProvider i18n={getI18n("en")}>
      <ThemeToggle />
    </I18nextProvider>,
  );
}

describe("theme", () => {
  it("is dark until changed, and the choice survives a reload", async () => {
    runThemeScript();
    expect(html.dataset.theme).toBeUndefined();

    open();
    await userEvent.click(screen.getByRole("button", { name: "Switch to light theme" }));
    expect(html.dataset.theme).toBe("light");

    delete html.dataset.theme;
    runThemeScript();
    expect(html.dataset.theme).toBe("light");

    await userEvent.click(screen.getByRole("button", { name: "Switch to dark theme" }));
    delete html.dataset.theme;
    runThemeScript();
    expect(html.dataset.theme).toBeUndefined();
  });

  it("still switches when storage is blocked", async () => {
    const blocked = () => {
      throw new DOMException("Blocked", "SecurityError");
    };
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);
    expect(runThemeScript).not.toThrow();

    open();
    await userEvent.click(screen.getByRole("button", { name: "Switch to light theme" }));
    expect(html.dataset.theme).toBe("light");
  });
});
