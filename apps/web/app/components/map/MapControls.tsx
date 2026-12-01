import { useTranslation } from "react-i18next";

const BUTTON =
  "flex size-11 cursor-pointer items-center justify-center rounded-full border border-slate-600 bg-slate-900/90 hover:bg-slate-800";

interface MapControlsProps {
  onZoom: (direction: "in" | "out") => void;
  /** Globe only. Anything that moves on its own needs a way to stop it. */
  rotation?: { active: boolean; onToggle: () => void };
}

export function MapControls({ onZoom, rotation }: MapControlsProps) {
  const { t } = useTranslation();

  return (
    <div className="absolute end-2 top-2 flex flex-col gap-2">
      <button
        type="button"
        aria-label={t("map.zoomIn")}
        onClick={() => onZoom("in")}
        className={BUTTON}
      >
        <Icon d="M8 2v12M2 8h12" />
      </button>
      <button
        type="button"
        aria-label={t("map.zoomOut")}
        onClick={() => onZoom("out")}
        className={BUTTON}
      >
        <Icon d="M2 8h12" />
      </button>
      {rotation && (
        <button
          type="button"
          aria-label={rotation.active ? t("map.stopRotation") : t("map.startRotation")}
          onClick={rotation.onToggle}
          className={BUTTON}
        >
          <Icon d={rotation.active ? "M5 3v10M11 3v10" : "M4 3l9 5-9 5z"} />
        </button>
      )}
    </div>
  );
}

function Icon({ d }: { d: string }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" width={16} height={16}>
      <path d={d} fill="none" stroke="currentColor" strokeWidth={2} />
    </svg>
  );
}
