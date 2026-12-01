import type { AdminSnapshot, RebuildStatus } from "@iran-pass/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { AdminQuery } from "~/components/admin/AdminQuery";
import { BUTTON, ErrorText } from "~/components/admin/ui";
import { formatDate, formatPeriod } from "~/i18n/format";
import { adminRequest, useAdminData } from "~/lib/admin-api";

const REBUILD_TEXT = {
  triggered: "rebuild.requested",
  failed: "rebuild.requestFailed",
  "not-configured": "rebuild.requestNotConfigured",
} as const;

export default function Snapshots() {
  const { t } = useTranslation("admin");
  const { result, reload } = useAdminData<AdminSnapshot[]>("/snapshots");

  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">{t("snapshots.title")}</h1>
      <AdminQuery result={result} reload={reload}>
        {(snapshots) =>
          snapshots.length === 0 ? (
            <p>{t("snapshots.empty")}</p>
          ) : (
            <>
              <SnapshotTable snapshots={snapshots} />
              <RebuildButton />
            </>
          )
        }
      </AdminQuery>
    </>
  );
}

function SnapshotTable({ snapshots }: { snapshots: AdminSnapshot[] }) {
  const { t } = useTranslation("admin");
  const headings = [
    t("snapshots.period"),
    t("snapshots.status"),
    t("snapshots.created"),
    t("snapshots.published"),
  ];

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="border-b border-line">
          <tr>
            {headings.map((heading) => (
              <th key={heading} scope="col" className="py-2 pe-4 text-start">
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {snapshots.map((snapshot) => (
            <tr key={snapshot.id} className="border-b border-line/40">
              <th scope="row" className="pe-4 text-start font-normal">
                <Link
                  to={`/admin/snapshots/${snapshot.id}`}
                  className="flex min-h-11 items-center underline underline-offset-4"
                >
                  {formatPeriod("fa", snapshot.periodJalali)}
                </Link>
              </th>
              <td className="pe-4">
                {snapshot.status === "ARCHIVED" && !snapshot.publishedAt
                  ? t("snapshotStatus.DISCARDED")
                  : t(`snapshotStatus.${snapshot.status}`)}
              </td>
              <td className="pe-4">{formatDate("fa", new Date(snapshot.createdAt))}</td>
              <td>{snapshot.publishedAt && formatDate("fa", new Date(snapshot.publishedAt))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RebuildButton() {
  const { t } = useTranslation("admin");
  const [isBusy, setIsBusy] = useState(false);
  const [status, setStatus] = useState<RebuildStatus | null>(null);
  const [error, setError] = useState<unknown>(null);

  async function rebuild() {
    setIsBusy(true);
    setStatus(null);
    setError(null);
    try {
      setStatus((await adminRequest<{ rebuild: RebuildStatus }>("POST", "/rebuild")).rebuild);
    } catch (problem) {
      setError(problem);
    }
    setIsBusy(false);
  }

  return (
    <div className="mt-8">
      <button type="button" disabled={isBusy} onClick={() => void rebuild()} className={BUTTON}>
        {t("rebuild.button")}
      </button>
      {status && (
        <p role="status" className="mt-3">
          {t(REBUILD_TEXT[status])}
        </p>
      )}
      <ErrorText error={error} />
    </div>
  );
}
