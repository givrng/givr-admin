import type { QueueItemProps, ReviewStatus } from "../types";

const statusClassMap: Record<ReviewStatus, string> = {
  Pending: "text-amber-700",
  Approved: "text-emerald-700",
  Rejected: "text-rose-700",
} as const;

export function QueueItem({ item, isActive, onSelect }: QueueItemProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(item.id)}
      aria-pressed={isActive}
      className={`w-full rounded-lg border p-3 text-left transition-all ${
        isActive ? "border-blue-500 bg-blue-50 ring-2 ring-blue-100" : "border-slate-200 bg-white hover:border-blue-300"
      }`}
    >
      <p className="font-semibold text-slate-900">{item.name}</p>
      <p className={`text-sm ${statusClassMap[item.reviewStatus]}`}>
        Session {item.sessionId} · {item.reviewStatus === "Rejected" ? "Flagged" : item.reviewStatus}
      </p>
    </button>
  );
}
