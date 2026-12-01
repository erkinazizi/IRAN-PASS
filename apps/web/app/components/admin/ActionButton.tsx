import { useState } from "react";

import { adminRequest } from "~/lib/admin-api";

import { BUTTON, ConfirmDialog } from "./ui";

interface ActionButtonProps {
  label: string;
  /** Says what it is about, for screen readers. */
  subject: string;
  /** What happens, in words. */
  message: string;
  path: string;
  body?: object;
  onDone: () => Promise<void>;
}

/** A change that needs a confirmation. */
export function ActionButton(props: ActionButtonProps) {
  const { label, subject, message, path, body, onDone } = props;
  const [isOpen, setIsOpen] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function run() {
    setIsBusy(true);
    setError(null);
    try {
      await adminRequest("POST", path, body);
      setIsOpen(false);
      await onDone();
    } catch (problem) {
      setError(problem);
    }
    setIsBusy(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setIsOpen(true);
        }}
        className={BUTTON}
      >
        {label}
        <span className="sr-only">: {subject}</span>
      </button>
      {isOpen && (
        <ConfirmDialog
          message={message}
          confirmLabel={label}
          isBusy={isBusy}
          error={error}
          onConfirm={() => void run()}
          onCancel={() => setIsOpen(false)}
        />
      )}
    </>
  );
}
