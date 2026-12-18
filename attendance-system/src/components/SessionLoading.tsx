interface SessionLoadingProps {
  message?: string;
}

export default function SessionLoading({
  message = "Checking your session...",
}: SessionLoadingProps) {
  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center gap-4 p-6"
      style={{
        background:
          "linear-gradient(135deg, #0d2150 0%, #0a1628 55%, #081120 100%)",
      }}
    >
      <div className="text-3xl font-bold tracking-tight text-white">
        ROUVOO<span className="text-orange-500">.</span>
      </div>
      <div
        className="w-8 h-8 border-4 border-orange-500 border-t-transparent rounded-full animate-spin"
        aria-hidden="true"
      />
      <p role="status" aria-live="polite" className="text-sm text-white/70">
        {message}
      </p>
    </div>
  );
}
