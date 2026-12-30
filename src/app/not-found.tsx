import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 p-8 text-center">
      <h1 className="text-xl font-semibold">This page was not found</h1>
      <Link href="/" className="text-wa-link underline">Go to your chats</Link>
    </main>
  );
}
