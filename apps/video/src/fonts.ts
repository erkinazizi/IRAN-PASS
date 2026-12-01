import interLatin from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2";
import interLatinExt from "@fontsource-variable/inter/files/inter-latin-ext-wght-normal.woff2";
import vazirmatnArabic from "@fontsource-variable/vazirmatn/files/vazirmatn-arabic-wght-normal.woff2";
import vazirmatnLatin from "@fontsource-variable/vazirmatn/files/vazirmatn-latin-wght-normal.woff2";
import type { Locale } from "@iran-pass/shared";
import { loadFont } from "@remotion/fonts";

// The website's own self-hosted fonts. Each file only has some letters, so the browser looks for a
// letter in each family in order. Rendering waits for them, and fails if one does not load.
const FILES = [
  ["Vazirmatn Arabic", vazirmatnArabic],
  ["Vazirmatn Latin", vazirmatnLatin],
  ["Inter Latin", interLatin],
  ["Inter Latin Extended", interLatinExt],
] as const;

for (const [family, url] of FILES) {
  void loadFont({ family, url, format: "woff2", weight: "100 900" });
}

export const FONT_FAMILY: Record<Locale, string> = {
  fa: '"Vazirmatn Arabic", "Vazirmatn Latin", sans-serif',
  en: '"Inter Latin", "Inter Latin Extended", sans-serif',
};
