import { useCallback, useEffect, useRef, useState } from "react";
import * as api from "./api/client";
import type { Room, RoomStatus, ReviewItem } from "./api/types";
import { Board } from "./components/Board";
import { GuestRequestBar } from "./components/GuestRequestBar";
import { McpSheet } from "./components/McpSheet";
import { ReviewBanner } from "./components/ReviewBanner";
import { ReviewSheet } from "./components/ReviewSheet";
import { RoomDrawer } from "./components/RoomDrawer";

type AppStatus = "loading" | "ready" | "error";
type ToastKind = "success" | "warn" | "error";
type Toast = { kind: ToastKind; text: string } | null;

const TOAST_DOT: Record<ToastKind, string> = {
  success: "bg-emerald-400",
  warn: "bg-amber-400",
  error: "bg-red-400",
};

export function App() {
  // --- Data ---
  const [rooms, setRooms] = useState<Room[]>([]);
  const [reviewItems, setReviewItems] = useState<ReviewItem[]>([]);
  const [status, setStatus] = useState<AppStatus>("loading");
  const [refreshing, setRefreshing] = useState(false);

  // --- UI state ---
  const [activeTab, setActiveTab] = useState<RoomStatus>("dirty");
  const [selectedRoomNumber, setSelectedRoomNumber] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [mcpOpen, setMcpOpen] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const showToast = useCallback((kind: ToastKind, text: string) => {
    setToast({ kind, text });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const applyData = useCallback((nextRooms: Room[], nextReviews: ReviewItem[]) => {
    setRooms(nextRooms);
    setReviewItems(nextReviews);
    setStatus("ready");
  }, []);

  // Initial load
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [nextRooms, nextReviews] = await Promise.all([
          api.getRooms(),
          api.getReviewItems(),
        ]);
        if (!cancelled) applyData(nextRooms, nextReviews);
      } catch {
        if (!cancelled) setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [applyData]);

  // Quiet refetch used after mutations and manual refresh
  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const [nextRooms, nextReviews] = await Promise.all([
        api.getRooms(),
        api.getReviewItems(),
      ]);
      applyData(nextRooms, nextReviews);
    } catch (err) {
      showToast(
        "error",
        err instanceof api.ApiError
          ? err.message
          : "Could not refresh the board. Check your connection."
      );
    } finally {
      setRefreshing(false);
    }
  }, [applyData, showToast]);

  // --- Mutations (each closes the loop with a refetch) ---
  async function runMutation(key: string, action: () => Promise<void>) {
    setBusyAction(key);
    try {
      await action();
    } catch (err) {
      showToast(
        "error",
        err instanceof api.ApiError
          ? err.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setBusyAction(null);
    }
  }

  function handleCheckout(roomNumber: string) {
    return runMutation(`checkout:${roomNumber}`, async () => {
      const updated = await api.checkoutRoom(roomNumber);
      setRooms((prev) =>
        prev.map((r) => (r.number === updated.number ? updated : r))
      );
      showToast(
        "success",
        `Room ${roomNumber} checked out. Cleaning task created.`
      );
      await refresh();
    });
  }

  function handleAssignCleaner(roomNumber: string, cleaner: string) {
    return runMutation(`assign:${roomNumber}`, async () => {
      await api.assignCleaner(roomNumber, { cleaner });
      showToast("success", `${cleaner} assigned to Room ${roomNumber}.`);
      await refresh();
    });
  }

  function handleCompleteTask(taskId: number) {
    return runMutation(`complete:${taskId}`, async () => {
      const result = await api.completeTask(taskId);
      showToast(
        "success",
        `"${result.task.title}" done. Room ${result.room.number} is ${result.room.status}.`
      );
      await refresh();
    });
  }

  // Returns true so the input clears only when the message was captured
  async function handleGuestRequest(message: string): Promise<boolean> {
    setBusyAction("triage");
    try {
      const res = await api.submitGuestRequest({ message });
      const routed = res.routed_to_review ?? res.needs_review ?? false;
      if (routed) {
        showToast(
          "warn",
          "AI could not confidently route this message. Saved to Needs Review."
        );
      } else {
        const taskCount = res.created_tasks?.length ?? 0;
        if (taskCount > 0 && res.skip_cleaning_today) {
          showToast(
            "success",
            `Task created for Room ${res.room_number}. Skip cleaning set.`
          );
        } else if (res.skip_cleaning_today) {
          showToast(
            "success",
            `Skip cleaning set for Room ${res.room_number}.`
          );
        } else {
          showToast("success", `Task created for Room ${res.room_number}.`);
        }
      }
      await refresh();
      return true;
    } catch (err) {
      showToast(
        "error",
        err instanceof api.ApiError
          ? err.message
          : "Could not submit the request. Please try again."
      );
      return false;
    } finally {
      setBusyAction(null);
    }
  }

  function handleResolveReview(itemId: number, roomNumber: string, title?: string) {
    return runMutation(`resolve:${itemId}`, async () => {
      await api.resolveReviewItem(itemId, { room_number: roomNumber, title });
      showToast("success", `Task created for Room ${roomNumber}.`);
      await refresh();
    });
  }

  function handleDismissReview(itemId: number) {
    return runMutation(`dismiss:${itemId}`, async () => {
      await api.dismissReviewItem(itemId);
      showToast("success", "Message dismissed.");
      await refresh();
    });
  }

  // --- Derived data ---
  const pendingReviewCount = reviewItems.filter((i) => i.status === "pending").length;
  const dirtyCount = rooms.filter((r) => r.status === "dirty").length;
  const occupiedCount = rooms.filter((r) => r.status === "occupied").length;
  const readyCount = rooms.filter((r) => r.status === "ready").length;
  const arrivingCount = rooms.filter((r) => r.arriving_today).length;

  const selectedRoom = rooms.find((r) => r.number === selectedRoomNumber) ?? null;

  const metrics = [
    { label: "Dirty", count: dirtyCount, dot: "bg-[#B96553] dark:bg-[#B96553]" },
    { label: "Arriving today", count: arrivingCount, dot: "bg-[#F59E0B]" },
    { label: "Occupied", count: occupiedCount, dot: "bg-[#B2843A] dark:bg-[#B2843A]" },
    { label: "Ready", count: readyCount, dot: "bg-[#6F8E72] dark:bg-[#6F8E72]" },
  ];

  return (
    <div className="flex min-h-dvh flex-col">
      {/* Executive top command rail */}
      <header className="sticky top-0 z-40 h-12 border-b border-[#E9E7E1] bg-white dark:border-[#22304A] dark:bg-[#111A2E]">
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-2 px-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#242521] dark:bg-[#1E2C47]"
              aria-hidden="true"
            >
              <svg className="h-4 w-4 text-white" viewBox="0 0 24 16" fill="none">
                <path d="M2 3 10 8 2 13V3Z" fill="currentColor" />
                <path d="M22 3 14 8 22 13V3Z" fill="currentColor" />
                <circle cx="12" cy="8" r="1.7" fill="#C8B994" />
              </svg>
            </span>
            <h1 className="truncate text-[15px] font-semibold tracking-[-0.01em] text-[#242521] dark:text-[#FBFAF7]">
              Butler <span className="hidden sm:inline">Housekeeping</span>
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMcpOpen(true)}
              aria-label="Connect AI via MCP"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E9E7E1] bg-[#FBFAF7] px-2.5 text-[12px] font-semibold text-[#242521] transition-colors hover:bg-[#F0EEE8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9B8B62] dark:border-[#22304A] dark:bg-[#162238] dark:text-[#FBFAF7] dark:hover:bg-[#1E2C47]"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#6F8E72]" aria-hidden="true" />
              MCP
            </button>

            <ReviewBanner count={pendingReviewCount} onOpen={() => setReviewOpen(true)} />

            <button
              type="button"
              onClick={() => void refresh()}
              disabled={refreshing}
              aria-label="Refresh board"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[#575850] transition-colors hover:bg-[#F7F6F2] hover:text-[#242521] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9B8B62] disabled:opacity-50"
            >
              <svg
                className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M13.5 8C13.5 11.038 11.038 13.5 8 13.5C4.962 13.5 2.5 11.038 2.5 8C2.5 4.962 4.962 2.5 8 2.5C10.5 2.5 12.5 4 13.2 6.1M13.2 6.1V3.2M13.2 6.1H10.3"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>
        </div>
      </header>

      {/* Operational sub-header: shift metrics + inline AI request bar (tablet & desktop) */}
      <div className="sticky top-12 z-30 hidden border-b border-[#E9E7E1] bg-white shadow-xs sm:block dark:border-[#22304A] dark:bg-[#111A2E]">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-5 lg:px-6">
          <div className="flex items-center divide-x divide-[#F0EEE8] dark:divide-[#1D2A42]">
            {metrics.map((m) => (
              <div key={m.label} className="flex items-center gap-2 px-3.5 first:pl-0 last:pr-0">
                <span className={`h-2 w-2 rounded-full ${m.dot}`} aria-hidden="true" />
                <span className="text-[12.5px] font-medium text-[#575850] dark:text-[#85857F]">
                  {m.label}
                </span>
                <span className="tabular-nums text-[15px] font-bold text-[#242521] dark:text-[#FBFAF7]">
                  {m.count}
                </span>
              </div>
            ))}
          </div>

          <GuestRequestBar
            variant="inline"
            submitting={busyAction === "triage"}
            onSubmit={handleGuestRequest}
          />
        </div>
      </div>

      {/* Main content */}
      {status === "error" ? (
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-6 py-16 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#F8ECE8] text-[#A85545] dark:bg-[#B96553]/15 dark:text-[#FCA5A5]">
            <svg className="h-5 w-5" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M8 5V8.5M8 11.25V11.3M2.5 8C2.5 4.962 4.962 2.5 8 2.5C11.038 2.5 13.5 4.962 13.5 8C13.5 11.038 11.038 13.5 8 13.5C4.962 13.5 2.5 11.038 2.5 8Z"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <h2 className="mt-3.5 text-[16px] font-semibold text-[#242521] dark:text-[#FBFAF7]">
            Cannot reach the housekeeping server
          </h2>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#575850] dark:text-[#85857F]">
            The board could not load. If the server was just started, give it a few
            seconds and try again.
          </p>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={refreshing}
            className="mt-5 inline-flex h-11 items-center justify-center rounded-lg bg-[#242521] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[#3A3B35] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#242521] disabled:opacity-55 dark:bg-[#3A3B35] dark:hover:bg-[#4A4B45]"
          >
            {refreshing ? "Connecting…" : "Retry"}
          </button>
        </main>
      ) : (
        <Board
          rooms={rooms}
          loading={status === "loading"}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          onSelectRoom={(room) => setSelectedRoomNumber(room.number)}
        />
      )}

      {/* Sticky mobile guest request dock (thumb zone) */}
      <GuestRequestBar
        variant="dock"
        submitting={busyAction === "triage"}
        onSubmit={handleGuestRequest}
      />

      {/* Overlays */}
      <RoomDrawer
        room={selectedRoom}
        busyAction={busyAction}
        onClose={() => setSelectedRoomNumber(null)}
        onCheckout={handleCheckout}
        onAssignCleaner={handleAssignCleaner}
        onCompleteTask={handleCompleteTask}
      />

      <ReviewSheet
        open={reviewOpen}
        items={reviewItems}
        rooms={rooms}
        busyAction={busyAction}
        onClose={() => setReviewOpen(false)}
        onResolve={handleResolveReview}
        onDismiss={handleDismissReview}
      />

      <McpSheet open={mcpOpen} onClose={() => setMcpOpen(false)} />

      {/* Toast */}
      {toast && (
        <div
          className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex justify-center px-4 sm:bottom-6"
          role="status"
          aria-live="polite"
        >
          <div className="flex max-w-md items-center gap-2.5 rounded-lg bg-[#242521] px-4 py-2.5 text-[13px] font-medium text-white shadow-xl ring-1 ring-white/10 dark:bg-[#3A3B35]">
            <span className={`h-2 w-2 shrink-0 rounded-full ${TOAST_DOT[toast.kind]}`} aria-hidden="true" />
            <span>{toast.text}</span>
          </div>
        </div>
      )}
    </div>
  );
}
