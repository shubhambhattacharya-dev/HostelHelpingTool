export type RoomStatus = "occupied" | "dirty" | "ready";
export type TaskKind = "cleaning" | "guest_request";
export type TaskPriority = "normal" | "urgent";
export type TaskStatus = "open" | "done";
export type ReviewStatus = "pending" | "resolved" | "dismissed";

export interface Task {
  id: number;
  room_number: string;
  title: string;
  kind: TaskKind;
  priority: TaskPriority;
  status: TaskStatus;
  source_text: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface Room {
  id: number;
  number: string;
  status: RoomStatus;
  assigned_cleaner: string | null;
  skip_cleaning_today: boolean;
  arriving_today: boolean;
  updated_at: string;
  tasks: Task[];
}

export interface ReviewItem {
  id: number;
  raw_message: string;
  reason: string;
  status: ReviewStatus;
  resolved_room_number: string | null;
  created_at: string;
}

export interface AssignInput {
  cleaner: string;
}

export interface GuestRequestInput {
  message: string;
}

export interface GuestAction {
  kind: "task" | "skip_cleaning";
  title: string;
  priority: TaskPriority;
}

export interface GuestRequestResponse {
  routed_to_review?: boolean;
  needs_review?: boolean;
  review_item?: ReviewItem;
  reason?: string | null;
  room_number?: string | null;
  actions?: GuestAction[];
  created_tasks?: Task[];
  skip_cleaning_today?: boolean;
  message?: string;
}

export interface ResolveReviewInput {
  room_number: string;
  title?: string;
}

export interface CompleteTaskResponse {
  task: Task;
  room: Room;
}

export interface BookingEventInput {
  event_id: string;
  room_number: string;
  event_type: "checked_out" | "checked_in";
  occurred_at: string;
}

export interface BookingEventResponse {
  status: "processed" | "duplicate" | "ignored_stale";
  event_id: string;
  room_number: string;
  room_status?: RoomStatus;
}
