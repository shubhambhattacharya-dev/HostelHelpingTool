import type {
  AssignInput,
  BookingEventInput,
  BookingEventResponse,
  CompleteTaskResponse,
  GuestRequestInput,
  GuestRequestResponse,
  ResolveReviewInput,
  ReviewItem,
  Room,
} from "./types";

export const API_BASE_URL = (
  import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000"
).replace(/\/+$/, "");

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function extractErrorMessage(body: unknown, fallback: string): string {
  if (!body || typeof body !== "object") return fallback;
  const detail = (body as { detail?: unknown }).detail;
  if (typeof detail === "string" && detail.trim()) return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    const first = detail[0];
    if (typeof first === "string") return first;
    if (first && typeof first === "object" && "msg" in first) {
      const msg = String((first as { msg: unknown }).msg);
      return msg.replace(/^Value error,\s*/i, "");
    }
  }
  if ("message" in body && typeof (body as { message?: unknown }).message === "string") {
    return (body as { message: string }).message;
  }
  return fallback;
}

const REQUEST_TIMEOUT_MS = 55_000;

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const url = `${API_BASE_URL}${path}`;
  const controller = new AbortController();
  const callerSignal = options.signal;
  let timedOut = false;

  const onCallerAbort = () => controller.abort();
  if (callerSignal) {
    if (callerSignal.aborted) {
      controller.abort();
    } else {
      callerSignal.addEventListener("abort", onCallerAbort, { once: true });
    }
  }

  const timeoutId = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  let response: Response;

  try {
    response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
    });
  } catch (err) {
    if (timedOut) {
      throw new ApiError(
        "The housekeeping server took too long to respond. Please try again.",
        0
      );
    }
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new ApiError(
      "Cannot reach the housekeeping server. Check your connection or wait a moment if the server is waking up.",
      0
    );
  } finally {
    window.clearTimeout(timeoutId);
    callerSignal?.removeEventListener("abort", onCallerAbort);
  }

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    throw new ApiError(
      extractErrorMessage(parsed, `Request failed (${response.status})`),
      response.status
    );
  }

  return parsed as T;
}

export function getRooms(signal?: AbortSignal): Promise<Room[]> {
  return request<Room[]>("/api/rooms", { method: "GET", signal });
}

export function checkoutRoom(roomNumber: string): Promise<Room> {
  return request<Room>(`/api/rooms/${encodeURIComponent(roomNumber)}/checkout`, {
    method: "POST",
  });
}

export function assignCleaner(roomNumber: string, input: AssignInput): Promise<Room> {
  return request<Room>(`/api/rooms/${encodeURIComponent(roomNumber)}/assign`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function completeTask(taskId: number): Promise<CompleteTaskResponse> {
  return request<CompleteTaskResponse>(`/api/tasks/${taskId}/complete`, {
    method: "POST",
  });
}

export function submitGuestRequest(
  input: GuestRequestInput
): Promise<GuestRequestResponse> {
  return request<GuestRequestResponse>("/api/guest-requests", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function getReviewItems(signal?: AbortSignal): Promise<ReviewItem[]> {
  return request<ReviewItem[]>("/api/review-items", { method: "GET", signal });
}

export function resolveReviewItem(
  itemId: number,
  input: ResolveReviewInput
): Promise<ReviewItem> {
  const payload: ResolveReviewInput = {
    room_number: input.room_number.trim(),
    ...(input.title && input.title.trim() ? { title: input.title.trim() } : {}),
  };
  return request<ReviewItem>(`/api/review-items/${itemId}/resolve`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function dismissReviewItem(itemId: number): Promise<ReviewItem> {
  return request<ReviewItem>(`/api/review-items/${itemId}/dismiss`, {
    method: "POST",
  });
}

export function sendBookingEvent(
  input: BookingEventInput
): Promise<BookingEventResponse> {
  return request<BookingEventResponse>("/api/bookings/events", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export interface McpToolSpec {
  name: string;
  description: string;
}

export function listMcpTools(signal?: AbortSignal): Promise<{
  result?: { tools?: McpToolSpec[] };
}> {
  return request<{ result?: { tools?: McpToolSpec[] } }>("/api/mcp", {
    method: "POST",
    signal,
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
  });
}
