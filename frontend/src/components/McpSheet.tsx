import { useEffect, useState } from "react";
import { API_BASE_URL, listMcpTools, type McpToolSpec } from "../api/client";

interface McpSheetProps {
  open: boolean;
  onClose: () => void;
}

export function McpSheet({ open, onClose }: McpSheetProps) {
  const [tools, setTools] = useState<McpToolSpec[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<"url" | "curl" | null>(null);

  const mcpEndpoint = `${API_BASE_URL}/api/mcp`;
  const curlSnippet = `curl -s -X POST ${mcpEndpoint} \\\n  -H "Content-Type: application/json" \\\n  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`;

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);

    const controller = new AbortController();
    setLoading(true);
    setError(null);
    listMcpTools(controller.signal)
      .then((res) => {
        setTools(res.result?.tools ?? []);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError("Could not query /api/mcp. Ensure the backend is awake.");
      })
      .finally(() => setLoading(false));

    return () => {
      controller.abort();
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  async function copyText(kind: "url" | "curl", text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      window.setTimeout(() => setCopied(null), 2000);
    } catch {
      setCopied(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-stretch sm:justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mcp-sheet-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/45 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-[#E9E7E1] bg-white shadow-2xl sm:h-full sm:max-h-none sm:max-w-[440px] sm:rounded-t-none sm:rounded-l-2xl sm:border-t-0 sm:border-l dark:border-[#22304A] dark:bg-[#111A2E]">
        <div className="flex items-start justify-between gap-3 border-b border-[#E9E7E1] px-5 py-4 dark:border-[#22304A]">
          <div>
            <div className="flex items-center gap-2">
              <h2
                id="mcp-sheet-title"
                className="text-[18px] font-semibold text-[#242521] dark:text-[#FBFAF7]"
              >
                Connect AI (MCP)
              </h2>
              <span className="rounded-md bg-[#EEF3EE] px-2 py-0.5 text-[11px] font-semibold text-[#55745C] ring-1 ring-[#D6E3D6] dark:bg-[#6F8E72]/20 dark:text-[#A7D3AA] dark:ring-[#6F8E72]/40">
                JSON-RPC 2.0
              </span>
            </div>
            <p className="mt-1 text-[13px] text-[#575850] dark:text-[#85857F]">
              Connect Claude, ChatGPT, or any MCP client to live housekeeping tools.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Connect AI MCP panel"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#575850] transition-colors hover:bg-[#F7F6F2] hover:text-[#242521] dark:text-[#85857F] dark:hover:bg-[#162238] dark:hover:text-white"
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

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Endpoint URL */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[12px] font-semibold uppercase tracking-wide text-[#575850] dark:text-[#85857F]">
                Remote MCP Endpoint
              </span>
              <button
                type="button"
                onClick={() => void copyText("url", mcpEndpoint)}
                className="text-[12px] font-medium text-[#242521] underline underline-offset-2 hover:opacity-75 dark:text-[#FBFAF7]"
              >
                {copied === "url" ? "Copied!" : "Copy URL"}
              </button>
            </div>
            <code className="block overflow-x-auto rounded-lg border border-[#E9E7E1] bg-[#FBFAF7] px-3 py-2 text-[12.5px] text-[#242521] dark:border-[#22304A] dark:bg-[#0B1221] dark:text-[#E2E8F0]">
              {mcpEndpoint}
            </code>
          </div>

          {/* Live Tools List */}
          <div>
            <span className="mb-2 block text-[12px] font-semibold uppercase tracking-wide text-[#575850] dark:text-[#85857F]">
              Live Exposed Tools {tools.length > 0 ? `(${tools.length})` : ""}
            </span>

            {loading ? (
              <p className="text-[13px] text-[#575850] dark:text-[#85857F]">
                Discovering tools via tools/list…
              </p>
            ) : error ? (
              <p className="rounded-lg bg-[#F8ECE8] px-3 py-2 text-[13px] text-[#A85545] dark:bg-[#B96553]/15 dark:text-[#FCA5A5]">
                {error}
              </p>
            ) : (
              <ul className="space-y-2">
                {tools.map((tool) => (
                  <li
                    key={tool.name}
                    className="rounded-lg border border-[#E9E7E1] bg-[#FBFAF7] p-3 dark:border-[#22304A] dark:bg-[#162238]"
                  >
                    <code className="text-[13px] font-semibold text-[#242521] dark:text-[#FBFAF7]">
                      {tool.name}
                    </code>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-[#575850] dark:text-[#94A3B8]">
                      {tool.description}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Quick curl test */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[12px] font-semibold uppercase tracking-wide text-[#575850] dark:text-[#85857F]">
                Quick Test (curl)
              </span>
              <button
                type="button"
                onClick={() => void copyText("curl", curlSnippet)}
                className="text-[12px] font-medium text-[#242521] underline underline-offset-2 hover:opacity-75 dark:text-[#FBFAF7]"
              >
                {copied === "curl" ? "Copied!" : "Copy curl"}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-lg border border-[#E9E7E1] bg-[#242521] p-3 text-[11.5px] leading-relaxed text-[#FBFAF7] dark:border-[#22304A] dark:bg-[#0B1221]">
              {curlSnippet}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
