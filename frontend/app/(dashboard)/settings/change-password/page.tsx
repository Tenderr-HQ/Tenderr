import Link from "next/link";

export default function ChangePasswordPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 text-foreground">
      <Link className="text-sm text-muted hover:underline" href="/settings">Back to settings</Link>
      <h1 className="text-2xl font-bold">Reset password</h1>
      <section className="space-y-4 rounded-2xl border border-theme bg-surface p-5 sm:p-6">
        <p>Use your account email to request a password reset link. Changing your password directly here is unavailable.</p>
        <Link href="/forgot-password" className="inline-block rounded-xl bg-purple-700 px-4 py-3 font-semibold text-white">Request a reset link</Link>
      </section>
    </div>
  );
}
