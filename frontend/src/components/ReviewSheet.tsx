import { useEffect, useState } from "react";
import type { ReviewItem, Room } from "../api/types";
import { formatRelativeTime } from "./RoomCard";

interface ReviewSheetProps {
  open: boolean;
  items: ReviewItem[];
  rooms: Room[];
  busyAction: string | null;
  onClose: () => void;
  onResolve: (itemId: number, roomNumber: string, title?: string) => Promise<void>;
  onDismiss: (itemId: number) => Promise<void>;
}

export function ReviewSheet({
  open,
  items,
  rooms,
  busyAction,
  onClose,
  onResolve,
  onDismiss,
}: ReviewSheetProps) {
  const [selectedRooms, setSelectedRooms] = useState<Record<number, string>>({});
  const [titles, setTitles] = useState<Record<number, string>>({});

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const pending = items.filter((item) => item.status === "pending");

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-stretch sm:justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="review-sheet-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/45 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-[#E9E7E1] bg-white shadow-2xl sm:max-h-none sm:h-full sm:max-w-[440px] sm:rounded-t-none sm:rounded-l-2xl sm:border-t-0 sm:border-l dark:border-[#22304A] dark:bg-[#111A2E]">
        <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
          <div className="h-1 w-9 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E9E7E1] px-5 py-4 dark:border-[#22304A]">
          <div>
            <div className="flex items-center gap-2">
              <h2
                id="review-sheet-title"
                className="text-[18px] font-semibold text-[#242521] dark:text-[#FBFAF7]"
              >
                Needs review
              </h2>
              <span className="tabular-nums rounded-md bg-[#FEF3C7] px-2 py-0.5 text-[12px] font-bold text-[#78350F] ring-1 ring-[#F59E0B]/45 dark:bg-[#F59E0B]/20 dark:text-[#FDE68A] dark:ring-[#F59E0B]/40">
                {pending.length}
              </span>
            </div>
            <p className="mt-1 text-[13px] text-[#575850] dark:text-[#85857F]">
              Pick a room to turn a guest message into a task, or dismiss it.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Needs Review"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#575850] transition-colors hover:bg-[#F7F6F2] hover:text-[#242521] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#242521] dark:text-[#85857F] dark:hover:bg-[#162238] dark:hover:text-white"
          >
            <svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M4 4L12 12M12 4L4 12"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="sheet-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {pending.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#D8D5CC] bg-[#FBFAF7] px-6 py-12 text-center dark:border-[#283854] dark:bg-[#0D1526]">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EEF3EE] text-[#55745C] dark:bg-[#6F8E72]/20 dark:text-[#6EE7B7]">
                <svg className="h-5 w-5" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="M3.5 8.5L6.5 11.5L12.5 4.5"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <p className="mt-3 text-[14px] font-semibold text-[#242521] dark:text-[#F7F6F2]">
                All caught up
              </p>
              <p className="mt-1 max-w-[260px] text-[13px] text-[#575850] dark:text-[#85857F]">
                No guest messages are waiting for manual room assignment.
              </p>
            </div>
          ) : (
            pending.map((item) => {
              const chosenRoom = selectedRooms[item.id] ?? "";
              const customTitle = titles[item.id] ?? "";
              const isResolving = busyAction === `resolve:${item.id}`;
              const isDismissing = busyAction === `dismiss:${item.id}`;

              return (
                <article
                  key={item.id}
                  className="rounded-xl border border-[#E9E7E1] bg-[#FBFAF7] p-4 dark:border-[#22304A] dark:bg-[#0D1526]"
                >
                  {/* Reason + timestamp */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-[#FEF3C7] px-2 py-0.5 text-[11.5px] font-semibold text-[#78350F] ring-1 ring-[#F59E0B]/40 dark:bg-[#F59E0B]/20 dark:text-[#FDE68A] dark:ring-[#F59E0B]/35">
                      {item.reason}
                    </span>
                    <span className="tabular-nums text-[11.5px] text-[#575850]">
                      {formatRelativeTime(item.created_at)}
                    </span>
                  </div>

                  {/* Verbatim message */}
                  <blockquote className="mt-3 border-l-2 border-[#F59E0B] bg-white py-2.5 pr-3 pl-3 text-[13.5px] font-medium text-[#242521] dark:bg-[#111A2E] dark:text-[#F7F6F2]">
                    “{item.raw_message}”
                  </blockquote>

                  {/* 1-tap room picker */}
                  <div className="mt-3.5">
                    <p className="text-[12px] font-semibold text-[#575850] dark:text-[#D8D5CC]">
                      Select room
                    </p>
                    <div className="mt-2 grid grid-cols-5 gap-1.5">
                      {rooms.map((r) => {
                        const active = chosenRoom === r.number;
                        return (
                          <button
                            key={r.number}
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() =>
                              setSelectedRooms((prev) => ({
                                ...prev,
                                [item.id]: r.number,
                              }))
                            }
                            className={`tabular-nums flex h-9 items-center justify-center rounded-md text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#242521] disabled:opacity-50 ${
                              active
                                ? "bg-[#242521] text-white ring-1 ring-[#242521] dark:bg-[#3A3B35]"
                                : "border border-[#E9E7E1] bg-white text-[#3A3B35] hover:border-[#85857F] dark:border-[#283854] dark:bg-[#111A2E] dark:text-[#575850] dark:hover:border-[#575850]"
                            }`}
                          >
                            {r.number}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Optional task title override */}
                  <div className="mt-3">
                    <label htmlFor={`review-title-${item.id}`} className="sr-only">
                      Task title (optional)
                    </label>
                    <input
                      id={`review-title-${item.id}`}
                      type="text"
                      value={customTitle}
                      onChange={(e) =>
                        setTitles((prev) => ({
                          ...prev,
                          [item.id]: e.target.value,
                        }))
                      }
                      disabled={busyAction !== null}
                      maxLength={120}
                      placeholder="Task title (optional — e.g. Deliver extra towels)"
                      className="h-9 w-full rounded-lg border border-[#E9E7E1] bg-white px-3 text-[13px] text-[#242521] placeholder:text-[#6E6D66] focus:border-[#242521] focus:outline-none disabled:opacity-60"
                    />
                  </div>

                  {/* 2-tap confirm / dismiss */}
                  <div className="mt-3.5 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!chosenRoom || busyAction !== null}
                      onClick={() =>
                        onResolve(item.id, chosenRoom, customTitle.trim() || undefined)
                      }
                      className="inline-flex h-10 flex-1 items-center justify-center rounded-lg bg-[#242521] px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#3A3B35] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#242521] disabled:opacity-45 dark:bg-[#3A3B35] dark:hover:bg-[#4A4B45]"
                    >
                      {isResolving
                        ? "Working…"
                        : chosenRoom
                          ? `Assign to ${chosenRoom}`
                          : "Pick a room"}
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => onDismiss(item.id)}
                      className="inline-flex h-10 items-center justify-center rounded-lg border border-[#E9E7E1] bg-white px-3.5 text-[13px] font-medium text-[#575850] transition-colors hover:bg-[#F7F6F2] hover:text-[#242521] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#242521] disabled:opacity-45 dark:border-[#283854] dark:bg-[#111A2E] dark:text-[#D8D5CC] dark:hover:bg-[#162238] dark:hover:text-white"
                    >
                      {isDismissing ? "Working…" : "Dismiss"}
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
