import { useTranslation } from "react-i18next";

export function LoadingMessage() {
  const { t } = useTranslation();
  return (
    <p role="status" className="py-24 text-center text-slate-300">
      {t("data.loading")}
    </p>
  );
}

export function LoadError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <div role="alert" className="py-24 text-center">
      <p>{t("data.error")}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 min-h-11 cursor-pointer rounded-full border border-slate-600 px-6 hover:bg-slate-800"
      >
        {t("data.retry")}
      </button>
    </div>
  );
}
