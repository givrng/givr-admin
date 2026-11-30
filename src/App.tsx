import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { CacDocumentPanel } from "./components/CacDocumentPanel";
import { ComparisonModal } from "./components/ComparisonModal";
import { ComparisonPanel } from "./components/ComparisonPanel";
import { MetricCard } from "./components/MetricCard";
import { QueueItem } from "./components/QueueItem";
import { ReviewActions } from "./components/ReviewActions";

import type { ReviewStatus, VerificationKind } from "./types";
import useAuthFetch from "./hooks/useAuthFetch";
import { PageLoader } from "./icon/icons";
import { LucideClock, LucideInbox, LucideRefreshCcw, LucideShieldAlert, LucideShieldCheck } from "lucide-react";
import { useConfirmAsk } from "./hooks/useConfirm";
import { useAlert } from "./hooks/useAlert";
import { loadVerificationQueue, type VerificationQueue } from "./verifications";

const statusBadgeClassMap: Record<ReviewStatus, string> = {
  Pending: "bg-amber-100 text-amber-700",
  Approved: "bg-emerald-100 text-emerald-700",
  Rejected: "bg-rose-100 text-rose-700",
};

const STATUS_LABELS: Record<ReviewStatus, string> = { Pending: "Pending", Approved: "Approved", Rejected: "Flagged" };
const KINDS: { kind: VerificationKind; label: string }[] = [
  { kind: "Individual", label: "Individuals" },
  { kind: "Organization", label: "Organizations" },
];

const emptyQueue = (): VerificationQueue => ({
  Pending: { items: [], total: 0 },
  Approved: { items: [], total: 0 },
  Rejected: { items: [], total: 0 },
});

const errorMessage = (error: unknown, fallback: string) => {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: unknown } | undefined;
    if (typeof data?.message === "string" && data.message.trim()) return data.message;
    if (error.response?.status === 403) return "Your admin session has expired. Please sign in again.";
  }
  return fallback;
};

const EmptyState: React.FC<{ title: string; message: string; onRetry?: () => void; isLoading: boolean }> = ({ message, title, isLoading, onRetry }) => (
  <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 p-10 text-center">
    <LucideInbox className="mb-4 h-12 w-12 text-slate-400" />
    <h3 className="mb-1 text-lg font-bold text-slate-800">{title}</h3>
    <p className="mb-6 max-w-sm leading-relaxed text-slate-500">{message}</p>
    {onRetry && (
      <button
        onClick={onRetry}
        disabled={isLoading}
        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-5 py-2.5 font-medium text-slate-700 shadow-sm transition-all hover:border-slate-300 hover:bg-slate-50 active:scale-95 disabled:opacity-50"
      >
        <LucideRefreshCcw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />
        Refresh Queue
      </button>
    )}
  </div>
);

export default function App() {
  const [kind, setKind] = useState<VerificationKind>("Individual");
  const [queue, setQueue] = useState<VerificationQueue>(emptyQueue);
  const [filter, setFilter] = useState<ReviewStatus>("Pending");
  const [selectedId, setSelectedId] = useState<string>("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [comparisonModalOpen, setComparisonModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const { confirmAsk, ConfirmDialog } = useConfirmAsk();
  const { AlertDialog, alertMessage } = useAlert({});
  const { api } = useAuthFetch();

  const load = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");
    try {
      setQueue(await loadVerificationQueue(api, kind));
    } catch (error) {
      setQueue(emptyQueue());
      setLoadError(errorMessage(error, "We couldn't load the verification queue. Please try again."));
    } finally {
      setIsLoading(false);
    }
  }, [api, kind]);

  useEffect(() => { void load(); }, [load]);
  // A different list: nothing selected
  useEffect(() => { setSelectedId(""); setComparisonModalOpen(false); }, [filter, kind]);

  const items = queue[filter].items;
  const selected = useMemo(() => items.find((item) => item.id === selectedId) ?? null, [items, selectedId]);
  const note = selected ? notes[selected.id] ?? selected.reviewNote ?? "" : "";
  const noun = kind === "Individual" ? "individual" : "organization";

  const handleReview = async (isApproved: boolean) => {
    if (!selected) return;
    const reason = note.trim();
    // The API requires a reason (min 1 character). Flagging needs a real one; approval gets a default
    if (!isApproved && !reason) {
      void alertMessage("Add a note explaining the mismatch before flagging. It's sent as the reason.");
      return;
    }
    const confirmed = await confirmAsk({
      question: isApproved ? `Approve ${selected.name}'s verification?` : `Flag ${selected.name}'s verification as a mismatch?`,
      falseAnswer: "Cancel",
      trueAnswer: "Proceed",
    });
    if (!confirmed) return;
    try {
      setIsLoading(true);
      await api.post("/review", {
        isApproved,
        sessionId: selected.sessionId,
        type: selected.kind,
        reason: reason || `${selected.kind === "Individual" ? "Identity" : "Organization"} verified by admin review.`,
      });
      setSelectedId("");
      await load();
      void alertMessage(isApproved ? `${selected.name} has been approved.` : `${selected.name} has been flagged.`);
    } catch (error) {
      void alertMessage(errorMessage(error, "We couldn't save this review. Please try again."));
    } finally {
      setIsLoading(false);
    }
  };

  const handleRetry = async () => {
    if (!selected) return;
    const confirmed = await confirmAsk({
      question: `Retry automatic verification for ${selected.name}?`,
      falseAnswer: "Cancel",
      trueAnswer: "Proceed",
    });
    if (!confirmed) return;
    try {
      setIsLoading(true);
      await api.patch(`/review/${selected.sessionId}/retry`);
      await load();
    } catch (error) {
      void alertMessage(errorMessage(error, "We couldn't retry automatic verification. Please try again."));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      {isLoading && <PageLoader />}
      <ConfirmDialog />
      <AlertDialog />

      <div role="tablist" aria-label="Who is being verified" className="mb-4 inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
        {KINDS.map((option) => (
          <button
            key={option.kind}
            type="button"
            role="tab"
            aria-selected={kind === option.kind}
            onClick={() => setKind(option.kind)}
            className={`rounded-md px-4 py-2 text-sm font-semibold transition ${kind === option.kind ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}
          >
            {option.label}
          </button>
        ))}
      </div>

      <section className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        <MetricCard active={filter == "Pending"} setActive={() => setFilter("Pending")} icon={<LucideClock className="h-5 w-5 text-amber-600" />} label="Pending" value={queue.Pending.total} />
        <MetricCard active={filter == "Approved"} setActive={() => setFilter("Approved")} icon={<LucideShieldCheck className="h-5 w-5 text-emerald-600" />} label="Approved" value={queue.Approved.total} />
        <MetricCard active={filter == "Rejected"} setActive={() => setFilter("Rejected")} icon={<LucideShieldAlert className="h-5 w-5 text-rose-600" />} label="Flagged" value={queue.Rejected.total} />
      </section>

      <section className="grid w-full grid-cols-1 gap-4">
        <aside className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-base font-semibold text-slate-900">Review Queue</h2>
            <span className="text-xs text-slate-500">{STATUS_LABELS[filter]} {kind === "Individual" ? "individuals" : "organizations"}</span>
          </div>
          {loadError ? (
            <EmptyState title="Couldn't load the queue" message={loadError} isLoading={isLoading} onRetry={() => void load()} />
          ) : items.length === 0 && !isLoading ? (
            <EmptyState
              title={`No ${STATUS_LABELS[filter].toLowerCase()} ${noun}s`}
              message={filter === "Pending" ? `There are no ${noun} verifications waiting for review.` : `Nothing in this list yet.`}
              isLoading={isLoading}
              onRetry={() => void load()}
            />
          ) : (
            <div className="space-y-2">
              {items.map((item) => (
                <QueueItem key={item.id} item={item} isActive={item.id === selectedId} onSelect={setSelectedId} />
              ))}
            </div>
          )}
        </aside>

        <main>
          {selected && (
            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-6 flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <h2 className="text-base font-bold text-slate-900">{selected.name}</h2>
                <span className={`rounded-full px-4 py-1 text-xs font-bold uppercase tracking-wide ${statusBadgeClassMap[selected.reviewStatus]}`}>
                  {STATUS_LABELS[selected.reviewStatus]}
                </span>
              </div>

              <div className="mb-4 grid grid-cols-1 gap-3 xl:grid-cols-2">
                <ComparisonPanel title="Submitted Details" rows={selected.details} />
                {selected.document ? (
                  <CacDocumentPanel
                    title={selected.document.title}
                    imageUrl={selected.document.url}
                    alt={selected.document.alt}
                    onPreview={() => setComparisonModalOpen(true)}
                  />
                ) : (
                  <article className="flex items-center justify-center rounded-xl border border-dashed border-slate-300 p-6 text-sm text-slate-500">
                    No {selected.kind === "Individual" ? "photo" : "document"} was submitted.
                  </article>
                )}
                <ComparisonModal isOpen={comparisonModalOpen} onClose={() => setComparisonModalOpen(false)} item={selected} />
              </div>

              <ReviewActions
                approveLabel={selected.kind === "Individual" ? "Approve individual" : "Approve organization"}
                note={note}
                onNoteChange={(next) => setNotes((current) => ({ ...current, [selected.id]: next }))}
                onApprove={() => void handleReview(true)}
                onFlag={() => void handleReview(false)}
                onRetry={() => void handleRetry()}
              />
            </section>
          )}
        </main>
      </section>
    </>
  );
}
