export default function DashboardLoading() {
  return (
    <div className="flex items-center justify-center h-full min-h-[60vh]">
      <div className="flex flex-col items-center gap-4">
        <div className="h-8 w-8 rounded-full border-2 border-primary/50 border-t-transparent animate-spin" />
        <p className="text-xs text-ink-muted tracking-wide">Chargement…</p>
      </div>
    </div>
  );
}
