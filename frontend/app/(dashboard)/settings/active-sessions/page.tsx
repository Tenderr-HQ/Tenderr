import Link from "next/link";
import { AccountRecords } from "@/components/AccountRecords";

export default function ActiveSessionsPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 text-foreground">
      <Link className="text-sm text-muted hover:underline" href="/settings">Back to settings</Link>
      <h1 className="text-2xl font-bold">Session history</h1>
      <p className="text-sm text-muted">Sign-in records may include devices that have signed out. Ending a record may leave issued tokens valid.</p>
      <AccountRecords kind="sessions" />
    </div>
  );
}
