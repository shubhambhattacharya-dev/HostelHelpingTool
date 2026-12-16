import type { Room, RoomStatus } from "../api/types";
import { RoomCard } from "./RoomCard";

export interface StatusColumnConfig {
  id: RoomStatus;
  title: string;
  emptyText: string;
  topRule: string;
  dot: string;
  countBadge: string;
}

// Single source of truth for board columns & mobile tabs (easy to extend for Drill A: out_of_order)
export const STATUS_COLUMNS: StatusColumnConfig[] = [
  {
    id: "dirty",
    title: "Dirty",
    emptyText: "No dirty rooms. All turnovers are clean.",
    topRule: "bg-[#B96553] dark:bg-[#B96553]",
    dot: "bg-[#B96553] dark:bg-[#B96553]",
    countBadge:
      "bg-[#F8ECE8] text-[#A85545] ring-1 ring-[#EED8D0] dark:bg-[#B96553]/15 dark:text-[#FCA5A5] dark:ring-[#B96553]/35",
  },
  {
    id: "occupied",
    title: "Occupied",
    emptyText: "No rooms are currently occupied.",
    topRule: "bg-[#B2843A] dark:bg-[#B2843A]",
    dot: "bg-[#B2843A] dark:bg-[#B2843A]",
    countBadge:
      "bg-[#FAF3E4] text-[#926B2B] ring-1 ring-[#EBD9AF] dark:bg-[#B2843A]/15 dark:text-[#93C5FD] dark:ring-[#B2843A]/35",
  },
  {
    id: "ready",
    title: "Ready",
    emptyText: "No ready rooms yet.",
    topRule: "bg-[#6F8E72] dark:bg-[#6F8E72]",
    dot: "bg-[#6F8E72] dark:bg-[#6F8E72]",
    countBadge:
      "bg-[#EEF3EE] text-[#55745C] ring-1 ring-[#D6E3D6] dark:bg-[#6F8E72]/15 dark:text-[#6EE7B7] dark:ring-[#6F8E72]/35",
  },
];

export function sortRooms(rooms: Room[]): Room[] {
  return [...rooms].sort((a, b) => {
    if (a.arriving_today !== b.arriving_today) {
      return a.arriving_today ? -1 : 1;
    }
    const aUrgent = (a.tasks ?? []).some((t) => t.status === "open" && t.priority === "urgent");
    const bUrgent = (b.tasks ?? []).some((t) => t.status === "open" && t.priority === "urgent");
    if (aUrgent !== bUrgent) {
      return aUrgent ? -1 : 1;
    }
    return a.number.localeCompare(b.number, undefined, { numeric: true });
  });
}

interface BoardProps {
  rooms: Room[];
  loading: boolean;
  activeTab: RoomStatus;
  onTabChange: (status: RoomStatus) => void;
  onSelectRoom: (room: Room) => void;
}

function SkeletonCard() {
  return (
    <div className="overflow-hidden rounded-lg border border-[#E9E7E1] bg-white p-3.5 pl-4 dark:border-[#22304A] dark:bg-[#111A2E]">
      <div className="flex items-center justify-between">
        <div className="h-5 w-12 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-4 w-16 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
      </div>
      <div className="mt-3 h-7 w-full animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
      <div className="mt-3 flex items-center justify-between border-t border-[#F0EEE8] pt-2.5 dark:border-[#1D2A42]">
        <div className="h-4 w-20 animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
        <div className="h-3 w-10 animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
      </div>
    </div>
  );
}

export function Board({
  rooms,
  loading,
  activeTab,
  onTabChange,
  onSelectRoom,
}: BoardProps) {
  const grouped: Record<RoomStatus, Room[]> = {
    dirty: sortRooms(rooms.filter((r) => r.status === "dirty")),
    occupied: sortRooms(rooms.filter((r) => r.status === "occupied")),
    ready: sortRooms(rooms.filter((r) => r.status === "ready")),
  };

  const activeColumn =
    STATUS_COLUMNS.find((c) => c.id === activeTab) ?? STATUS_COLUMNS[0];
  const activeRooms = grouped[activeColumn.id];

  return (
    <main className="mx-auto w-full max-w-[1440px] flex-1 pb-24 sm:pb-8">
      {/* Mobile & Tablet Segmented Status Tabs (< 1280px) */}
      <div className="sticky top-12 z-20 border-b border-[#E9E7E1] bg-[#F7F6F2]/95 px-3 py-2.5 backdrop-blur-md sm:top-[104px] sm:px-5 xl:hidden dark:border-[#22304A] dark:bg-[#0B1120]/95">
        <div
          role="tablist"
          aria-label="Filter rooms by status"
          className="grid grid-cols-3 gap-1.5 rounded-xl border border-[#E9E7E1] bg-white p-1 dark:border-[#22304A] dark:bg-[#111A2E]"
        >
          {STATUS_COLUMNS.map((col) => {
            const isSelected = col.id === activeTab;
            const count = grouped[col.id].length;
            return (
              <button
                key={col.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onTabChange(col.id)}
                className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg px-2 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#242521] ${
                  isSelected
                    ? "bg-[#242521] text-white shadow-xs dark:bg-[#3A3B35]"
                    : "text-[#575850] hover:bg-[#F7F6F2] hover:text-[#242521] dark:text-[#85857F] dark:hover:bg-[#162238] dark:hover:text-[#F7F6F2]"
                }`}
              >
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    isSelected ? "bg-white/90" : col.dot
                  }`}
                  aria-hidden="true"
                />
                <span>{col.title}</span>
                <span
                  className={`tabular-nums rounded-md px-1.5 py-0.5 text-[11px] font-bold leading-none ${
                    isSelected
                      ? "bg-white/20 text-white"
                      : "bg-[#F7F6F2] text-[#575850] dark:bg-[#3A3B35] dark:text-[#D8D5CC]"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Mobile & Tablet Card View */}
      <div className="px-3 pt-3 sm:px-5 xl:hidden">
        {loading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : activeRooms.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#D8D5CC] bg-white/70 px-6 py-12 text-center dark:border-[#283854] dark:bg-[#111A2E]/60">
            <span
              className={`mb-2.5 h-2.5 w-2.5 rounded-full ${activeColumn.dot}`}
              aria-hidden="true"
            />
            <p className="text-[14px] font-semibold text-[#242521] dark:text-[#F7F6F2]">
              No {activeColumn.title.toLowerCase()} rooms
            </p>
            <p className="mt-1 max-w-xs text-[13px] text-[#575850] dark:text-[#85857F]">
              {activeColumn.emptyText}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {activeRooms.map((room) => (
              <RoomCard key={room.number} room={room} onSelect={onSelectRoom} />
            ))}
          </div>
        )}
      </div>

      {/* Desktop 3-Column Architectural Board (>= 1280px) */}
      <div className="hidden px-4 pt-4 xl:block xl:px-6">
        <div className="grid grid-cols-3 divide-x divide-[#E9E7E1] rounded-xl border border-[#E9E7E1] bg-white dark:divide-[#22304A] dark:border-[#22304A] dark:bg-[#0F172A]/60">
          {STATUS_COLUMNS.map((col, index) => {
            const colRooms = grouped[col.id];
            const arrivingCount = colRooms.filter((r) => r.arriving_today).length;
            const isFirst = index === 0;
            const isLast = index === STATUS_COLUMNS.length - 1;

            return (
              <section
                key={col.id}
                aria-label={`${col.title} rooms`}
                className={`flex min-h-[calc(100dvh-148px)] flex-col bg-[#FBFAF7]/60 dark:bg-[#0D1526]/70 ${
                  isFirst ? "rounded-l-xl" : ""
                } ${isLast ? "rounded-r-xl" : ""}`}
              >
                <div
                  className={`sticky top-[104px] z-10 border-b border-[#E9E7E1] bg-white/95 px-4 py-3 backdrop-blur-sm dark:border-[#22304A] dark:bg-[#111A2E]/95 ${
                    isFirst ? "rounded-tl-xl" : ""
                  } ${isLast ? "rounded-tr-xl" : ""}`}
                >
                  <div className={`mb-2 h-[2px] w-full rounded-full ${col.topRule}`} />
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={`h-2 w-2 rounded-full ${col.dot}`} aria-hidden="true" />
                      <h2 className="text-[14px] font-semibold text-[#242521] dark:text-[#FBFAF7]">
                        {col.title}
                      </h2>
                      <span
                        className={`tabular-nums rounded-md px-1.5 py-0.5 text-[11.5px] font-bold leading-none ${col.countBadge}`}
                      >
                        {colRooms.length}
                      </span>
                    </div>
                    {arrivingCount > 0 && (
                      <span className="tabular-nums text-[12px] font-medium text-[#92400E] dark:text-[#FCD34D]">
                        {arrivingCount} arriving today
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-1 flex-col gap-3 p-3.5">
                  {loading ? (
                    <>
                      <SkeletonCard />
                      <SkeletonCard />
                    </>
                  ) : colRooms.length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-[#D8D5CC] bg-white/60 px-4 py-10 text-center dark:border-[#283854] dark:bg-[#111A2E]/40">
                      <p className="text-[13.5px] font-semibold text-[#575850] dark:text-[#D8D5CC]">
                        No {col.title.toLowerCase()} rooms
                      </p>
                      <p className="mt-1 max-w-[220px] text-[12.5px] text-[#575850]">
                        {col.emptyText}
                      </p>
                    </div>
                  ) : (
                    colRooms.map((room) => (
                      <RoomCard key={room.number} room={room} onSelect={onSelectRoom} />
                    ))
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </main>
  );
}
