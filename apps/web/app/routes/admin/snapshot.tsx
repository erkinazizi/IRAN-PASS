import type {
  AdminSnapshotDetail,
  PublishResponse,
  RebuildStatus,
  UpdateSnapshotRequest,
} from "@iran-pass/shared";
import { type FormEvent, useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useBlocker, useParams } from "react-router";

import { AdminQuery } from "~/components/admin/AdminQuery";
import { EntryCard } from "~/components/admin/EntryCard";
import {
  BUTTON,
  ConfirmDialog,
  ErrorText,
  INPUT,
  Notice,
  PRIMARY_BUTTON,
} from "~/components/admin/ui";
import { formatDate, formatNumber, formatPeriod } from "~/i18n/format";
import { adminRequest, useAdminData } from "~/lib/admin-api";
import {
  ENTRY_FILTERS,
  type EntryFilter,
  hasOneNote,
  matchesEntryFilter,
} from "~/lib/admin-entries";

export default function SnapshotPage() {
  const { id = "" } = useParams();
  const { t } = useTranslation("admin");
  const { result, reload } = useAdminData<AdminSnapshotDetail>(
    `/snapshots/${encodeURIComponent(id)}`,
  );

  return (
    <>
      <p className="mb-4">
        <Link to="/admin/snapshots" className="underline underline-offset-4">
          {t("snapshots.back")}
        </Link>
      </p>
      <AdminQuery result={result} reload={reload}>
        {(detail) => <Review key={detail.snapshot.id} detail={detail} reload={reload} />}
      </AdminQuery>
    </>
  );
}

interface ReviewProps {
  detail: AdminSnapshotDetail;
  reload: () => Promise<void>;
}

function Review({ detail, reload }: ReviewProps) {
  const { t } = useTranslation("admin");
  const { snapshot, base, entries, removed, isOutdated } = detail;
  const isDraft = snapshot.status === "DRAFT";
  const now = new Date();

  const reviewCount = entries.filter(({ needsReview }) => needsReview).length;
  const oneNoteCount = entries.filter(hasOneNote).length;
  const [filter, setFilter] = useState<EntryFilter>(reviewCount > 0 ? "review" : "changed");
  // One entry at a time, so there is never more than one unsaved form to lose.
  const [editingId, setEditingId] = useState<number | null>(null);
  const [isSummaryDirty, setIsSummaryDirty] = useState(false);
  const [rebuild, setRebuild] = useState<RebuildStatus | null>(null);

  const hasUnsaved = isDraft && (editingId !== null || isSummaryDirty);
  useWarnAboutUnsaved(hasUnsaved);

  // The open form stays visible even if a new filter would hide it.
  const visible = entries.filter(
    (entry) => entry.id === editingId || matchesEntryFilter(entry, filter, now),
  );

  return (
    <>
      <h1 className="text-2xl font-bold">
        {t("detail.title", { period: formatPeriod("fa", snapshot.periodJalali) })}
      </h1>
      <p className="mt-2 text-muted">
        {base?.publishedAt
          ? t("detail.base", {
              period: formatPeriod("fa", base.periodJalali),
              date: formatDate("fa", new Date(base.publishedAt)),
            })
          : t("detail.noBase")}
      </p>

      <div className="mt-6 space-y-3">
        {rebuild && <RebuildResult status={rebuild} onRetry={setRebuild} />}
        {!isDraft && !rebuild && <Notice>{t("detail.readOnly")}</Notice>}
        {isOutdated && <Notice>{t("detail.outdated")}</Notice>}
        {isDraft && removed.length > 0 && (
          <Notice>
            {t("detail.removed", { countries: removed.map(({ nameFa }) => nameFa).join("، ") })}
          </Notice>
        )}
        {entries.every(({ sourceB }) => sourceB === null) && (
          <Notice>{t("detail.oneSource")}</Notice>
        )}
        {isDraft && <Notice>{t("detail.sourceWarning")}</Notice>}
        {isDraft && oneNoteCount > 0 && (
          <Notice>
            {t("detail.missingNotes", { formatted: formatNumber("fa", oneNoteCount) })}
          </Notice>
        )}
      </div>

      <div role="group" aria-label={t("detail.filters")} className="mt-8 mb-4 flex flex-wrap gap-2">
        {ENTRY_FILTERS.map((value) => {
          const count = entries.filter((entry) => matchesEntryFilter(entry, value, now)).length;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={`${BUTTON} aria-pressed:bg-ink aria-pressed:text-canvas`}
            >
              {t(`filters.${value}`)} ({formatNumber("fa", count)})
            </button>
          );
        })}
      </div>

      {visible.length === 0 && <p role="status">{t("detail.noMatches")}</p>}
      <div className="space-y-3">
        {visible.map((entry) => (
          <EntryCard
            key={entry.id}
            entry={entry}
            canEdit={isDraft && editingId === null}
            isEditing={isDraft && editingId === entry.id}
            onEdit={() => setEditingId(entry.id)}
            onClose={() => setEditingId(null)}
            onSaved={reload}
          />
        ))}
      </div>

      <Summary detail={detail} reload={reload} onDirtyChange={setIsSummaryDirty} />

      {isDraft && (
        <Publish
          snapshotId={snapshot.id}
          reviewCount={reviewCount}
          canPublish={reviewCount === 0 && !isOutdated && removed.length === 0 && !hasUnsaved}
          hasUnsaved={hasUnsaved}
          onPublished={setRebuild}
          reload={reload}
        />
      )}
    </>
  );
}

/** Asks before leaving the page with unsaved changes, by link or by closing the tab. */
function useWarnAboutUnsaved(hasUnsaved: boolean) {
  const { t } = useTranslation("admin");
  const blocker = useBlocker(hasUnsaved);
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    if (window.confirm(t("detail.leave"))) blocker.proceed();
    else blocker.reset();
  }, [blocker, t]);

  useEffect(() => {
    if (!hasUnsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasUnsaved]);
}

interface SummaryProps extends ReviewProps {
  onDirtyChange: (isDirty: boolean) => void;
}

function Summary({ detail: { snapshot }, reload, onDirtyChange }: SummaryProps) {
  const { t } = useTranslation("admin");
  const id = useId();
  const isDraft = snapshot.status === "DRAFT";
  const [summaryFa, setSummaryFa] = useState(snapshot.summaryFa ?? "");
  const [summaryEn, setSummaryEn] = useState(snapshot.summaryEn ?? "");
  const [isBusy, setIsBusy] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [error, setError] = useState<unknown>(null);

  function change(update: () => void) {
    update();
    setIsSaved(false);
    onDirtyChange(true);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setIsBusy(true);
    setError(null);
    const values: UpdateSnapshotRequest = { summaryFa, summaryEn };
    try {
      await adminRequest("PATCH", `/snapshots/${snapshot.id}`, values);
      setIsSaved(true);
      onDirtyChange(false);
      await reload();
    } catch (problem) {
      setError(problem);
    }
    setIsBusy(false);
  }

  return (
    <form onSubmit={(event) => void save(event)} className="mt-12">
      <h2 className="mb-4 text-xl font-bold">{t("summary.title")}</h2>
      {/* Not editable while saving: text typed then would wrongly count as saved. */}
      <fieldset disabled={!isDraft || isBusy} className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-fa`}>{t("summary.fa")}</label>
          <textarea
            id={`${id}-fa`}
            rows={4}
            maxLength={5000}
            value={summaryFa}
            onChange={(event) => change(() => setSummaryFa(event.target.value))}
            className={INPUT}
          />
        </div>
        <div>
          <label htmlFor={`${id}-en`}>{t("summary.en")}</label>
          <textarea
            id={`${id}-en`}
            rows={4}
            maxLength={5000}
            lang="en"
            dir="ltr"
            value={summaryEn}
            onChange={(event) => change(() => setSummaryEn(event.target.value))}
            className={INPUT}
          />
          {isDraft && !summaryEn.trim() && (
            <p className="text-sm text-accent">{t("summary.missingEn")}</p>
          )}
        </div>
        {isDraft && (
          <div>
            <button type="submit" className={BUTTON}>
              {isBusy ? t("saving") : t("save")}
            </button>
          </div>
        )}
      </fieldset>
      {isSaved && (
        <p role="status" className="mt-3">
          {t("summary.saved")}
        </p>
      )}
      <ErrorText error={error} />
    </form>
  );
}

interface PublishProps {
  snapshotId: number;
  reviewCount: number;
  canPublish: boolean;
  hasUnsaved: boolean;
  onPublished: (rebuild: RebuildStatus) => void;
  reload: () => Promise<void>;
}

function Publish(props: PublishProps) {
  const { snapshotId, reviewCount, canPublish, hasUnsaved, onPublished, reload } = props;
  const { t } = useTranslation("admin");
  const [asking, setAsking] = useState<"publish" | "discard" | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  function ask(action: "publish" | "discard" | null) {
    setError(null);
    setAsking(action);
  }

  async function run(action: "publish" | "discard") {
    setIsBusy(true);
    setError(null);
    try {
      if (action === "publish") {
        const path = `/snapshots/${snapshotId}/publish`;
        onPublished((await adminRequest<PublishResponse>("POST", path)).rebuild);
      } else {
        await adminRequest("POST", `/snapshots/${snapshotId}/discard`);
      }
      // Removes this section, because the snapshot is no longer a draft.
      await reload();
    } catch (problem) {
      setError(problem);
    }
    setIsBusy(false);
  }

  return (
    <section className="mt-12 border-t border-line/40 pt-8">
      <h2 className="mb-4 text-xl font-bold">{t("publish.title")}</h2>
      {reviewCount > 0 && (
        <p className="mb-4">
          {t("publish.blocked", { formatted: formatNumber("fa", reviewCount) })}
        </p>
      )}
      {hasUnsaved && <p className="mb-4">{t("publish.unsaved")}</p>}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={!canPublish}
          onClick={() => ask("publish")}
          className={PRIMARY_BUTTON}
        >
          {t("publish.button")}
        </button>
        <button type="button" onClick={() => ask("discard")} className={BUTTON}>
          {t("publish.discard")}
        </button>
      </div>
      {asking && (
        <ConfirmDialog
          message={asking === "publish" ? t("publish.confirm") : t("publish.discardConfirm")}
          confirmLabel={
            asking === "publish" ? t("publish.confirmButton") : t("publish.discardButton")
          }
          isBusy={isBusy}
          error={error}
          onConfirm={() => void run(asking)}
          onCancel={() => ask(null)}
        />
      )}
    </section>
  );
}

interface RebuildResultProps {
  status: RebuildStatus;
  onRetry: (status: RebuildStatus) => void;
}

/** The snapshot is already live here. Only the prerendered pages may still be out of date. */
function RebuildResult({ status, onRetry }: RebuildResultProps) {
  const { t } = useTranslation("admin");
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function retry() {
    setIsBusy(true);
    setError(null);
    try {
      onRetry((await adminRequest<{ rebuild: RebuildStatus }>("POST", "/rebuild")).rebuild);
    } catch (problem) {
      setError(problem);
    }
    setIsBusy(false);
  }

  return (
    <div role="status">
      <Notice>{t(`rebuild.${status}`)}</Notice>
      {status === "failed" && (
        <button
          type="button"
          disabled={isBusy}
          onClick={() => void retry()}
          className={`${BUTTON} mt-3`}
        >
          {t("rebuild.retry")}
        </button>
      )}
      <ErrorText error={error} />
    </div>
  );
}
