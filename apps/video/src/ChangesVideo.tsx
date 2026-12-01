import { type Locale, LOCALE_DIRECTION, type VisaState } from "@iran-pass/shared";
import type { CSSProperties, ReactNode } from "react";
import {
  AbsoluteFill,
  Easing,
  Img,
  Interactive,
  interpolate,
  Sequence,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

import { formatNumber, formatPeriod } from "~/i18n/format";
import { categoryOf } from "~/lib/categories";
import { CATEGORY_VISUALS } from "~/lib/category-visuals";
import { hasFlag } from "~/lib/flags";

import { paginate, SECONDS, type VideoItem, type VideoProps } from "./data";
import { FONT_FAMILY } from "./fonts";
import { describeStatus, describeStay, getText, getVideoText } from "./text";

/** The website's dark theme (apps/web/app/styles/app.css). Status colors come from the site. */
const THEME = {
  canvas: "#0b1238",
  surface: "#141d50",
  raised: "#222d6b",
  line: "#7581bd",
  ink: "#f1f4ff",
  muted: "#b3bce3",
  accent: "#f0c75e",
};

/** Keeps text away from the edges, which apps cover with their own buttons. */
const SAFE_AREA = { top: 220, bottom: 260, side: 90 };

/** The eight-pointed star from the website. */
const KHATAM =
  "M0-8 2.3-5.7H5.7V-2.3L8 0 5.7 2.3V5.7H2.3L0 8-2.3 5.7H-5.7V2.3L-8 0-5.7-2.3V-5.7H-2.3Z";

const STARS = [
  [150, 260, 1.6],
  [930, 170, 2.2],
  [820, 620, 1.2],
  [110, 890, 1.9],
  [985, 1130, 1.5],
  [210, 1480, 1.3],
  [880, 1650, 2],
  [450, 1800, 1.4],
] as const;

const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);

/** Things arrive from where reading ends, as on the website: left in Persian, right in English. */
const arriveFrom = (lang: Locale) => (LOCALE_DIRECTION[lang] === "rtl" ? -1 : 1);

export function ChangesVideo(props: VideoProps) {
  const { lang, items } = props;
  const { fps } = useVideoConfig();
  const pages = paginate(items);
  const pageFrames = Math.floor((SECONDS.changes * fps) / pages.length);

  return (
    <AbsoluteFill
      lang={lang}
      dir={LOCALE_DIRECTION[lang]}
      style={{
        backgroundColor: THEME.canvas,
        color: THEME.ink,
        fontFamily: FONT_FAMILY[lang],
        lineHeight: 1.4,
      }}
    >
      <Background />
      <Sequence name="Intro" durationInFrames={SECONDS.intro * fps}>
        <Intro {...props} />
      </Sequence>
      {/* One template for any number of changes. */}
      {pages.map((page, index) => (
        <Sequence
          key={page[0]?.iso2}
          name={`Changes ${index + 1}`}
          from={SECONDS.intro * fps + index * pageFrames}
          durationInFrames={pageFrames}
        >
          <ChangesPage lang={lang} period={props.period} items={page} />
        </Sequence>
      ))}
      <Sequence name="Outro" from={(SECONDS.intro + SECONDS.changes) * fps}>
        <Outro {...props} />
      </Sequence>
    </AbsoluteFill>
  );
}

function Star({ size, style }: { size: number; style?: CSSProperties }) {
  return (
    <svg viewBox="-8 -8 16 16" width={size} height={size} style={style}>
      <path d={KHATAM} fill="currentColor" />
    </svg>
  );
}

function Background() {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ color: THEME.muted, opacity: 0.25 }}>
      {STARS.map(([x, y, scale]) => (
        <Star
          key={y}
          size={16 * scale}
          style={{ position: "absolute", left: x, top: y, rotate: `${frame * 0.2 * scale}deg` }}
        />
      ))}
    </AbsoluteFill>
  );
}

/** A whole scene. It fades out at its end, unless it is the last one. */
function Scene({ children, isLast = false }: { children: ReactNode; isLast?: boolean }) {
  const frame = useCurrentFrame();
  const { durationInFrames, fps } = useVideoConfig();
  return (
    <AbsoluteFill
      style={{
        justifyContent: "center",
        padding: `${SAFE_AREA.top}px ${SAFE_AREA.side}px ${SAFE_AREA.bottom}px`,
        opacity: isLast
          ? 1
          : interpolate(frame, [durationInFrames - 0.3 * fps, durationInFrames - 1], [1, 0], CLAMP),
      }}
    >
      {children}
    </AbsoluteFill>
  );
}

/** Moves in as one piece: splitting Persian text into letters would break their shapes. */
function Rise({ delay = 0, name, children, style }: RiseProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <Interactive.Div
      name={name}
      style={{
        ...style,
        opacity: interpolate(frame, [delay * fps, (delay + 0.5) * fps], [0, 1], CLAMP),
        translate: interpolate(frame, [delay * fps, (delay + 0.7) * fps], ["0px 60px", "0px 0px"], {
          ...CLAMP,
          easing: EASE_OUT,
        }),
      }}
    >
      {children}
    </Interactive.Div>
  );
}

interface RiseProps {
  name: string;
  /** In seconds. */
  delay?: number;
  children: ReactNode;
  style?: CSSProperties;
}

function Intro({ lang, period }: VideoProps) {
  const t = getVideoText(lang);
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  return (
    <Scene>
      <div style={{ textAlign: "center" }}>
        <div
          style={{
            color: THEME.accent,
            marginBottom: 60,
            scale: interpolate(frame, [0, 0.8 * fps], [0, 1], { ...CLAMP, easing: EASE_OUT }),
            rotate: interpolate(frame, [0, 1.2 * fps], ["-90deg", "0deg"], {
              ...CLAMP,
              easing: EASE_OUT,
            }),
          }}
        >
          <Star size={220} />
        </div>
        <Rise name="Passport" delay={0.2} style={{ fontSize: 56, color: THEME.muted }}>
          {t("kicker")}
        </Rise>
        <Rise name="Title" delay={0.35} style={{ fontSize: 132, fontWeight: 800 }}>
          {t("title")}
        </Rise>
        <Rise
          name="Period"
          delay={0.55}
          style={{ fontSize: 80, fontWeight: 700, color: THEME.accent }}
        >
          {formatPeriod(lang, period)}
        </Rise>
      </div>
    </Scene>
  );
}

interface ChangesPageProps {
  lang: Locale;
  period: string;
  items: VideoItem[];
}

function ChangesPage({ lang, period, items }: ChangesPageProps) {
  return (
    <Scene>
      <Rise
        name="Period"
        style={{ fontSize: 48, fontWeight: 700, color: THEME.accent, marginBottom: 40 }}
      >
        {formatPeriod(lang, period)}
      </Rise>
      <div style={{ display: "flex", flexDirection: "column", gap: 40 }}>
        {items.map((item, index) => (
          <ChangeCard key={item.iso2} lang={lang} item={item} delay={0.15 + index * 0.2} />
        ))}
      </div>
    </Scene>
  );
}

interface ChangeCardProps {
  lang: Locale;
  item: VideoItem;
  /** In seconds. */
  delay: number;
}

function ChangeCard({ lang, item, delay }: ChangeCardProps) {
  const t = getText(lang);
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const start = delay * fps;

  return (
    <div
      style={{
        backgroundColor: THEME.surface,
        border: `3px solid ${THEME.raised}`,
        borderRadius: 40,
        padding: "32px 40px",
        opacity: interpolate(frame, [start, start + 0.4 * fps], [0, 1], CLAMP),
        translate: interpolate(
          frame,
          [start, start + 0.7 * fps],
          [`${arriveFrom(lang) * 200}px 0px`, "0px 0px"],
          { ...CLAMP, easing: EASE_OUT },
        ),
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 28,
          fontSize: item.name.length > 22 ? 46 : 60,
          fontWeight: 800,
          lineHeight: 1.25,
          marginBottom: 20,
        }}
      >
        {hasFlag(item.iso2) && (
          <Img
            src={staticFile(`flags/${item.iso2}.svg`)}
            style={{ width: 96, height: 64, borderRadius: 10, objectFit: "cover", flexShrink: 0 }}
          />
        )}
        {item.name}
      </div>
      <StateRow lang={lang} label={t("changes.from")} state={item.before} isOld />
      {/* The new status is the news, so it arrives last. */}
      <div
        style={{
          opacity: interpolate(frame, [start + 0.6 * fps, start + 0.9 * fps], [0, 1], CLAMP),
          scale: interpolate(frame, [start + 0.6 * fps, start + 1.1 * fps], [0.85, 1], {
            ...CLAMP,
            easing: EASE_OUT,
          }),
          transformOrigin: LOCALE_DIRECTION[lang] === "rtl" ? "right" : "left",
        }}
      >
        <StateRow lang={lang} label={t("changes.to")} state={item.after} />
      </div>
    </div>
  );
}

interface StateRowProps {
  lang: Locale;
  label: string;
  state: VisaState | null;
  isOld?: boolean;
}

/** The color always comes with its icon and text. */
function StateRow({ lang, label, state, isOld = false }: StateRowProps) {
  const stay = describeStay(lang, state);
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 24,
        padding: "8px 0",
        fontSize: 44,
        color: isOld ? THEME.muted : THEME.ink,
        fontWeight: isOld ? 400 : 700,
      }}
    >
      <span style={{ width: 150, flexShrink: 0, fontWeight: 400, color: THEME.muted }}>
        {label}
      </span>
      {state && <StatusIcon state={state} />}
      <span style={{ lineHeight: 1.25 }}>
        {describeStatus(lang, state)}
        {stay && (
          <>
            {" "}
            <span style={{ fontWeight: 400, whiteSpace: "nowrap" }}>({stay})</span>
          </>
        )}
      </span>
    </div>
  );
}

function StatusIcon({ state }: { state: VisaState }) {
  const { color, icon, ink } = CATEGORY_VISUALS[categoryOf(state)];
  return (
    <svg
      viewBox="-4 -4 24 24"
      width={64}
      height={64}
      style={{
        flexShrink: 0,
        borderRadius: "50%",
        backgroundColor: color,
        // Entry not allowed is nearly as dark as the card.
        boxShadow: `0 0 0 3px ${THEME.line}`,
      }}
    >
      <path
        d={icon}
        fill="none"
        stroke={ink === "dark" ? THEME.canvas : THEME.ink}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Outro({ lang, moreCount, siteHost }: VideoProps) {
  const t = getVideoText(lang);
  const tSite = getText(lang);
  return (
    <Scene isLast>
      <div style={{ textAlign: "center" }}>
        {moreCount > 0 && (
          <Rise name="More changes" style={{ fontSize: 56, fontWeight: 700, marginBottom: 70 }}>
            {t("more", { count: moreCount, formatted: formatNumber(lang, moreCount) })}
          </Rise>
        )}
        <Rise name="Site name" delay={0.1} style={{ color: THEME.accent }}>
          <Star size={130} />
          <div style={{ fontSize: 100, fontWeight: 800 }}>{tSite("site.name")}</div>
        </Rise>
        <Rise name="Invitation" delay={0.25} style={{ fontSize: 56, marginTop: 30 }}>
          {t("seeAll")}
        </Rise>
        {siteHost && (
          <Rise name="Address" delay={0.35} style={{ fontSize: 60, fontWeight: 700 }}>
            <bdi dir="ltr">{siteHost}</bdi>
          </Rise>
        )}
        <Rise
          name="Disclaimer"
          delay={0.45}
          style={{ fontSize: 44, color: THEME.muted, marginTop: 90 }}
        >
          {t("disclaimer")}
        </Rise>
      </div>
    </Scene>
  );
}
