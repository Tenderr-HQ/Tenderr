import OrnderSpinner from "@/components/ui/OrnderSpinner";

export default function AuthLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6 text-foreground">
      <div className="flex flex-col items-center rounded-3xl border border-theme bg-surface px-10 py-9 shadow-2xl shadow-purple-950/10">
        <span className="font-serif text-2xl font-semibold tracking-tight text-purple-500">Ornder</span>
        <OrnderSpinner size="lg" label="Loading Ornder" className="mt-7 text-purple-500" />
        <p className="mt-5 text-sm text-muted">Bringing your space together…</p>
      </div>
    </div>
  );
}
