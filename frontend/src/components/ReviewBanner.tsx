interface ReviewBannerProps {
  count: number;
  onOpen: () => void;
}

export function ReviewBanner({ count, onOpen }: ReviewBannerProps) {
  const hasPending = count > 0;

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={
        hasPending
          ? `Open Needs Review queue (${count} pending)`
          : "Open Needs Review queue (0 pending)"
      }
      className={
        hasPending
          ? "inline-flex min-h-[36px] items-center gap-2 rounded-lg bg-[#FEF3C7] px-2.5 py-1.5 text-[13px] font-semibold text-[#78350F] ring-1 ring-[#F59E0B]/60 transition-colors hover:bg-[#FDE68A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F59E0B] sm:px-3"
          : "inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#F7F6F2] px-2.5 py-1.5 text-[13px] font-medium text-[#575850] ring-1 ring-[#E9E7E1] transition-colors hover:bg-[#EFECE4] hover:text-[#242521] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9B8B62] sm:px-3"
      }
    >
      {hasPending ? (
        <span
          className="h-2 w-2 shrink-0 rounded-full bg-[#D97706]"
          aria-hidden="true"
        />
      ) : (
        <svg
          className="h-3.5 w-3.5 shrink-0 text-[#55745C]"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M3.5 8.5L6.5 11.5L12.5 4.5"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
      <span className="hidden sm:inline">Needs review</span>
      <span className="sm:hidden">Review</span>
      <span
        className={
          hasPending
            ? "tabular-nums rounded-md bg-[#92400E]/12 px-1.5 py-0.5 text-[12px] font-bold leading-none"
            : "tabular-nums rounded-md bg-[#E9E7E1] px-1.5 py-0.5 text-[12px] font-semibold leading-none text-[#242521]"
        }
      >
        {count}
      </span>
    </button>
  );
}
