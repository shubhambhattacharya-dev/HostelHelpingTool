import { useEffect, useState, type FormEvent } from "react";
import type { Room, Task } from "../api/types";

const QUICK_CLEANERS = ["Maya", "Sam", "Alex"];

interface RoomDrawerProps {
  room: Room | null;
  busyAction: string | null;
  onClose: () => void;
  onCheckout: (roomNumber: string) => Promise<void>;
  onAssignCleaner: (roomNumber: string, cleaner: string) => Promise<void>;
  onCompleteTask: (taskId: number) => Promise<void>;
}

export function RoomDrawer({
  room,
  busyAction,
  onClose,
  onCheckout,
  onAssignCleaner,
  onCompleteTask,
}: RoomDrawerProps) {
  const [cleanerInput, setCleanerInput] = useState("");

  useEffect(() => {
    setCleanerInput(room?.assigned_cleaner ?? "");
  }, [room?.number, room?.assigned_cleaner]);

  useEffect(() => {
    if (!room) return;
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
  }, [room, onClose]);

  if (!room) return null;

  const openTasks = (room.tasks ?? []).filter((t) => t.status === "open");
  const openCleaningTask = openTasks.find((t) => t.kind === "cleaning") ?? null;
  const hasOpenUrgentTask = openTasks.some(
    (task) => task.kind === "guest_request" && task.priority === "urgent"
  );

  const isCheckingOut = busyAction === `checkout:${room.number}`;
  const isAssigning = busyAction === `assign:${room.number}`;
  const isAnyTaskBusy =
    busyAction !== null && busyAction.startsWith("complete:");

  async function handleAssignSubmit(e: FormEvent) {
    e.preventDefault();
    if (!room) return;
    const trimmed = cleanerInput.trim();
    if (!trimmed || busyAction !== null) return;
    await onAssignCleaner(room.number, trimmed);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-stretch sm:justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="room-drawer-title"
    >
      {/* Dimmed backdrop — never squishes the desktop board */}
      <div
        className="fixed inset-0 bg-slate-950/45 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Panel: Bottom sheet on mobile, right slide-over on tablet/desktop */}
      <div className="relative z-10 flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-[#E9E7E1] bg-white shadow-2xl sm:max-h-none sm:h-full sm:max-w-[420px] sm:rounded-t-none sm:rounded-l-2xl sm:border-t-0 sm:border-l dark:border-[#22304A] dark:bg-[#111A2E]">
        {/* Mobile sheet grab indicator */}
        <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
          <div className="h-1 w-9 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E9E7E1] px-5 py-4 dark:border-[#22304A]">
          <div>
            <div className="flex items-center gap-2.5">
              <h2
                id="room-drawer-title"
                className="tabular-nums text-[22px] leading-none font-semibold tracking-[-0.02em] text-[#242521] dark:text-[#FBFAF7]"
              >
                Room {room.number}
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11.5px] font-semibold ${
                  room.status === "dirty"
                    ? "bg-[#F8ECE8] text-[#A85545] ring-1 ring-[#EED8D0] dark:bg-[#B96553]/15 dark:text-[#FCA5A5] dark:ring-[#B96553]/35"
                    : room.status === "occupied"
                      ? "bg-[#FAF3E4] text-[#926B2B] ring-1 ring-[#EBD9AF] dark:bg-[#B2843A]/15 dark:text-[#93C5FD] dark:ring-[#B2843A]/35"
                      : "bg-[#EEF3EE] text-[#55745C] ring-1 ring-[#D6E3D6] dark:bg-[#6F8E72]/15 dark:text-[#6EE7B7] dark:ring-[#6F8E72]/35"
                }`}
              >
                {room.status === "dirty"
                  ? "Dirty"
                  : room.status === "occupied"
                    ? "Occupied"
                    : "Ready"}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {room.arriving_today && (
                <span className="inline-flex items-center gap-1 rounded-md bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-semibold text-[#92400E] ring-1 ring-[#F59E0B]/45 dark:bg-[#F59E0B]/15 dark:text-[#FCD34D] dark:ring-[#F59E0B]/35">
                  Arriving today
                </span>
              )}
              {room.skip_cleaning_today && (
                <span className="inline-flex items-center rounded-md bg-[#F0EBF8] px-2 py-0.5 text-[11px] font-semibold text-[#7057A3] ring-1 ring-[#DED4F0] dark:bg-[#8B5CF6]/15 dark:text-[#C4B5FD] dark:ring-[#8B5CF6]/35">
                  Skip cleaning today
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close room details"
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

        {/* Scrollable body */}
        <div className="sheet-scroll flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Primary State Machine Action */}
          <section aria-label="Room status action">
            {room.status === "occupied" && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => onCheckout(room.number)}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-[#242521] px-4 py-3 text-[14px] font-semibold text-white transition-colors hover:bg-[#3A3B35] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#242521] disabled:opacity-55 dark:bg-[#3A3B35] dark:hover:bg-[#4A4B45]"
              >
                <svg className="h-4 w-4 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="M6 2.5H3.5C2.95 2.5 2.5 2.95 2.5 3.5V12.5C2.5 13.05 2.95 13.5 3.5 13.5H6M10.5 11L13.5 8L10.5 5M13.5 8H6.5"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>
                  {isCheckingOut ? "Working…" : "Check out guest"}
                </span>
              </button>
            )}

            {room.status === "dirty" && (
              <>
                <button
                  type="button"
                  disabled={busyAction !== null || !openCleaningTask || hasOpenUrgentTask}
                  onClick={() =>
                    openCleaningTask && onCompleteTask(openCleaningTask.id)
                  }
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-[#242521] px-4 py-3 text-[14px] font-semibold text-white transition-colors hover:bg-[#3A3B35] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#242521] disabled:opacity-55 dark:bg-[#3A3B35] dark:hover:bg-[#4A4B45]"
                >
                  <svg className="h-4 w-4 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path
                      d="M3.5 8.5L6.5 11.5L12.5 4.5"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span>
                    {isAnyTaskBusy ? "Working…" : "Complete Cleaning → Mark Ready"}
                  </span>
                </button>
                {hasOpenUrgentTask && (
                  <p role="status" className="mt-2 rounded-lg border border-[#EED8D0] bg-[#F8ECE8] px-3 py-2 text-[12px] text-[#A85545]">
                    Resolve the urgent guest task before marking this room Ready.
                  </p>
                )}
                {!openCleaningTask && (
                  <p className="mt-1.5 text-[12px] text-[#575850]">
                    No open cleaning task is available for this room.
                  </p>
                )}
              </>
            )}

            {room.status === "ready" && (
              <div className="flex items-center gap-2.5 rounded-lg border border-[#D6E3D6] bg-[#EEF3EE] px-3.5 py-3 text-[13px] font-medium text-[#55745C] dark:border-[#6F8E72]/35 dark:bg-[#6F8E72]/15 dark:text-[#6EE7B7]">
                <svg className="h-4 w-4 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="M3.5 8.5L6.5 11.5L12.5 4.5"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>Room is clean and ready for guests.</span>
              </div>
            )}
          </section>

          {/* Assign Housekeeper */}
          <section className="rounded-lg border border-[#E9E7E1] bg-[#FBFAF7] p-3.5 dark:border-[#22304A] dark:bg-[#0D1526]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13px] font-semibold text-[#242521] dark:text-[#F7F6F2]">
                Assign Cleaner
              </h3>
              {room.assigned_cleaner && (
                <span className="text-[12px] font-medium text-[#242521] dark:text-[#B3A883]">
                  {room.assigned_cleaner}
                </span>
              )}
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {QUICK_CLEANERS.map((name) => {
                const isSelected =
                  cleanerInput.trim().toLowerCase() === name.toLowerCase();
                return (
                  <button
                    key={name}
                    type="button"
                    disabled={isAssigning}
                    onClick={() => setCleanerInput(name)}
                    className={`min-h-[34px] rounded-md px-2.5 text-[12.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#242521] ${
                      isSelected
                        ? "bg-[#242521] text-white dark:bg-[#3A3B35]"
                        : "border border-[#E9E7E1] bg-white text-[#575850] hover:border-[#85857F] dark:border-[#283854] dark:bg-[#111A2E] dark:text-[#D8D5CC] dark:hover:border-[#575850]"
                    }`}
                  >
                    {name}
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleAssignSubmit} className="mt-2.5 flex gap-2">
              <label htmlFor="assign-cleaner-input" className="sr-only">
                Housekeeper name
              </label>
              <input
                id="assign-cleaner-input"
                type="text"
                value={cleanerInput}
                onChange={(e) => setCleanerInput(e.target.value)}
                disabled={isAssigning}
                maxLength={60}
                placeholder="Enter housekeeper name"
                className="h-10 flex-1 rounded-lg border border-[#E9E7E1] bg-white px-3 text-[13.5px] text-[#242521] placeholder:text-[#85857F] focus:border-[#242521] focus:outline-none disabled:opacity-60 dark:border-[#283854] dark:bg-[#111A2E] dark:text-[#F7F6F2] dark:placeholder:text-[#85857F] dark:focus:border-[#9B8B62]"
              />
              <button
                type="submit"
                disabled={
                  busyAction !== null ||
                  !cleanerInput.trim() ||
                  cleanerInput.trim() === (room.assigned_cleaner ?? "")
                }
                className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg bg-[#242521] px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#3A3B35] disabled:opacity-45 dark:bg-[#3A3B35] dark:hover:bg-[#575850]"
              >
                {isAssigning ? "Saving…" : "Assign"}
              </button>
            </form>
          </section>

          {/* Open Tasks */}
          <section>
            <div className="flex items-center justify-between">
              <h3 className="text-[13px] font-semibold text-[#242521] dark:text-[#F7F6F2]">
                Open tasks
              </h3>
              <span className="tabular-nums text-[12px] font-medium text-[#575850] dark:text-[#85857F]">
                {openTasks.length} open
              </span>
            </div>

            {openTasks.length === 0 ? (
              <p className="mt-2 rounded-lg border border-dashed border-[#E9E7E1] px-3.5 py-4 text-[13px] text-[#575850] dark:border-[#22304A] dark:text-[#85857F]">
                No open tasks for Room {room.number}.
              </p>
            ) : (
              <ul className="mt-2.5 space-y-2.5">
                {openTasks.map((task: Task) => {
                  const isCompleting = busyAction === `complete:${task.id}`;
                  return (
                    <li
                      key={task.id}
                      className="rounded-lg border border-[#E9E7E1] bg-white p-3.5 dark:border-[#22304A] dark:bg-[#0D1526]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {task.priority === "urgent" && (
                              <span className="rounded bg-[#A85545] px-1.5 py-0.5 text-[10.5px] font-semibold leading-none text-white">
                                Urgent
                              </span>
                            )}
                            <span className="rounded bg-[#F7F6F2] px-1.5 py-0.5 text-[11px] font-medium text-[#575850] dark:bg-[#3A3B35] dark:text-[#85857F]">
                              {task.kind === "cleaning" ? "Cleaning" : "Guest request"}
                            </span>
                          </div>
                          <p className="mt-1.5 text-[14px] font-medium text-[#242521] dark:text-[#F7F6F2]">
                            {task.title}
                          </p>
                        </div>

                        {task.kind !== "cleaning" && <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => onCompleteTask(task.id)}
                          className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border border-[#242521] bg-white px-3 text-[12.5px] font-semibold text-[#242521] transition-colors hover:bg-[#F7F6F2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#242521] disabled:opacity-50 dark:border-[#9B8B62]/60 dark:bg-[#111A2E] dark:text-[#B3A883] dark:hover:bg-[#9B8B62]/15"
                        >
                          <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                            <path
                              d="M3.5 8.5L6.5 11.5L12.5 4.5"
                              stroke="currentColor"
                              strokeWidth="1.8"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                          {isCompleting ? "Working…" : "Done"}
                        </button>}
                      </div>

                      {task.source_text && (
                        <blockquote className="mt-2.5 border-l-2 border-[#242521] bg-[#FBFAF7] py-2 pr-2.5 pl-3 text-[12.5px] text-[#575850] dark:border-[#9B8B62] dark:bg-[#111A2E] dark:text-[#D8D5CC]">
                          <span className="block text-[11px] font-semibold text-[#575850] dark:text-[#85857F]">
                            Guest message
                          </span>
                          <span className="mt-0.5 block italic">
                            “{task.source_text}”
                          </span>
                        </blockquote>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

        </div>
      </div>
    </div>
  );
}
