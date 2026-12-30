import { connection } from "next/server";
import { LoginForm } from "@/components/dashboard/forms";

/** Rendered for each request, because the security header allows only scripts with a fresh code. */
export default async function LoginPage() {
  await connection();
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5">
      <h1 className="text-2xl font-semibold">Agent Analytics</h1>
      <p className="mt-1 mb-6 text-ax-muted">Alumnx AI Labs Assistant</p>
      <LoginForm />
    </main>
  );
}
