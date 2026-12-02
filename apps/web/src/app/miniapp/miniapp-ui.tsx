import { RotateCcw } from "lucide-react";
import type { ReactNode } from "react";

export function formatTime(totalSeconds: number) {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  const rest = String(seconds % 60).padStart(2, "0");
  return `${minutes}:${rest}`;
}

export function MiniAppShell({ children }: { children: ReactNode }) {
  return (
    <main
      id="main-content"
      className="min-h-dvh bg-parchment pb-[max(1.5rem,env(safe-area-inset-bottom))] text-espresso"
    >
      {children}
    </main>
  );
}

export function TopBar({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-espresso/8 bg-parchment/92 px-5 pb-4 pt-[max(1rem,env(safe-area-inset-top))] backdrop-blur-xl">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-terracotta">
            Stariva в Telegram
          </p>
          <h1 className="mt-1 truncate font-serif text-3xl leading-none">
            {title}
          </h1>
          {subtitle ? (
            <p className="mt-2 text-sm text-taupe">{subtitle}</p>
          ) : null}
        </div>
        {action}
      </div>
    </header>
  );
}

const LOADING_BLOCKS = [
  { id: "summary", height: 112 },
  { id: "main-card", height: 148 },
  { id: "secondary-card", height: 148 },
];

export function LoadingBlocks() {
  return (
    <div className="space-y-3 px-5 pt-5">
      {LOADING_BLOCKS.map((block) => (
        <div
          key={block.id}
          className="animate-pulse rounded-[1.6rem] bg-sand"
          style={{ height: block.height }}
        />
      ))}
    </div>
  );
}

export function ErrorCard({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="px-5 pt-6">
      <div
        role="alert"
        className="rounded-[1.6rem] bg-white p-5 text-center shadow-sm ring-1 ring-espresso/8"
      >
        <p className="font-serif text-2xl">Не получилось открыть</p>
        <p className="mt-2 text-sm leading-relaxed text-taupe">{message}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-5 inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-terracotta px-5 text-sm font-semibold text-parchment"
        >
          <RotateCcw className="size-4" /> Повторить
        </button>
      </div>
    </div>
  );
}

export function ProgressLine({ value }: { value: number }) {
  return (
    <div
      className="h-1.5 overflow-hidden rounded-full bg-espresso/10"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
    >
      <div
        className="h-full rounded-full bg-terracotta"
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  );
}
