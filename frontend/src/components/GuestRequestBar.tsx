import { useState, type FormEvent, type KeyboardEvent } from "react";

interface GuestRequestBarProps {
  submitting: boolean;
  onSubmit: (message: string) => Promise<boolean>;
  variant: "inline" | "dock";
}

export function GuestRequestBar({
  submitting,
  onSubmit,
  variant,
}: GuestRequestBarProps) {
  const [message, setMessage] = useState("");

  async function submitMessage() {
    const trimmed = message.trim();
    if (!trimmed || submitting) return;
    const ok = await onSubmit(trimmed);
    if (ok) {
      setMessage("");
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await submitMessage();
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void submitMessage();
    }
  }

  if (variant === "dock") {
    return (
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E9E7E1] bg-white/96 px-3 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:hidden">
        <form onSubmit={handleSubmit} className="mx-auto flex max-w-xl items-center gap-2">
          <label htmlFor="guest-request-mobile" className="sr-only">
            Paste guest request message
          </label>
          <div className="relative flex flex-1 items-center">
            <svg
              className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-[#575850]"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M2.5 3.75C2.5 3.06 3.06 2.5 3.75 2.5H12.25C12.94 2.5 13.5 3.06 13.5 3.75V9.75C13.5 10.44 12.94 11 12.25 11H6L3 13.5V11H3.75C3.06 11 2.5 10.44 2.5 9.75V3.75Z"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
            </svg>
            <textarea
              id="guest-request-mobile"
              rows={2}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={submitting}
              maxLength={1000}
              placeholder="Paste guest request (e.g. Room 101 extra towels)"
              className="min-h-[46px] max-h-[96px] w-full resize-none rounded-lg border border-[#E9E7E1] bg-[#FBFAF7] py-2 pr-3 pl-9 text-[14px] leading-5 text-[#242521] placeholder:text-[#6E6D66] focus:border-[#8C8060] focus:bg-white focus:outline-none disabled:opacity-60"
            />
          </div>
          <button
            type="submit"
            disabled={submitting || !message.trim()}
            className="inline-flex h-11 shrink-0 items-center justify-center rounded-lg bg-[#242521] px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#3A3B35] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#242521] disabled:opacity-45"
          >
            {submitting ? "Working…" : "Route"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex w-full items-center gap-2 lg:max-w-md xl:max-w-lg"
    >
      <label htmlFor="guest-request-desktop" className="sr-only">
        Paste guest request message
      </label>
      <div className="relative flex flex-1 items-center">
        <svg
          className="pointer-events-none absolute left-3 h-4 w-4 text-[#575850]"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M2.5 3.75C2.5 3.06 3.06 2.5 3.75 2.5H12.25C12.94 2.5 13.5 3.06 13.5 3.75V9.75C13.5 10.44 12.94 11 12.25 11H6L3 13.5V11H3.75C3.06 11 2.5 10.44 2.5 9.75V3.75Z"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
        <textarea
          id="guest-request-desktop"
          rows={1}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={submitting}
          maxLength={1000}
          placeholder="Paste guest message (e.g. Room 101 extra towels)"
          className="h-9 w-full resize-none overflow-hidden rounded-lg border border-[#E9E7E1] bg-[#FBFAF7] py-2 pr-3 pl-9 text-[13px] leading-5 text-[#242521] placeholder:truncate placeholder:text-[#6E6D66] focus:border-[#242521] focus:bg-white focus:outline-none disabled:opacity-60"
        />
      </div>
      <button
        type="submit"
        disabled={submitting || !message.trim()}
        className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg bg-[#242521] px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#3A3B35] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#242521] disabled:opacity-45"
      >
        {submitting ? "Working…" : "Route"}
      </button>
    </form>
  );
}
