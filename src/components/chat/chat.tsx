"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai/ui";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { deleteChatAction, deleteResumeAction } from "@/app/(chat)/actions";
import { jobsOf } from "@/lib/jobs/job";
import type { ChatMessage } from "@/lib/ai/tools";
import { formatDay, formatInr } from "@/lib/format";
import type { UsageRow } from "@/lib/usage";
import { Composer } from "./composer";
import { Dialog } from "./dialog";
import { Avatar, Icon } from "./icons";
import { AssistantMessage, sourcesOf, textOf, Typing, UserMessage } from "./message";
import { ConversationCost, costOf, MessageInfo } from "./usage-dialogs";

const SUGGESTIONS = [
  "What programs do you offer?",
  "What is the fee for the AI FDE Accelerator?",
  "What is a Forward Deployed Engineer?",
];
const RESUME_TEXT = "Match my resume to jobs";
const NOTICE_SEEN = "alumnx_resume_notice";
/** The question type and mood are checked just after a reply, so the cost is read again then. */
const LATE_USAGE_MS = 6000;
/** A reply may still be on its way if the page was reloaded this soon after a question. */
const STILL_REPLYING_MS = 60_000;

const transport = new DefaultChatTransport<ChatMessage>({
  api: "/api/chat",
  // Only the new message is sent. The server reads the history from its own database.
  prepareSendMessagesRequest: ({ id, messages }) => {
    const message = messages.findLast((m) => m.role === "user")!;
    const resume = message.parts.find((p) => p.type === "data-resume");
    return {
      body: { conversationId: id, message: { id: message.id, text: textOf(message), resumeId: resume?.data.resumeId } },
    };
  },
});

export function Chat({ id, initialMessages, initialUsage, rate }: {
  id: string; initialMessages: ChatMessage[]; initialUsage: UsageRow[]; rate: number;
}) {
  const router = useRouter();
  const [usage, setUsage] = useState(initialUsage);
  const [step, setStep] = useState("");
  const [uploading, setUploading] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [open, setOpen] = useState<{ info: string } | "cost" | "delete" | "resume-notice" | "resume-delete" | null>(null);

  const loadUsage = useCallback(async () => {
    const response = await fetch(`/api/usage?conversationId=${id}`).catch(() => null);
    if (response?.ok) setUsage(await response.json());
  }, [id]);

  const { messages, sendMessage, setMessages, regenerate, status, error } = useChat<ChatMessage>({
    id,
    messages: initialMessages,
    transport,
    generateId: () => crypto.randomUUID(),
    onData: (part) => part.type === "data-status" && setStep(part.data.text),
    onFinish: ({ message, isError }) => {
      if (isError) return;
      setAnnouncement(textOf(message));
      loadUsage();
      setTimeout(loadUsage, LATE_USAGE_MS);
      router.refresh(); // updates the chat list
    },
  });

  const last = messages.at(-1);
  const busy = status === "submitted" || status === "streaming";
  const unanswered = !busy && last?.role === "user";
  const [replyOnItsWay, setReplyOnItsWay] = useState(
    () => last?.role === "user" && Date.now() - Date.parse(last.metadata?.createdAt ?? "") < STILL_REPLYING_MS,
  );

  // After a reload in the middle of a reply, look for the saved reply until it arrives.
  useEffect(() => {
    if (!replyOnItsWay) return;
    const poll = setInterval(() => router.refresh(), 3000);
    const stop = setTimeout(() => setReplyOnItsWay(false), STILL_REPLYING_MS);
    return () => { clearInterval(poll); clearTimeout(stop); };
  }, [replyOnItsWay, router]);
  useEffect(() => {
    if (!replyOnItsWay || initialMessages.at(-1)?.role !== "assistant") return;
    setMessages(initialMessages);
    setUsage(initialUsage);
    setReplyOnItsWay(false);
  }, [replyOnItsWay, initialMessages, initialUsage, setMessages]);

  // Follows new text, unless the user has scrolled up to read.
  const scroller = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const lastTop = useRef(0);
  const [awayFromEnd, setAwayFromEnd] = useState(false);
  const toEnd = () => scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  useEffect(() => {
    if (!following.current) return;
    // A list of jobs is read from its top, so it opens there and not at its end.
    const jobs = scroller.current?.querySelector<HTMLElement>("[data-new-jobs]");
    if (jobs) scroller.current!.scrollTop = jobs.offsetTop - 12;
    else toEnd();
  }, [messages, status, step, error, uploading, uploadError]);

  function send(text: string) {
    setStep("");
    following.current = true;
    sendMessage({ text, metadata: { createdAt: new Date().toISOString() } });
  }

  const fileInput = useRef<HTMLInputElement>(null);

  function attach() {
    if (localStorage.getItem(NOTICE_SEEN)) fileInput.current?.click();
    else setOpen("resume-notice");
  }

  async function upload(file: File) {
    setUploadError(null);
    if (file.size > 4 * 1024 * 1024) return setUploadError("This file is larger than 4 MB. Please upload a smaller one.");
    setUploading(file.name);
    following.current = true;
    const body = new FormData();
    body.set("file", file);
    const response = await fetch("/api/resume", { method: "POST", body }).catch(() => null);
    setUploading(null);
    if (!response?.ok) return setUploadError(response ? await response.text() : "No connection. Please check your internet.");
    setStep("");
    sendMessage({
      parts: [{ type: "data-resume", data: await response.json() }, { type: "text", text: RESUME_TEXT }],
      metadata: { createdAt: new Date().toISOString() },
    });
  }

  function retry() {
    setStep("");
    regenerate();
  }

  const waiting = busy && !(last?.role === "assistant" && textOf(last));
  const infoMessage = typeof open === "object" && open ? messages.find((m) => m.id === open.info) : undefined;
  let day = "";

  return (
    <section className="flex h-full flex-col" aria-label="Chat with Alumnx AI Labs Assistant">
      <header className="flex h-15 shrink-0 items-center gap-2.5 bg-wa-header pr-1 pl-1 text-white md:pl-4">
        <Link href="/" aria-label="Back to your chats" className="grid size-10 place-items-center rounded-full hover:bg-white/10 md:hidden">
          <Icon name="back" />
        </Link>
        <Avatar />
        <div className="min-w-0 flex-1">
          <h2 className="truncate leading-tight font-semibold">Alumnx AI Labs Assistant</h2>
          <p className="text-xs text-white/85">{busy || replyOnItsWay ? "typing…" : "online"}</p>
        </div>
        <button popoverTarget="chat-menu" aria-label="Menu" className="grid size-10 place-items-center rounded-full hover:bg-white/10">
          <Icon name="menu" />
        </button>
        <div id="chat-menu" popover="auto"
          onClick={(e) => e.currentTarget.hidePopover()}
          className="fixed inset-auto top-14 right-2 min-w-48 rounded-lg bg-white py-2 text-wa-ink shadow-lg">
          <MenuItem onClick={() => router.push(`/c/${crypto.randomUUID()}`)}>New chat</MenuItem>
          <MenuItem onClick={() => { loadUsage(); setOpen("cost"); }}>Conversation cost</MenuItem>
          <MenuItem onClick={() => setOpen("resume-delete")}>Delete my resume data</MenuItem>
          {messages.length > 0 && <MenuItem onClick={() => setOpen("delete")}>Delete chat</MenuItem>}
        </div>
      </header>

      <div className="relative min-h-0 flex-1">
        <div ref={scroller} tabIndex={-1} className="chat-wallpaper h-full overflow-y-auto overscroll-contain"
          onScroll={(e) => {
            const { scrollHeight, scrollTop, clientHeight } = e.currentTarget;
            const nearEnd = scrollHeight - scrollTop - clientHeight < 80;
            // New text also moves the end away, so only a scroll upwards stops following.
            if (nearEnd) following.current = true;
            else if (scrollTop < lastTop.current) following.current = false;
            lastTop.current = scrollTop;
            setAwayFromEnd(!following.current);
          }}>
          <div className="flex min-h-full flex-col gap-1.5 px-5 py-3 md:px-[6%]">
            {messages.length === 0 && (
              <div className="m-auto w-full max-w-md rounded-xl bg-white p-5 shadow-sm">
                <h3 className="text-lg font-semibold">Welcome to Alumnx AI Labs</h3>
                <p className="mt-1 mb-4 text-sm text-wa-muted">
                  Ask about our programs, fees and careers in AI, or find jobs that fit your resume.
                  This is a demo and chats appear on a public dashboard, so please do not share private details.
                </p>
                <ul className="flex flex-col gap-2">
                  {SUGGESTIONS.map((text) => (
                    <li key={text}>
                      <button onClick={() => send(text)}
                        className="w-full rounded-lg bg-wa-field px-3.5 py-2.5 text-left hover:bg-wa-line">{text}</button>
                    </li>
                  ))}
                  <li>
                    <button onClick={attach}
                      className="flex w-full items-center gap-2 rounded-lg bg-wa-field px-3.5 py-2.5 text-left hover:bg-wa-line">
                      <Icon name="clip" className="size-5 text-wa-header" /> {RESUME_TEXT}
                    </button>
                  </li>
                </ul>
              </div>
            )}

            {messages.map((message) => {
              const messageDay = message.metadata ? formatDay(message.metadata.createdAt) : day;
              const newDay = messageDay !== day;
              day = messageDay;
              const done = message.id !== last?.id || !busy;
              if (message.role === "assistant" && !textOf(message)) return null;
              return (
                <div key={message.id} className="flex flex-col"
                  data-new-jobs={message.id === last?.id && jobsOf(message).length > 0 ? "" : undefined}>
                  {newDay && (
                    <p className="mx-auto my-2 rounded-lg bg-white px-3 py-1 text-xs text-wa-muted shadow-sm">{day}</p>
                  )}
                  {message.role === "user" ? <UserMessage message={message} /> : (
                    <AssistantMessage message={message} done={done} onInfo={() => setOpen({ info: message.id })}
                      cost={costOf(usage, message.id) ? formatInr(costOf(usage, message.id), rate) : null} />
                  )}
                </div>
              );
            })}

            {uploading && (
              <p role="status" className="ml-auto max-w-[85%] truncate rounded-lg bg-wa-mine px-3 py-2 text-sm">Uploading {uploading}…</p>
            )}
            {uploadError && (
              <div role="alert" className="mx-auto my-2 max-w-sm rounded-lg bg-white px-4 py-3 text-center text-sm shadow-sm">
                <p>{uploadError}</p>
                <button onClick={() => fileInput.current?.click()} className="mt-1 min-h-9 font-semibold text-wa-header hover:underline">Choose another file</button>
              </div>
            )}
            {(waiting || replyOnItsWay) && <Typing status={step} />}
            {!replyOnItsWay && (error || unanswered) && (
              <div role="alert" className="mx-auto my-2 max-w-sm rounded-lg bg-white px-4 py-3 text-center text-sm shadow-sm">
                <p>{error instanceof TypeError ? "No connection. Please check your internet." : error?.message || "This message has no reply yet."}</p>
                <button onClick={retry} className="mt-1 min-h-9 font-semibold text-wa-header hover:underline">Tap to retry</button>
              </div>
            )}
          </div>
        </div>
        {awayFromEnd && (
          <button onClick={toEnd} aria-label="Jump to latest message"
            className="absolute right-4 bottom-4 grid size-11 place-items-center rounded-full bg-white text-wa-muted shadow-md">
            <Icon name="down" />
          </button>
        )}
      </div>

      <div aria-live="polite" className="sr-only">{announcement}</div>
      <input ref={fileInput} type="file" hidden accept=".pdf,.docx,.doc,application/pdf"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) upload(file);
        }} />
      <Composer busy={busy || replyOnItsWay || uploading !== null} onSend={send} onAttach={attach} />

      {infoMessage && (
        <MessageInfo rows={usage.filter((r) => r.messageId === infoMessage.id)} sources={sourcesOf(infoMessage)}
          rate={rate} onClose={() => setOpen(null)} />
      )}
      {open === "cost" && (
        <ConversationCost rows={usage} rate={rate} onClose={() => setOpen(null)}
          questions={messages.flatMap((m, i) => {
            const question = messages[i - 1];
            return m.role === "assistant" && question ? [{ replyId: m.id, question: textOf(question) }] : [];
          })} />
      )}
      {open === "resume-notice" && (
        <Dialog title="Match your resume to jobs" onClose={() => setOpen(null)}>
          <p className="mb-5 text-sm">
            We remove your name and contact details, never store the file, and use the rest only to find jobs. Please use your own or a sample resume.
          </p>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-wa-muted">PDF or Word (.docx), up to 4 MB</span>
            <button className="rounded-full bg-wa-header px-5 py-2.5 font-medium text-white"
              onClick={() => {
                localStorage.setItem(NOTICE_SEEN, "1");
                fileInput.current?.click();
                setOpen(null);
              }}>Choose file</button>
          </div>
        </Dialog>
      )}
      {open === "resume-delete" && (
        <Dialog title="Delete your resume data?" onClose={() => setOpen(null)}>
          <p className="mb-5 text-sm text-wa-muted">
            Your saved profile (skills, experience and places) will be removed. Your chats stay until you delete them.
          </p>
          <div className="flex justify-end">
            <button className="rounded-full bg-red-700 px-5 py-2.5 font-medium text-white hover:bg-red-800"
              onClick={async () => {
                await deleteResumeAction();
                setOpen(null);
                setAnnouncement("Your resume data was deleted.");
              }}>Delete resume data</button>
          </div>
        </Dialog>
      )}
      {open === "delete" && (
        <Dialog title="Delete this chat?" onClose={() => setOpen(null)}>
          <p className="mb-5 text-sm text-wa-muted">The messages, feedback and cost records of this chat will be removed. This cannot be undone.</p>
          <div className="flex justify-end">
            <button className="rounded-full bg-red-700 px-5 py-2.5 font-medium text-white hover:bg-red-800"
              onClick={async () => {
                await deleteChatAction(id);
                router.push("/");
                router.refresh();
              }}>Delete chat</button>
          </div>
        </Dialog>
      )}
    </section>
  );
}

function MenuItem({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return <button onClick={onClick} className="block w-full px-4 py-2.5 text-left hover:bg-wa-field">{children}</button>;
}
