export default function Home() {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen gap-3">
      <div className="w-12 h-12 rounded-2xl bg-blue-500 flex items-center justify-center text-2xl">
        R
      </div>
      <h1 className="text-xl font-semibold">Recall</h1>
      <p className="text-sm text-[var(--tg-theme-hint-color)]">Your memory vault is loading…</p>
    </div>
  )
}
