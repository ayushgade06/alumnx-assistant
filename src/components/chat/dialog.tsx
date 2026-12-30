"use client";

import { useEffect, useRef } from "react";
import { Icon } from "./icons";

/** The browser's own dialog: it keeps the focus inside and closes with Escape. Render it only while open. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="dialog-title"
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      className="max-h-[85dvh] w-[min(27rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl bg-white text-wa-ink shadow-xl">
      <div className="p-5">
        <div className="mb-3 flex items-center justify-between gap-4">
          <h2 id="dialog-title" className="text-lg font-semibold">{title}</h2>
          <button onClick={() => ref.current?.close()} aria-label="Close"
            className="-mr-2 grid size-10 place-items-center rounded-full text-wa-muted hover:bg-wa-field">
            <Icon name="close" className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
