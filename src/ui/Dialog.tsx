import { useEffect, useId, useRef, type ReactNode } from "react";
import { useTourActive } from "@/demo/context";
import { X } from "./icons";

/**
 * The browser's own <dialog>: focus trapping, Escape and focus return come free,
 * with no injected styles for the Content Security Policy to block. During the
 * guided demo it opens without blocking the page, so the demo controls still work.
 */
export function Dialog({
  title,
  intro,
  onClose,
  children,
  width = "32rem",
}: {
  title: string;
  intro?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  width?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const touring = useTourActive();
  const id = useId();
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const d = ref.current!;
    const back = document.activeElement as HTMLElement | null;
    if (!d.open) {
      if (touring) d.show();
      else d.showModal();
    }
    return () => {
      if (d.open) d.close();
      back?.focus?.({ preventScroll: true });
    };
  }, [touring]);

  return (
    <dialog
      ref={ref}
      className={`sheet ${touring ? "fixed inset-0 z-40" : ""}`}
      aria-labelledby={`${id}-t`}
      aria-describedby={intro ? `${id}-d` : undefined}
      style={{ ["--w" as string]: width }}
      onCancel={(e) => {
        e.preventDefault();
        close.current();
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close.current();
      }}
    >
      <div className="px-5 pb-6 pt-5 sm:px-8 sm:pb-8 sm:pt-7">
        <div className="flex items-start justify-between gap-4">
          <h2 id={`${id}-t`} className="display-3 pt-1">
            {title}
          </h2>
          <button
            type="button"
            onClick={() => close.current()}
            aria-label="Close"
            className="-mr-1 grid size-11 shrink-0 place-items-center rounded-full bg-tint text-ink hover:bg-rim sm:-mr-3 sm:-mt-1"
          >
            <X className="size-4.5" />
          </button>
        </div>
        {intro && (
          <p id={`${id}-d`} className="mt-1.5 pr-10 text-soft">
            {intro}
          </p>
        )}
        <div className="mt-5">{children}</div>
      </div>
    </dialog>
  );
}
