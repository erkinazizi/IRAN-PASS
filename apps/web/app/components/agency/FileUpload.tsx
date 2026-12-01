import { type ChangeEvent, useId, useRef, useState } from "react";

import { BUTTON } from "~/components/admin/ui";
import { useAgencyText } from "~/i18n/agency-text";
import { agencyRequest } from "~/lib/agency-api";
import { API_URL } from "~/lib/api";
import { ApiError } from "~/lib/private-api";

import { AgencyError } from "./ui";

interface FileUploadProps {
  label: string;
  /** Where the API takes the file. */
  path: string;
  types: readonly string[];
  maxBytes: number;
  currentUrl: string | null;
  note?: string;
  /** Asks before uploading. The agency can still say no. */
  confirmText?: string | undefined;
  onUploaded: () => Promise<void>;
}

/** Uploads a file as soon as it is chosen. */
export function FileUpload(props: FileUploadProps) {
  const { label, path, types, maxBytes, currentUrl, note, confirmText, onUploaded } = props;
  const { t } = useAgencyText();
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [isDone, setIsDone] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Choosing the same file again must also work.
    event.target.value = "";
    if (!file) return;
    setIsDone(false);
    setError(null);
    if (!types.includes(file.type) || file.size > maxBytes) {
      setError(new ApiError(400, "FILE_INVALID"));
      return;
    }
    if (confirmText && !window.confirm(confirmText)) return;

    setIsBusy(true);
    try {
      await agencyRequest("POST", path, file);
      setIsDone(true);
      await onUploaded();
    } catch (problem) {
      setError(problem);
    }
    setIsBusy(false);
  }

  return (
    <div>
      <label htmlFor={id}>{label}</label>
      {note && <p className="text-sm text-muted">{note}</p>}
      <p className="mt-1 text-sm">
        {currentUrl ? (
          <a
            href={API_URL + currentUrl}
            target="_blank"
            rel="noopener"
            className="underline underline-offset-4"
          >
            {t("files.view")}
          </a>
        ) : (
          t("files.none")
        )}
      </p>
      {/* The browser's own button would be in the browser's language. */}
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept={types.join()}
        disabled={isBusy}
        onChange={(event) => void upload(event)}
        className="sr-only"
        tabIndex={-1}
      />
      <button
        type="button"
        disabled={isBusy}
        onClick={() => inputRef.current?.click()}
        className={`${BUTTON} mt-2`}
      >
        {isBusy ? t("files.uploading") : t("files.upload")}
        <span className="sr-only">: {label}</span>
      </button>
      {isDone && (
        <p role="status" className="mt-2 text-sm">
          {t("files.uploaded")}
        </p>
      )}
      <AgencyError error={error} />
    </div>
  );
}
