import { type AdminEntry, type UpdateEntryRequest, VisaStatus } from "@iran-pass/shared";
import { type FormEvent, type ReactNode, useId, useState } from "react";
import { useTranslation } from "react-i18next";

import { PlaceFlag, PlaceStatus } from "~/components/map/PlaceInfo";
import { formatDate } from "~/i18n/format";
import { adminRequest } from "~/lib/admin-api";
import { ApiError } from "~/lib/private-api";
import { isStale } from "~/lib/admin-entries";
import { formatDays } from "~/lib/country-content";

import { BUTTON, ErrorText, INPUT, PRIMARY_BUTTON } from "./ui";

interface EntryCardProps {
  entry: AdminEntry;
  canEdit: boolean;
  isEditing: boolean;
  onEdit: () => void;
  onClose: () => void;
  /** Loads the saved values. */
  onSaved: () => Promise<void>;
}

export function EntryCard(props: EntryCardProps) {
  const { entry, canEdit, isEditing, onEdit, onClose, onSaved } = props;
  const { t } = useTranslation("admin");
  const now = new Date();

  return (
    <article className="rounded-xl border border-line/50 bg-surface p-4">
      <header className="flex flex-wrap items-center gap-3">
        <PlaceFlag place={entry} />
        <h3 className="font-bold">
          {entry.nameFa}{" "}
          <bdi lang="en" className="font-normal text-muted">
            {entry.nameEn}
          </bdi>
        </h3>
        {entry.needsReview && <Badge>{t("entry.needsReview")}</Badge>}
        {entry.hasConflict && <Badge>{t("entry.conflict")}</Badge>}
        {canEdit && !isEditing && (
          <button type="button" onClick={onEdit} className={`${BUTTON} ms-auto`}>
            {t("edit")}
            <span className="sr-only"> {entry.nameFa}</span>
          </button>
        )}
      </header>

      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        {entry.isChanged && (
          <Row label={t("entry.before")}>
            {entry.before ? <State state={entry.before} /> : t("entry.new")}
          </Row>
        )}
        <Row label={entry.isChanged ? t("entry.after") : t("form.status")}>
          <State state={entry} />
        </Row>
        <Row label={t("entry.sources")}>
          {t("entry.sourceA")}: <bdi lang="en">{entry.sourceA ?? t("entry.missing")}</bdi>
          {" / "}
          {t("entry.sourceB")}: <bdi lang="en">{entry.sourceB ?? t("entry.missing")}</bdi>
        </Row>
        <Row label={t("entry.officialSource")}>
          {entry.sourceUrl ? (
            <a
              href={entry.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              dir="ltr"
              className="break-all underline underline-offset-4"
            >
              {entry.sourceUrl}
            </a>
          ) : (
            t("entry.missing")
          )}{" "}
          (
          {entry.verifiedAt
            ? t("entry.verifiedAt", { date: formatDate("fa", new Date(entry.verifiedAt)) })
            : t("entry.notVerified")}
          {entry.verifiedAt && isStale(entry, now) && `، ${t("entry.stale")}`})
        </Row>
      </dl>

      {!isEditing && <Notes entry={entry} />}
      {isEditing && <EntryForm entry={entry} onClose={onClose} onSaved={onSaved} />}
    </article>
  );
}

function Badge({ children }: { children: string }) {
  return (
    <span className="rounded-full border border-accent px-3 py-1 text-xs text-accent">
      {children}
    </span>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}

function State({ state }: { state: Pick<AdminEntry, "status" | "maxStayDays"> }) {
  const { t } = useTranslation("admin");
  const { t: tSite } = useTranslation();
  return (
    <span className="flex flex-wrap items-center gap-2">
      <PlaceStatus place={state} />(
      {state.maxStayDays === null ? t("entry.noStay") : formatDays(tSite, "fa", state.maxStayDays)})
    </span>
  );
}

function Notes({ entry }: { entry: AdminEntry }) {
  const { t } = useTranslation("admin");
  if (!entry.notesFa && !entry.notesEn) return null;
  return (
    <div className="mt-3 space-y-2 text-sm whitespace-pre-line">
      {entry.notesFa && <p>{entry.notesFa}</p>}
      {entry.notesEn && (
        <p lang="en" dir="ltr">
          {entry.notesEn}
        </p>
      )}
      {!entry.notesEn && <p className="text-accent">{t("entry.missingEn")}</p>}
      {!entry.notesFa && <p className="text-accent">{t("entry.missingFa")}</p>}
    </div>
  );
}

type EntryFormProps = Pick<EntryCardProps, "entry" | "onClose" | "onSaved">;

function EntryForm({ entry, onClose, onSaved }: EntryFormProps) {
  const { t } = useTranslation("admin");
  const { t: tSite } = useTranslation();
  const id = useId();
  const [status, setStatus] = useState<VisaStatus>(entry.status);
  const [maxStay, setMaxStay] = useState(entry.maxStayDays?.toString() ?? "");
  const [notesFa, setNotesFa] = useState(entry.notesFa ?? "");
  const [notesEn, setNotesEn] = useState(entry.notesEn ?? "");
  const [sourceUrl, setSourceUrl] = useState(entry.sourceUrl ?? "");
  // Never checked in advance: every save must say whether these exact values were checked.
  const [verified, setVerified] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);

  /** Changing a value after confirming it means that the new value was not checked. */
  function change(update: () => void) {
    update();
    setVerified(false);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setIsSaving(true);
    setError(null);
    const values: UpdateEntryRequest = {
      status,
      maxStayDays: maxStay === "" ? null : Number(maxStay),
      notesFa,
      notesEn,
      sourceUrl: sourceUrl.trim() || null,
      verified,
    };
    try {
      await adminRequest("PATCH", `/entries/${entry.id}`, values);
      await onSaved();
      onClose();
    } catch (problem) {
      setError(problem);
      setIsSaving(false);
    }
  }

  return (
    <form onSubmit={(event) => void save(event)} className="mt-4 grid gap-4 sm:grid-cols-2">
      <div>
        <label htmlFor={`${id}-status`}>{t("form.status")}</label>
        <select
          id={`${id}-status`}
          value={status}
          onChange={(event) => change(() => setStatus(event.target.value as VisaStatus))}
          className={INPUT}
        >
          {Object.values(VisaStatus).map((value) => (
            <option key={value} value={value}>
              {tSite(`status.${value}`)}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={`${id}-stay`}>{t("form.maxStay")}</label>
        <input
          id={`${id}-stay`}
          type="number"
          min={1}
          max={3660}
          step={1}
          dir="ltr"
          value={maxStay}
          onChange={(event) => change(() => setMaxStay(event.target.value))}
          className={INPUT}
        />
      </div>
      <div>
        <label htmlFor={`${id}-fa`}>{t("form.notesFa")}</label>
        <textarea
          id={`${id}-fa`}
          rows={3}
          maxLength={5000}
          value={notesFa}
          onChange={(event) => change(() => setNotesFa(event.target.value))}
          className={INPUT}
        />
        {notesEn.trim() && !notesFa.trim() && (
          <p className="text-sm text-accent">{t("entry.missingFa")}</p>
        )}
      </div>
      <div>
        <label htmlFor={`${id}-en`}>{t("form.notesEn")}</label>
        <textarea
          id={`${id}-en`}
          rows={3}
          maxLength={5000}
          lang="en"
          dir="ltr"
          value={notesEn}
          onChange={(event) => change(() => setNotesEn(event.target.value))}
          className={INPUT}
        />
        {notesFa.trim() && !notesEn.trim() && (
          <p className="text-sm text-accent">{t("entry.missingEn")}</p>
        )}
      </div>
      <div className="sm:col-span-2">
        <label htmlFor={`${id}-url`}>{t("form.sourceUrl")}</label>
        <input
          id={`${id}-url`}
          type="url"
          dir="ltr"
          maxLength={2000}
          required={verified}
          value={sourceUrl}
          onChange={(event) => change(() => setSourceUrl(event.target.value))}
          className={INPUT}
        />
      </div>
      <label className="flex min-h-11 items-center gap-3 sm:col-span-2">
        <input
          type="checkbox"
          checked={verified}
          onChange={(event) => setVerified(event.target.checked)}
          className="size-5"
        />
        {t("form.verified")}
      </label>
      <div className="flex flex-wrap gap-3 sm:col-span-2">
        <button type="submit" disabled={isSaving} className={PRIMARY_BUTTON}>
          {isSaving ? t("saving") : t("save")}
        </button>
        <button type="button" disabled={isSaving} onClick={onClose} className={BUTTON}>
          {t("cancel")}
        </button>
      </div>
      <div className="sm:col-span-2">
        {error instanceof ApiError && error.status === 400 ? (
          <p role="alert" className="font-bold text-accent">
            {t("form.invalid")}
          </p>
        ) : (
          <ErrorText error={error} />
        )}
      </div>
    </form>
  );
}
