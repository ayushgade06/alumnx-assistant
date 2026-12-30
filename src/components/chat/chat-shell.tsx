"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ChatSummary } from "@/lib/chats";
import { formatDay, formatTime } from "@/lib/format";
import { Avatar, Icon } from "./icons";

const newChatPath = () => `/c/${crypto.randomUUID()}`;

/** Phone: the list or the chat, full screen. Desktop: both, side by side. */
export function ChatShell({ chats, children }: { chats: ChatSummary[]; children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const inChat = path !== "/";

  return (
    <div className="flex h-dvh overflow-hidden bg-white">
      <aside aria-label="Your chats"
        className={`${inChat ? "hidden md:flex" : "flex"} w-full flex-col border-r border-wa-line md:w-[340px] lg:w-[380px]`}>
        <header className="flex h-15 shrink-0 items-center justify-between bg-wa-header pr-2 pl-4 text-white md:bg-white md:text-wa-ink">
          <h1 className="text-xl font-semibold">Chats</h1>
          <button onClick={() => router.push(newChatPath())}
            className="flex h-10 items-center gap-1.5 rounded-full px-3 font-medium hover:bg-black/10 md:text-wa-header md:hover:bg-wa-field">
            <Icon name="plus" className="size-5" /> New chat
          </button>
        </header>
        <nav className="min-h-0 flex-1 overflow-y-auto">
          {chats.length === 0 && <p className="p-6 text-center text-sm text-wa-muted">Your chats will appear here.</p>}
          <ul>
            {chats.map((chat) => {
              const day = formatDay(chat.updatedAt);
              const current = path === `/c/${chat.id}`;
              return (
                <li key={chat.id}>
                  <Link href={`/c/${chat.id}`} prefetch={false} aria-current={current ? "page" : undefined}
                    className={`flex items-center gap-3 px-4 outline-offset-[-2px] ${current ? "bg-wa-field" : "hover:bg-[#f5f6f6]"}`}>
                    <Avatar className="size-12 border border-wa-line" />
                    <span className="min-w-0 flex-1 border-b border-wa-line py-3">
                      <span className="flex items-baseline gap-2">
                        <span className="flex-1 truncate">{chat.title}</span>
                        <time dateTime={chat.updatedAt} className="shrink-0 text-xs text-wa-muted">
                          {day === "Today" ? formatTime(chat.updatedAt) : day}
                        </time>
                      </span>
                      <span className="block truncate text-sm text-wa-muted">{chat.lastMessage.replace(/\*\*|\n/g, " ")}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </aside>
      <main className={`${inChat ? "block" : "hidden md:block"} min-w-0 flex-1`}>{children}</main>
    </div>
  );
}
