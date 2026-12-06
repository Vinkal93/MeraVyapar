export default function AppLoading() {
  return (
    <div className="mx-auto max-w-[1440px] p-4 sm:p-6 space-y-6 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-6 w-48 rounded-lg bg-[#EAECF0] dark:bg-slate-800" />
          <div className="h-3.5 w-72 rounded-md bg-[#F2F4F7] dark:bg-slate-800/70" />
        </div>
        <div className="h-9 w-28 rounded-xl bg-[#EAECF0] dark:bg-slate-800" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-28 rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
          >
            <div className="h-3.5 w-24 rounded bg-[#F2F4F7] dark:bg-slate-800" />
            <div className="mt-4 h-7 w-28 rounded bg-[#EAECF0] dark:bg-slate-800" />
          </div>
        ))}
      </div>

      <div className="h-72 rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900" />
    </div>
  );
}
