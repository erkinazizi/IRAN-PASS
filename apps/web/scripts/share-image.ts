import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import { type Locale, LOCALE_DIRECTION, type VisaExportCountry } from "@iran-pass/shared";
import { createCanvas, GlobalFonts, loadImage, Path2D, type SKRSContext2D } from "@napi-rs/canvas";

import { getI18n } from "../app/i18n/i18n";
import { categoryOf } from "../app/lib/categories";
import { CATEGORY_VISUALS, PATTERN_INK, PATTERN_SIZE } from "../app/lib/category-visuals";
import { SHARE_IMAGE_SIZE } from "../app/lib/site-paths";

const { width: WIDTH, height: HEIGHT } = SHARE_IMAGE_SIZE;
const MARGIN = 80;
const STRIPE = 36;
const PATTERN_SCALE = 3;
// The dark theme in styles/app.css.
const COLORS = { canvas: "#0b1238", ink: "#f1f4ff", muted: "#b3bce3", accent: "#f0c75e" };
const STAR =
  "M0-8 2.3-5.7H5.7V-2.3L8 0 5.7 2.3V5.7H2.3L0 8-2.3 5.7H-5.7V2.3L-8 0-5.7-2.3V-5.7H-2.3Z";

const require = createRequire(import.meta.url);
const FONT_FILES = {
  "Share Persian": "vazirmatn/files/vazirmatn-arabic-wght-normal.woff2",
  "Share Persian Latin": "vazirmatn/files/vazirmatn-latin-wght-normal.woff2",
  "Share Latin": "inter/files/inter-latin-wght-normal.woff2",
  "Share Latin Extended": "inter/files/inter-latin-ext-wght-normal.woff2",
};
for (const [family, file] of Object.entries(FONT_FILES)) {
  const font = readFileSync(require.resolve(`@fontsource-variable/${file}`));
  // Without the right font, Persian text could turn into empty boxes.
  if (!GlobalFonts.register(font, family)) throw new Error(`Could not load the font ${file}`);
}
const FONT_FAMILY: Record<Locale, string> = {
  fa: '"Share Persian", "Share Persian Latin"',
  en: '"Share Latin", "Share Latin Extended"',
};

const flagDirectory = path.resolve(import.meta.dirname, "../public/flags");
/** See PlaceFlag: the available flag belongs to one side of the dispute. */
const WITHOUT_FLAG = new Set(["EH"]);

type Text = Pick<VisaExportCountry, "nameFa" | "nameEn">;

function createImage(locale: Locale) {
  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext("2d");
  const rtl = LOCALE_DIRECTION[locale] === "rtl";
  ctx.fillStyle = COLORS.canvas;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.direction = LOCALE_DIRECTION[locale];
  ctx.textAlign = "start";
  return { canvas, ctx, rtl, start: rtl ? WIDTH - MARGIN : MARGIN };
}

function drawStar(ctx: SKRSContext2D, x: number, y: number, radius: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(radius / 8, radius / 8);
  ctx.fillStyle = color;
  ctx.fill(new Path2D(STAR));
  ctx.restore();
}

/** Breaks text into lines, and shrinks it until it fits. Returns the y below the last line. */
function drawText(
  ctx: SKRSContext2D,
  locale: Locale,
  text: string,
  options: { x: number; y: number; size: number; weight: number; color: string; maxLines: number },
): number {
  const maxWidth = WIDTH - 2 * MARGIN;
  for (let size = options.size; size >= 24; size -= 4) {
    ctx.font = `${options.weight} ${size}px ${FONT_FAMILY[locale]}`;
    const lines: string[] = [];
    for (const word of text.split(" ")) {
      const last = lines.at(-1);
      const extended = last === undefined ? word : `${last} ${word}`;
      if (last !== undefined && ctx.measureText(extended).width <= maxWidth) {
        lines[lines.length - 1] = extended;
      } else {
        lines.push(word);
      }
    }
    const fits = lines.every((line) => ctx.measureText(line).width <= maxWidth);
    if (!fits || lines.length > options.maxLines) continue;

    const lineHeight = size * 1.35;
    ctx.fillStyle = options.color;
    ctx.textBaseline = "top";
    lines.forEach((line, index) => ctx.fillText(line, options.x, options.y + index * lineHeight));
    return options.y + lines.length * lineHeight;
  }
  throw new Error(`Text does not fit in the share image: ${text}`);
}

function drawFooter(ctx: SKRSContext2D, locale: Locale, start: number, rtl: boolean) {
  const y = HEIGHT - 72;
  drawStar(ctx, rtl ? start - 18 : start + 18, y + 18, 18, COLORS.accent);
  ctx.font = `700 34px ${FONT_FAMILY[locale]}`;
  ctx.fillStyle = COLORS.ink;
  ctx.textBaseline = "top";
  ctx.fillText(getI18n(locale).t("site.name"), rtl ? start - 52 : start + 52, y);
}

export async function drawCountryImage(
  locale: Locale,
  country: Text & Pick<VisaExportCountry, "iso2" | "status" | "maxStayDays" | "verifiedAt">,
): Promise<Buffer> {
  const { t } = getI18n(locale);
  const { canvas, ctx, rtl, start } = createImage(locale);
  const { color, pattern, ink } = CATEGORY_VISUALS[categoryOf(country)];

  // A stripe in the status's map color and pattern, along the start of the line
  const tile = createCanvas(PATTERN_SIZE * PATTERN_SCALE, PATTERN_SIZE * PATTERN_SCALE);
  const tileContext = tile.getContext("2d");
  tileContext.fillStyle = color;
  tileContext.fillRect(0, 0, tile.width, tile.height);
  if (pattern) {
    tileContext.scale(PATTERN_SCALE, PATTERN_SCALE);
    tileContext.strokeStyle = PATTERN_INK[ink];
    tileContext.lineWidth = 1.5;
    tileContext.stroke(new Path2D(pattern));
  }
  const fill = ctx.createPattern(tile, "repeat");
  if (!fill) throw new Error("Could not create the status pattern");
  ctx.fillStyle = fill;
  ctx.fillRect(rtl ? WIDTH - STRIPE : 0, 0, STRIPE, HEIGHT);

  let y = 56;
  const hasFlag = !WITHOUT_FLAG.has(country.iso2);
  if (hasFlag) {
    const flag = await loadImage(readFileSync(path.join(flagDirectory, `${country.iso2}.svg`)));
    ctx.drawImage(flag, rtl ? start - 144 : start, y, 144, 96);
  }
  // An image can be shared without its page, so it must say whose passport this is about.
  const flagSpace = hasFlag ? 176 : 0;
  ctx.font = `600 38px ${FONT_FAMILY[locale]}`;
  ctx.fillStyle = COLORS.muted;
  ctx.textBaseline = "middle";
  ctx.fillText(t("country.withPassport"), rtl ? start - flagSpace : start + flagSpace, y + 48);
  y += 112;
  y = drawText(ctx, locale, locale === "fa" ? country.nameFa : country.nameEn, {
    x: start,
    y,
    size: 76,
    weight: 800,
    color: COLORS.ink,
    maxLines: 2,
  });
  y = drawText(ctx, locale, t(`status.${country.status}`), {
    x: start,
    y: y + 8,
    size: 52,
    weight: 700,
    color: COLORS.accent,
    maxLines: 1,
  });
  if (!country.verifiedAt) {
    drawText(ctx, locale, t("country.unverifiedShort"), {
      x: start,
      y: y + 12,
      size: 30,
      weight: 500,
      color: COLORS.muted,
      maxLines: 1,
    });
  }
  drawFooter(ctx, locale, start, rtl);
  return canvas.encode("png");
}

export async function drawSiteImage(locale: Locale): Promise<Buffer> {
  const { t } = getI18n(locale);
  const { canvas, ctx, rtl, start } = createImage(locale);
  drawStar(ctx, rtl ? 190 : WIDTH - 190, HEIGHT - 170, 130, COLORS.accent);
  drawText(ctx, locale, t("home.title"), {
    x: start,
    y: 110,
    size: 80,
    weight: 800,
    color: COLORS.ink,
    maxLines: 3,
  });
  drawFooter(ctx, locale, start, rtl);
  return canvas.encode("png");
}
