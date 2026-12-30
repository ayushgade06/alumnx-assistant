"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 p-8 text-center">
      <h1 className="text-xl font-semibold">Something went wrong</h1>
      <p className="text-wa-muted">Your chats are safe. Please try again.</p>
      <button onClick={reset} className="rounded-full bg-wa-header px-5 py-2 text-white">Try again</button>
    </main>
  );
}
