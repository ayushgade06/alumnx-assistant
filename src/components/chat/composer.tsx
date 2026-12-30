"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "./icons";

const MAX_LENGTH = 2000;

export function Composer({ busy, onSend }: { busy: boolean; onSend: (text: string) => void }) {
  const [text, setText] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);

  // Grows with the text, up to 5 lines.
  useEffect(() => {
    const el = field.current!;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [text]);

  function send() {
    if (busy || !text.trim()) return;
    onSend(text.trim());
    setText("");
    field.current?.focus();
  }

  return (
    <form className="flex items-end gap-2 bg-wa-field px-2 py-2 md:px-4" onSubmit={(e) => { e.preventDefault(); send(); }}>
      <div className="flex min-w-0 flex-1 items-end rounded-3xl bg-white pl-4">
        <textarea ref={field} rows={1} value={text} maxLength={MAX_LENGTH} placeholder="Type a message" aria-label="Type a message"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
          className="max-h-32 min-w-0 flex-1 resize-none bg-transparent py-3 pr-3 text-base leading-[1.3] outline-none placeholder:text-wa-muted" />
      </div>
      <button type="submit" disabled={busy || !text.trim()} aria-label="Send"
        className="grid size-12 shrink-0 place-items-center rounded-full bg-wa-header text-white disabled:opacity-50">
        <Icon name="send" />
      </button>
    </form>
  );
}
