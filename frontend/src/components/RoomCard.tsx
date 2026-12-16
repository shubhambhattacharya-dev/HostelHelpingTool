import type { Room, RoomStatus, Task } from "../api/types";

const STATUS_META: Record<RoomStatus, { label: string; strip: string; badge: string }> = {
  dirty: {
    label: "Dirty",
    strip: "bg-[#B96553]",
    badge: "bg-[#F8ECE8] text-[#A85545] ring-1 ring-[#EED8D0]",
  },
  occupied: {
    label: "Occupied",
    strip: "bg-[#B2843A]",
    badge: "bg-[#FAF3E4] text-[#926B2B] ring-1 ring-[#EBD9AF]",
  },
  ready: {
    label: "Ready",
    strip: "bg-[#6F8E72]",
    badge: "bg-[#EEF3EE] text-[#55745C] ring-1 ring-[#D6E3D6]",
  },
};

export function formatRelativeTime(iso: string): string {
  // SQLite strips timezone offsets from UTC datetimes; append 'Z' when missing
  const normalized = /(Z|[+-]\d{2}:?\d{2})$/i.test(iso) ? iso : `${iso}Z`;
  const ts = new Date(normalized).getTime();
  if (Number.isNaN(ts)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

interface RoomCardProps {
  room: Room;
  onSelect: (room: Room) => void;
}

function summarizeTasks(tasks: Task[]): string[] {
  const open = tasks.filter((task) => task.status === "open");
  if (!open.length) return [];
  const cleaning = open.filter((task) => task.kind === "cleaning").length;
  const guest = open.filter((task) => task.kind === "guest_request" && task.priority !== "urgent").length;
  const urgent = open.filter((task) => task.priority === "urgent").length;
  const parts: string[] = [];
  if (cleaning) parts.push(`${cleaning} cleaning`);
  if (guest) parts.push(`${guest} guest request${guest === 1 ? "" : "s"}`);
  if (urgent) parts.push(`${urgent} urgent`);
  return parts;
}

export function RoomCard({ room, onSelect }: RoomCardProps) {
  const meta = STATUS_META[room.status];
  const taskSummary = summarizeTasks(room.tasks ?? []);
  const cleanerInitial = room.assigned_cleaner?.trim().charAt(0).toUpperCase();

  return (
    <button
      type="button"
      onClick={() => onSelect(room)}
      aria-label={`Open Room ${room.number}, ${meta.label}`}
      className="group relative flex min-h-[104px] w-full flex-col rounded-xl border border-[#E9E7E1] bg-white px-4 py-3 text-left shadow-[0_1px_2px_rgba(36,37,33,0.04)] transition-[border-color,box-shadow] hover:border-[#D8D5CC] hover:shadow-[0_4px_14px_rgba(36,37,33,0.07)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C8060]"
    >
      <span className={`absolute inset-y-0 left-0 w-[3px] rounded-l-xl ${meta.strip}`} aria-hidden="true" />
      <div className="flex min-h-6 flex-wrap items-center gap-1.5 pl-1">
        <span className="mr-1 tabular-nums text-[17px] font-bold tracking-[-0.02em] text-[#242521]">
          {room.number}
        </span>
        <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${meta.badge}`}>
          {meta.label}
        </span>
        {room.arriving_today && (
          <span className="rounded-full bg-[#FAF3E4] px-2 py-0.5 text-[10.5px] font-semibold text-[#926B2B] ring-1 ring-[#EBD9AF]">
            Arriving Today
          </span>
        )}
        {room.skip_cleaning_today && (
          <span className="rounded-full bg-[#F0EBF8] px-2 py-0.5 text-[10.5px] font-semibold text-[#7057A3] ring-1 ring-[#DED4F0]">
            Skip Cleaning
          </span>
        )}
      </div>

      {taskSummary.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-x-2 text-[12px] text-[#575850]" aria-label="Open task summary">
          {taskSummary.map((part) => (
            <span key={part} className={part.endsWith("urgent") ? "font-semibold text-[#A85545]" : ""}>
              {part}
            </span>
          ))}
        </div>
      )}

      <div className="mt-auto flex items-center justify-between gap-3 border-t border-[#F0EEE8] pt-2.5 pl-1">
        <span className="flex min-w-0 items-center gap-2 truncate text-[12px] text-[#575850]">
          {room.assigned_cleaner ? (
            <>
              <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#F0EEE8] text-[10px] font-semibold text-[#575850]" aria-hidden="true">
                {cleanerInitial}
              </span>
              <span className="truncate">{room.assigned_cleaner}</span>
            </>
          ) : (
            <span>Unassigned</span>
          )}
        </span>
        <svg className="h-4 w-4 shrink-0 text-[#9A998F] transition-transform group-hover:translate-x-0.5" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="m6 3.5 4.5 4.5L6 12.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    </button>
  );
}
